import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { applyPauseState, PAUSED_ATTRIBUTE } from '@/lib/page-state';
import { installReveal, prepareBlurred, REVEAL_QUESTION } from '@/lib/reveal';

// Fixture shaped like a scoreboard row, using the PROVISIONAL #33 hook (data-ss-blurred).
const FIXTURE = `
  <section class="scoreboard">
    <a href="/nba/game/_/gameId/1" class="game" id="game-1">
      <span class="team">76ers</span><span class="score" data-ss-blurred id="s1">112</span>
      <span class="team">Celtics</span><span class="score" data-ss-blurred id="s2">108</span>
    </a>
    <a href="/nba/game/_/gameId/2" class="game" id="game-2">
      <span class="team">Lakers</span><span class="score" data-ss-blurred id="s3">99</span>
    </a>
    <span class="score" id="plain">101</span>
  </section>`;

let uninstall: () => void = () => {};

function setup(answer: boolean | (() => boolean) = true) {
  document.body.innerHTML = FIXTURE;
  document.documentElement.removeAttribute(PAUSED_ATTRIBUTE);
  const confirm = vi.fn(typeof answer === 'function' ? answer : () => answer);
  uninstall();
  uninstall = installReveal(document, { confirm });
  prepareBlurred(document);
  return confirm;
}

const el = (id: string) => document.getElementById(id)!;
const isBlurred = (id: string) => el(id).hasAttribute('data-ss-blurred');
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  fakeBrowser.reset();
});

describe('click to reveal (REQ-4.1)', () => {
  it('asks first, then reveals only the clicked score', async () => {
    const confirm = setup(true);
    el('s1').click();
    await flush();

    expect(confirm).toHaveBeenCalledWith(REVEAL_QUESTION);
    expect(isBlurred('s1')).toBe(false);
    expect(el('s1').hasAttribute('data-ss-revealed')).toBe(true);
    expect(isBlurred('s2')).toBe(true);
    expect(isBlurred('s3')).toBe(true);
  });

  it('reveals nothing when the user cancels', async () => {
    setup(false);
    el('s1').click();
    await flush();
    expect(['s1', 's2', 's3'].every(isBlurred)).toBe(true);
  });

  it('stops the link under the score from opening', async () => {
    setup(false);
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    el('s1').dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it('leaves clicks on other parts of the page alone', async () => {
    const confirm = setup(true);
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    el('plain').dispatchEvent(event);
    expect(confirm).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });

  it('works with the keyboard: blurred scores are focusable buttons, Enter and Space reveal', async () => {
    setup(true);
    expect(el('s1').tabIndex).toBe(0);
    expect(el('s1').getAttribute('role')).toBe('button');
    expect(el('s1').getAttribute('aria-label')).toContain('Hidden score');

    el('s1').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    el('s3').dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
    await flush();
    expect(isBlurred('s1')).toBe(false);
    expect(isBlurred('s3')).toBe(false);
    expect(isBlurred('s2')).toBe(true);
  });

  it('does not ask while protection is paused', async () => {
    const confirm = setup(true);
    applyPauseState({ pausedGlobally: true, pausedSites: [] }, 'www.espn.com');
    el('s1').click();
    await flush();
    expect(confirm).not.toHaveBeenCalled();
  });
});

describe('reveal is temporary (REQ-4.2)', () => {
  it('saves nothing: no watched game, no storage write', async () => {
    setup(true);
    el('s1').click();
    await flush();
    expect(await fakeBrowser.storage.local.get(null)).toEqual({});
    expect(await fakeBrowser.storage.sync.get(null)).toEqual({});
  });

  it('a reload (fresh page) is blurred again', async () => {
    setup(true);
    el('s1').click();
    await flush();
    setup(true); // same HTML loaded again
    expect(isBlurred('s1')).toBe(true);
  });
});

describe('page pause state (REQ-5.1)', () => {
  it('marks <html> when paused everywhere, and clears it on resume', () => {
    expect(applyPauseState({ pausedGlobally: true, pausedSites: [] }, 'www.espn.com')).toBe(true);
    expect(document.documentElement.getAttribute(PAUSED_ATTRIBUTE)).toBe('true');
    expect(applyPauseState({ pausedGlobally: false, pausedSites: [] }, 'www.espn.com')).toBe(false);
    expect(document.documentElement.hasAttribute(PAUSED_ATTRIBUTE)).toBe(false);
  });

  it('follows "Pause on this site", including subdomains', () => {
    expect(applyPauseState({ pausedGlobally: false, pausedSites: ['espn.com'] }, 'www.espn.com')).toBe(true);
    expect(applyPauseState({ pausedGlobally: false, pausedSites: ['www.espn.com'] }, 'espn.com')).toBe(false);
  });
});

describe('reveal a whole game (#60)', () => {
  const GAME_FIXTURE = `
    <section class="Scoreboard">
      <div data-ss-blurred data-ss-game-id="espn:1" id="q1">21</div>
      <div data-ss-blurred data-ss-game-id="espn:1" id="q2">28</div>
      <div data-ss-blurred data-ss-game-id="espn:1" id="t1">93</div>
      <div data-ss-blurred data-ss-game-id="espn:1" id="t2">125</div>
    </section>
    <section class="ScoreCell">
      <span data-ss-blurred data-ss-game-id="espn:1" id="strip">93</span>
      <span data-ss-blurred data-ss-game-id="espn:2" id="other">99</span>
    </section>`;

  it("one confirm reveals every score of that game on the page, and nothing else", async () => {
    document.body.innerHTML = GAME_FIXTURE;
    const confirm = vi.fn(() => true);
    uninstall();
    uninstall = installReveal(document, { confirm });
    prepareBlurred(document);

    el('q1').click();
    await flush();

    expect(confirm).toHaveBeenCalledTimes(1);
    for (const id of ['q1', 'q2', 't1', 't2', 'strip']) {
      expect(isBlurred(id)).toBe(false);
      expect(el(id).hasAttribute('data-ss-revealed')).toBe(true);
    }
    expect(isBlurred('other')).toBe(true);
  });

  it('reveals nothing when cancelled', async () => {
    document.body.innerHTML = GAME_FIXTURE;
    uninstall();
    uninstall = installReveal(document, { confirm: () => false });

    el('t1').click();
    await flush();

    expect(['q1', 'q2', 't1', 't2', 'strip', 'other'].every(isBlurred)).toBe(true);
  });
});

describe('reveal brings back the winner arrow (#60)', () => {
  it("shows the same game's hidden arrow, but not another game's", async () => {
    document.body.innerHTML = `
      <div data-ss-blurred data-ss-game-id="espn:1" id="score">136</div>
      <svg data-ss-hidden data-ss-game-id="espn:1" id="arrow"></svg>
      <svg data-ss-hidden data-ss-game-id="espn:2" id="other-arrow"></svg>`;
    uninstall();
    uninstall = installReveal(document, { confirm: () => true });

    el('score').click();
    await flush();

    expect(el('arrow').hasAttribute('data-ss-hidden')).toBe(false);
    expect(el('arrow').hasAttribute('data-ss-revealed')).toBe(true);
    expect(el('other-arrow').hasAttribute('data-ss-hidden')).toBe(true);
  });
});

describe('reveal brings back the homepage strip colors (#62)', () => {
  it("restores the same game's team rows, but not another game's", async () => {
    document.body.innerHTML = `
      <div data-ss-neutral data-ss-game-id="espn:1" id="row">
        <div data-ss-blurred data-ss-game-id="espn:1" id="score">136</div>
      </div>
      <div data-ss-neutral data-ss-game-id="espn:2" id="other-row"></div>`;
    uninstall();
    uninstall = installReveal(document, { confirm: () => true });

    el('score').click();
    await flush();

    expect(el('row').hasAttribute('data-ss-neutral')).toBe(false);
    expect(el('row').hasAttribute('data-ss-revealed')).toBe(true);
    expect(el('other-row').hasAttribute('data-ss-neutral')).toBe(true);
  });
});
