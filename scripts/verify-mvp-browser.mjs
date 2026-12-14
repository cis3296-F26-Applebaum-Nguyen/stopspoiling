// Run against a production ZIP extracted into its own directory. See TESTING.md.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [extensionPath, playwrightEntry] = process.argv.slice(2);
if (!extensionPath || !playwrightEntry) {
  throw new Error('Usage: node scripts/verify-mvp-browser.mjs <extracted ZIP directory> <Playwright entry file>');
}
const { chromium } = await import(pathToFileURL(resolve(playwrightEntry)).href);
const extension = resolve(extensionPath);
const profile = await mkdtemp(join(tmpdir(), 'stopspoiling-mvp-'));
const scheduleUrl = 'https://cis3296-f26-applebaum-nguyen.github.io/stopspoiling/schedule.json';
const scoreboardUrl = 'https://www.espn.com/nba/scoreboard';
const homepageUrl = 'https://www.espn.com/';
const nbaLandingUrl = 'https://www.espn.com/nba/';
const blur = '[data-ss-blurred]';
const scores = '.ScoreCell__Score';
const html = `<!doctype html><section class="Scoreboard" id="1234"><article class="ScoreCell">
  <span class="ScoreCell__TeamName">76ers</span><span class="ScoreCell__Score">112</span>
  <span class="ScoreCell__TeamName">Celtics</span><span class="ScoreCell__Score">108</span>
</article></section>`;
const homepageHtml = `<!doctype html>
  <div class="cscore nba" data-id="1234">
    <div class="cscore_team"><span class="cscore_name--abbrev">PHI</span><span class="cscore_score">112</span></div>
    <div class="cscore_team"><span class="cscore_name--abbrev">BOS</span><span class="cscore_score">108</span></div>
  </div>
  <div class="HeaderScoreboard">
    <div class="ScoreCell" id="nba-ticker">
      <a href="/nba/game/_/gameId/1234"></a>
      <span class="ScoreboardScoreCell__Value">26</span>
      <span class="ScoreCell__WinnerIcon" aria-label="Winner">▶</span>
      <span class="ScoreCell__TeamName">PHI</span><span class="ScoreCell__Score">112</span>
      <span class="ScoreCell__TeamName">BOS</span><span class="ScoreCell__Score">108</span>
    </div>
    <div class="ScoreCell" id="college-ticker">
      <a href="/mens-college-basketball/game/_/gameId/9999"></a>
      <span class="ScoreCell__TeamName">MIA</span><span class="ScoreCell__Score">77</span>
      <span class="ScoreCell__TeamName">BOS</span><span class="ScoreCell__Score">70</span>
    </div>
  </div>`;
const hour = 3_600_000;
const utc = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
const now = Date.now();
const game = {
  id: 'espn:1234', league: 'NBA', homeTeamId: 'nba-phi', awayTeamId: 'nba-bos',
  startTimeUtc: utc(now - 2 * hour), status: 'scheduled',
};
const schedule = {
  schemaVersion: 1, league: 'NBA', generatedAt: utc(now),
  games: [game, { ...game, id: 'espn:2345', awayTeamId: 'nba-lal', startTimeUtc: utc(now + 2 * hour) }],
};

let context;
let failSchedule = true;
const extensionRequests = [];
async function launch() {
  context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    args: [
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
      // Startup can fetch before Playwright installs the routes. Keep the real
      // feed unreachable so it cannot replace the fixture cache on restart.
      '--host-resolver-rules=MAP cis3296-f26-applebaum-nguyen.github.io ~NOTFOUND',
    ],
  });
  context.setDefaultTimeout(8_000);
  context.on('request', (request) => {
    if (!request.url().startsWith('https:') && !request.url().startsWith('http:')) return;
    const worker = request.serviceWorker();
    if (worker?.url().startsWith('chrome-extension:') ||
        (!worker && request.frame().url().startsWith('chrome-extension:'))) {
      extensionRequests.push(request);
    }
  });
  await context.route(scheduleUrl, (route) => failSchedule
    ? route.abort('internetdisconnected')
    : route.fulfill({ json: schedule }));
  await context.route(homepageUrl, (route) => route.fulfill({ contentType: 'text/html', body: homepageHtml }));
  await context.route(nbaLandingUrl, (route) => route.fulfill({ contentType: 'text/html', body: homepageHtml }));
  await context.route(scoreboardUrl, (route) => route.fulfill({ contentType: 'text/html', body: html }));
}

async function expectBlur(page, count) {
  await page.waitForFunction(({ blur, count }) =>
    document.querySelectorAll(blur).length === count, { blur, count });
}

// Sample visible score styles before paint on each animation frame. This
// detects exposure on the fixture during the frames the browser sampled.
async function sampleScoreFrames(page, scoreSelector = scores) {
  await page.addInitScript((selector) => {
    const evidence = { frames: 0, unblurredFrames: 0 };
    window.scoreFrameEvidence = evidence;
    function sample() {
      const inView = [...document.querySelectorAll(selector)].filter((score) => {
        const rect = score.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < innerHeight;
      });
      if (inView.length) {
        evidence.frames++;
        if (inView.some((score) => {
          const style = getComputedStyle(score);
          return style.visibility === 'visible' && !style.filter.startsWith('blur(');
        })) evidence.unblurredFrames++;
      }
      requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  }, scoreSelector);
}

async function expectProtectedFrames(page, phase) {
  await page.waitForFunction(() => window.scoreFrameEvidence?.frames >= 3);
  const { frames, unblurredFrames } = await page.evaluate(() => window.scoreFrameEvidence);
  assert.equal(unblurredFrames, 0, `${phase}: scores exposed in ${unblurredFrames} of ${frames} sampled frames`);
  console.log(`PASS ${phase}: no unblurred scores in ${frames} sampled frames`);
}

try {
  await launch();
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', { timeout: 15_000 });
  const popupUrl = new URL('popup.html', worker.url()).href;
  let popup = await context.newPage();
  await popup.goto(popupUrl);
  console.log(await popup.evaluate(() => navigator.userAgent));
  await popup.getByText('Spoilers Ahead!').waitFor();
  await popup.getByRole('button', { name: 'Refresh', exact: true }).click();
  await popup.getByText('Refresh failed', { exact: true }).waitFor();
  assert.equal(await popup.getByText('Active', { exact: true }).count(), 0);
  console.log('PASS no-schedule warning and failed refresh');

  const board = await context.newPage();
  await board.goto(scoreboardUrl);
  const mode = board.getByRole('switch', { name: 'Hide all unwatched scores' });
  await expectBlur(board, 2);
  const homepage = await context.newPage();
  await homepage.goto(homepageUrl);
  const nbaLanding = await context.newPage();
  await sampleScoreFrames(nbaLanding,
    '.cscore.nba .cscore_score, #nba-ticker .ScoreCell__Score, #nba-ticker .ScoreboardScoreCell__Value, #nba-ticker .ScoreCell__WinnerIcon');
  await nbaLanding.goto(nbaLandingUrl);
  await nbaLanding.bringToFront();
  await popup.reload();
  await expectBlur(homepage, 5);
  await expectBlur(nbaLanding, 5);
  assert.equal(await homepage.locator(`#college-ticker ${blur}`).count(), 0);
  assert.equal(await nbaLanding.locator(`#college-ticker ${blur}`).count(), 0);
  assert.equal(await homepage.locator('.cscore.nba [data-ss-neutral]').count(), 2);
  assert.equal(await nbaLanding.locator('.cscore.nba [data-ss-neutral]').count(), 2);
  assert.equal(await nbaLanding.locator('#nba-ticker .ScoreCell__WinnerIcon').evaluate(
    (node) => getComputedStyle(node).visibility,
  ), 'hidden');
  await expectProtectedFrames(nbaLanding, 'NBA landing page cold load');
  const homepageMode = popup.getByRole('switch', { name: 'Hide all unwatched scores' });
  await homepageMode.click();
  await expectBlur(homepage, 0);
  await expectBlur(nbaLanding, 0);
  await homepageMode.click();
  await expectBlur(homepage, 5);
  await expectBlur(nbaLanding, 5);
  await popup.getByRole('button', { name: 'Pause on this site' }).click();
  await expectBlur(homepage, 0);
  await expectBlur(nbaLanding, 0);
  await popup.getByRole('button', { name: 'Resume on this site' }).click();
  await expectBlur(homepage, 5);
  await expectBlur(nbaLanding, 5);
  console.log('PASS ESPN homepage and NBA landing-page hide-all, non-NBA scores, toggling and pause');
  await board.getByRole('button', { name: /^Save for later/ }).click();
  await popup.locator('.saved-list a').filter({ hasText: 'Celtics' }).waitFor();
  await mode.click();
  await expectBlur(board, 2);

  const demo = await context.newPage();
  await demo.goto(new URL('demo.html', worker.url()).href);
  await expectBlur(demo, 2);
  const featured = demo.locator('.replay-card');
  await featured.getByRole('button', { name: /^Save for later/ }).click();
  for (let i = 0; i < 4; i++) await demo.getByRole('button', { name: 'Next update' }).click();
  await featured.getByText('Final', { exact: true }).waitFor();
  assert.equal(await featured.locator(blur).count(), 2);
  demo.once('dialog', (dialog) => dialog.accept());
  await featured.getByRole('button', { name: /^Reveal score/ }).click();
  await featured.getByRole('button', { name: /^Hide again/ }).click();
  assert.equal(await featured.locator(blur).count(), 2);
  await featured.getByRole('button', { name: /^Mark watched/ }).click();
  await featured.getByRole('button', { name: /^Mark unwatched/ }).waitFor();
  await demo.getByRole('button', { name: 'Reset demo' }).click();
  await featured.getByRole('button', { name: /^Save for later/ }).waitFor();
  assert.equal(await featured.locator(blur).count(), 0);
  await demo.close();

  await popup.locator('.saved-list').getByRole('button', { name: /^Mark/ }).click();
  await expectBlur(board, 0);
  await expectBlur(homepage, 0);
  await expectBlur(nbaLanding, 0);
  await homepage.close();
  await nbaLanding.close();
  await board.getByRole('button', { name: /^Mark unwatched/ }).click();
  await board.getByRole('button', { name: /^Mark watched/ }).waitFor();
  await board.close();
  console.log('PASS default hide-all without a cached schedule, saved games, practice replay and isolated reset');

  failSchedule = false;
  await popup.getByRole('button', { name: 'Refresh', exact: true }).click();
  await popup.getByText('Up to date', { exact: true }).waitFor();
  await popup.getByLabel('Add a team').selectOption('nba-phi');
  await popup.getByRole('button', { name: 'Add', exact: true }).click();
  await popup.getByRole('button', { name: /mark .* as watched/i }).waitFor();
  assert.doesNotMatch(await popup.locator('body').innerText(), /\b(?:112|108)\b/);
  const first = await context.newPage();
  const second = await context.newPage();
  await sampleScoreFrames(second);
  await Promise.all([first.goto(scoreboardUrl), second.goto(scoreboardUrl)]);
  await Promise.all([expectBlur(first, 2), expectBlur(second, 2)]);
  assert.match(await first.locator(scores).first().evaluate((el) => getComputedStyle(el).filter), /^blur\(/);
  await expectProtectedFrames(second, 'first scoreboard load');

  await popup.getByRole('button', { name: /mark .* as watched/i }).click();
  await Promise.all([expectBlur(first, 0), expectBlur(second, 0)]);
  await popup.getByRole('button', { name: /mark .* as unwatched/i }).click();
  await Promise.all([expectBlur(first, 2), expectBlur(second, 2)]);
  console.log('PASS team selection, popup without fixture scores, and watched/unwatched across two tabs');

  await first.locator(blur).first().focus();
  first.once('dialog', (dialog) => dialog.dismiss());
  await first.keyboard.press('Enter');
  await expectBlur(first, 2);
  first.once('dialog', (dialog) => dialog.accept());
  await first.keyboard.press('Enter');
  // One confirm reveals both of the game's scores (#60).
  await expectBlur(first, 0);
  await expectBlur(second, 2);
  await first.reload();
  await expectBlur(first, 2);

  await second.bringToFront();
  await popup.reload();
  await popup.getByRole('button', { name: 'Pause on this site' }).click({ timeout: 4_000 });
  await Promise.all([expectBlur(first, 0), expectBlur(second, 0)]);
  await popup.getByRole('button', { name: 'Resume on this site' }).click();
  await Promise.all([expectBlur(first, 2), expectBlur(second, 2)]);
  await popup.getByRole('button', { name: 'Pause everywhere' }).click();
  await Promise.all([expectBlur(first, 0), expectBlur(second, 0)]);
  await popup.getByRole('button', { name: 'Resume everywhere' }).click();
  await Promise.all([expectBlur(first, 2), expectBlur(second, 2)]);

  const saveWindow = popup.getByRole('button', { name: 'Save', exact: true });
  await popup.getByLabel('Hide scores for').fill('1');
  await saveWindow.click();
  await popup.getByText('Saved', { exact: true }).waitFor();
  await popup.waitForFunction(() => document.querySelector('.window-setting button').disabled);
  await Promise.all([expectBlur(first, 0), expectBlur(second, 0)]);
  await popup.getByLabel('Hide scores for').fill('48');
  await popup.getByRole('button', { name: 'Save', exact: true }).click();
  await Promise.all([expectBlur(first, 2), expectBlur(second, 2)]);
  console.log('PASS cancel and confirm keyboard reveal, reload, pause/resume, and custom window');

  failSchedule = true;
  await popup.getByRole('button', { name: 'Refresh', exact: true }).click();
  await popup.getByText(/Using the last good schedule/).waitFor();
  await first.reload();
  await expectBlur(first, 2);
  const storage = await popup.evaluate(async () => ({
    local: await chrome.storage.local.get(),
    sync: await chrome.storage.sync.get(),
    alarm: await chrome.alarms.get('schedule-refresh'),
  }));
  assert.deepEqual(storage.local.schedule, schedule);
  assert.deepEqual(storage.local.watchedGameIds, []);
  assert.ok(Object.keys(storage.local).every((key) =>
    ['schedule', 'lastSuccessfulRefreshAt', 'lastRefreshError', 'watchedGameIds', 'scoreboard', 'practice'].includes(key)));
  assert.ok(Object.keys(storage.sync).every((key) =>
    ['favoriteTeamIds', 'spoilerWindowHours', 'pausedGlobally', 'pausedSites'].includes(key)));
  assert.equal(storage.alarm.periodInMinutes, 180);
  assert.ok(extensionRequests.length >= 3);
  for (const request of extensionRequests) {
    assert.equal(request.url(), scheduleUrl);
    const headers = await request.allHeaders();
    assert.equal(headers.cookie, undefined);
    assert.equal(headers.referer, undefined);
  }
  await second.bringToFront();
  await second.locator('.ScoreCell').evaluate((block, fixture) => {
    const spacer = document.createElement('div');
    spacer.style.height = '4000px';
    const parsed = new DOMParser().parseFromString(fixture, 'text/html');
    const inserted = parsed.querySelector('.ScoreCell');
    block.after(spacer, inserted);
    Object.assign(window.scoreFrameEvidence, { frames: 0, unblurredFrames: 0 });
    inserted.scrollIntoView();
  }, html);
  await expectBlur(second, 4);
  await expectProtectedFrames(second, 'insertion during scroll');
  console.log('PASS cached protection after a failed refresh, dynamic insertion, storage, and network');

  await popup.getByRole('button', { name: /mark .* as watched/i }).click();
  await expectBlur(first, 0);
  await context.close();
  await launch();
  popup = await context.newPage();
  await popup.goto(popupUrl);
  await popup.getByRole('button', { name: /mark .* as unwatched/i }).waitFor();
  const restarted = await context.newPage();
  await restarted.goto(scoreboardUrl);
  await expectBlur(restarted, 0);
  await popup.getByRole('button', { name: /mark .* as unwatched/i }).click();
  await expectBlur(restarted, 2);
  // Sending a refresh wakes the worker if Chrome has suspended it.
  await popup.getByRole('button', { name: 'Refresh', exact: true }).click();
  await popup.getByText('Refresh failed', { exact: true }).waitFor();
  assert.equal(await popup.evaluate(async () =>
    (await chrome.alarms.get('schedule-refresh')).periodInMinutes), 180);
  console.log('PASS browser restart preserves settings, watched status, cache, and refresh alarm');
} finally {
  await context?.close();
  await rm(profile, { recursive: true, force: true });
}
