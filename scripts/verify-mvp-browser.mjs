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
const blur = '[data-ss-blurred]';
const scores = '.ScoreCell__Score';
const html = `<!doctype html><section class="Scoreboard"><article class="ScoreCell">
  <span class="ScoreCell__TeamName">76ers</span><span class="ScoreCell__Score">112</span>
  <span class="ScoreCell__TeamName">Celtics</span><span class="ScoreCell__Score">108</span>
</article></section>`;
const hour = 3_600_000;
const utc = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
const now = Date.now();
const game = {
  id: 'fixture:phi-bos', league: 'NBA', homeTeamId: 'nba-phi', awayTeamId: 'nba-bos',
  startTimeUtc: utc(now - 2 * hour), status: 'scheduled',
};
const schedule = {
  schemaVersion: 1, league: 'NBA', generatedAt: utc(now),
  games: [game, { ...game, id: 'fixture:phi-lal', awayTeamId: 'nba-lal', startTimeUtc: utc(now + 2 * hour) }],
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
  await context.route(scoreboardUrl, (route) => route.fulfill({ contentType: 'text/html', body: html }));
}

async function expectBlur(page, count) {
  await page.waitForFunction(({ blur, count }) =>
    document.querySelectorAll(blur).length === count, { blur, count });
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

  failSchedule = false;
  await popup.getByRole('button', { name: 'Refresh', exact: true }).click();
  await popup.getByText('Up to date', { exact: true }).waitFor();
  await popup.getByLabel('Add a team').selectOption('nba-phi');
  await popup.getByRole('button', { name: 'Add', exact: true }).click();
  await popup.getByRole('button', { name: /mark .* as watched/i }).waitFor();
  assert.doesNotMatch(await popup.locator('body').innerText(), /\b(?:112|108)\b/);
  const first = await context.newPage();
  const second = await context.newPage();
  await Promise.all([first.goto(scoreboardUrl), second.goto(scoreboardUrl)]);
  await Promise.all([expectBlur(first, 2), expectBlur(second, 2)]);
  assert.match(await first.locator(scores).first().evaluate((el) => getComputedStyle(el).filter), /^blur\(/);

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
  await expectBlur(first, 1);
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
    ['schedule', 'lastSuccessfulRefreshAt', 'lastRefreshError', 'watchedGameIds'].includes(key)));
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
  await first.locator('.ScoreCell').evaluate((block, fixture) => {
    const parsed = new DOMParser().parseFromString(fixture, 'text/html');
    block.after(parsed.querySelector('.ScoreCell'));
  }, html);
  await expectBlur(first, 4);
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
