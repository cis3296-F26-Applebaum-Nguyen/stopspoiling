import { beforeEach, describe, expect, it } from 'vitest';

import type { Schedule, Settings } from '@stopspoiling/shared';
import {
  addEarlyHideStyle,
  markScoresChecked,
  UNCHECKED_HINT_SELECTOR,
  UNCHECKED_SCORE_SELECTOR,
} from '@/lib/early-hide';
import { applyEspnProtection, observeEspnChanges } from '@/lib/sites/espn';
import { HOMEPAGE_STRIP } from './espn-homepage-fixture';

const SETTINGS: Settings = {
  favoriteTeamIds: ['nba-phi'],
  spoilerWindowHours: 48,
  pausedGlobally: false,
  pausedSites: [],
};

const SCHEDULE: Schedule = {
  schemaVersion: 1,
  league: 'NBA',
  generatedAt: '2026-12-07T18:00:00Z',
  games: [
    {
      id: 'espn:401',
      league: 'NBA',
      homeTeamId: 'nba-phi',
      awayTeamId: 'nba-bos',
      startTimeUtc: '2026-12-07T20:00:00Z',
      status: 'scheduled',
    },
    {
      id: 'espn:501',
      league: 'NBA',
      homeTeamId: 'nba-phi',
      awayTeamId: 'nba-nyk',
      startTimeUtc: '2026-12-07T20:00:00Z',
      status: 'scheduled',
    },
  ],
};

const FIXTURE = `
  <main id="feed">
    <article class="ScoreCell" id="protected" data-game-date="2026-12-07">
      <span class="ScoreCell__TeamName">76ers</span>
      <span class="ScoreCell__Score" id="phi-score">112</span>
      <span class="ScoreCell__TeamName">Celtics</span>
      <span class="ScoreCell__Score" id="bos-score">108</span>
    </article>
    <article class="ScoreCell" id="unprotected">
      <span class="ScoreCell__TeamName">Lakers</span>
      <span class="ScoreCell__Score" id="lal-score">99</span>
      <span class="ScoreCell__TeamName">Heat</span>
      <span class="ScoreCell__Score" id="mia-score">101</span>
    </article>
  </main>
`;

const ADDED_GAME = `
  <article class="ScoreCell" id="added">
    <span class="ScoreCell__TeamName">Lakers</span>
    <span class="ScoreCell__Score" id="added-score">90</span>
    <span class="ScoreCell__TeamName">Heat</span>
    <span class="ScoreCell__Score">88</span>
  </article>
`;

const flushObserver = () => new Promise((resolve) => setTimeout(resolve, 0));

const score = (id: string) => document.getElementById(id)!;
const isHidden = (id: string) => score(id).matches(UNCHECKED_SCORE_SELECTOR);

/** Same order as the content script: protect, then mark checked. */
function scan(schedule: Schedule | null = SCHEDULE): void {
  applyEspnProtection(document, {
    schedule,
    settings: SETTINGS,
    watchedGameIds: [],
    hostname: 'www.espn.com',
    now: new Date('2026-12-07T21:00:00Z'),
  });
  markScoresChecked(document);
}

beforeEach(() => {
  document.documentElement.removeAttribute('data-stopspoiling-paused');
  document.head.innerHTML = '';
  document.body.innerHTML = FIXTURE;
});

describe('early score hiding (#36)', () => {
  it('hides every score before state has loaded', () => {
    addEarlyHideStyle(document);

    expect(document.querySelectorAll('style[data-stopspoiling="early-hide"]')).toHaveLength(1);
    for (const id of ['phi-score', 'bos-score', 'lal-score', 'mia-score']) {
      expect(isHidden(id)).toBe(true);
    }
  });

  it('adds the style only once', () => {
    addEarlyHideStyle(document);
    addEarlyHideStyle(document);

    expect(document.querySelectorAll('style[data-stopspoiling="early-hide"]')).toHaveLength(1);
  });

  it('shows unprotected scores and blurs protected ones once checked', () => {
    scan();

    expect(isHidden('lal-score')).toBe(false);
    expect(score('lal-score').hasAttribute('data-ss-blurred')).toBe(false);

    expect(isHidden('phi-score')).toBe(false);
    expect(score('phi-score').hasAttribute('data-ss-blurred')).toBe(true);
  });

  it('shows everything on a paused page', () => {
    document.documentElement.setAttribute('data-stopspoiling-paused', '');

    expect(isHidden('phi-score')).toBe(false);
  });

  it('shows scores when no schedule is available', () => {
    scan(null);

    expect(isHidden('phi-score')).toBe(false);
    expect(score('phi-score').hasAttribute('data-ss-blurred')).toBe(false);
  });

  it('hides scores added while scrolling until the next scan', async () => {
    scan();
    let scans = 0;
    const stop = observeEspnChanges(document.body, () => {
      scans += 1;
      scan();
    });

    document.getElementById('feed')!.insertAdjacentHTML('beforeend', ADDED_GAME);
    expect(isHidden('added-score')).toBe(true);

    await flushObserver();

    expect(isHidden('added-score')).toBe(false);
    // Our own attribute changes must not cause another scan.
    expect(scans).toBe(1);

    stop();
  });

  it('checks a batch of 100 new cards in one scan and stops after disconnect', async () => {
    scan();
    let scans = 0;
    const feed = document.getElementById('feed')!;
    const stop = observeEspnChanges(feed, () => {
      scans += 1;
      scan();
    });
    const card = '<article class="ScoreCell">' +
      '<span class="ScoreCell__TeamName">Lakers</span>' +
      '<span class="ScoreCell__Score">99</span>' +
      '<span class="ScoreCell__TeamName">Heat</span>' +
      '<span class="ScoreCell__Score">101</span></article>';
    try {
      for (let i = 0; i < 100; i += 1) feed.insertAdjacentHTML('beforeend', card);
      expect(document.querySelectorAll(UNCHECKED_SCORE_SELECTOR)).toHaveLength(200);

      await flushObserver();

      expect(document.querySelectorAll(UNCHECKED_SCORE_SELECTOR)).toHaveLength(0);
      expect(scans).toBe(1);
    } finally {
      stop();
    }

    feed.insertAdjacentHTML('beforeend', card);
    await flushObserver();
    expect(scans).toBe(1);
  });

  it('does not carry a temporary reveal over to a different game', () => {
    scan();

    const phi = score('phi-score');
    phi.removeAttribute('data-ss-blurred');
    phi.setAttribute('data-ss-revealed', '');

    // ESPN reuses the same card for another game.
    const teams = document.querySelectorAll('#protected .ScoreCell__TeamName');
    teams[1]!.textContent = 'Knicks';
    scan();

    expect(phi.hasAttribute('data-ss-revealed')).toBe(false);
    expect(phi.hasAttribute('data-ss-blurred')).toBe(true);
    expect(phi.getAttribute('data-ss-game-id')).toBe('espn:501');
  });

  it('keeps a temporary reveal for the same game', () => {
    scan();

    const phi = score('phi-score');
    phi.removeAttribute('data-ss-blurred');
    phi.setAttribute('data-ss-revealed', '');
    phi.textContent = '115';
    scan();

    expect(phi.hasAttribute('data-ss-revealed')).toBe(true);
    expect(phi.hasAttribute('data-ss-blurred')).toBe(false);
  });
});

describe('early hiding of quarter scores (#60)', () => {
  const QUARTERS_FIXTURE = `
    <main id="feed">
      <section class="Scoreboard" id="protected" data-game-date="2026-12-07">
        <ul>
          <li>
            <div class="ScoreCell__TeamName">76ers</div>
            <div class="ScoreboardScoreCell__Value" id="phi-q1">30</div>
            <div class="ScoreCell__Score" id="phi-score">112</div>
          </li>
          <li>
            <div class="ScoreCell__TeamName">Celtics</div>
            <div class="ScoreboardScoreCell__Value" id="bos-q1">25</div>
            <div class="ScoreCell__Score" id="bos-score">108</div>
          </li>
        </ul>
      </section>
      <section class="Scoreboard" id="unprotected">
        <ul>
          <li>
            <div class="ScoreCell__TeamName">Lakers</div>
            <div class="ScoreboardScoreCell__Value" id="lal-q1">20</div>
            <div class="ScoreCell__Score" id="lal-score">99</div>
          </li>
          <li>
            <div class="ScoreCell__TeamName">Heat</div>
            <div class="ScoreboardScoreCell__Value" id="mia-q1">22</div>
            <div class="ScoreCell__Score" id="mia-score">101</div>
          </li>
        </ul>
      </section>
    </main>
  `;

  beforeEach(() => {
    document.body.innerHTML = QUARTERS_FIXTURE;
  });

  it('hides quarter scores before state has loaded', () => {
    for (const id of ['phi-q1', 'bos-q1', 'lal-q1', 'mia-q1']) {
      expect(isHidden(id)).toBe(true);
    }
  });

  it('shows unprotected quarter scores and blurs protected ones once checked', () => {
    scan();

    expect(isHidden('lal-q1')).toBe(false);
    expect(score('lal-q1').hasAttribute('data-ss-blurred')).toBe(false);

    expect(isHidden('phi-q1')).toBe(false);
    expect(score('phi-q1').hasAttribute('data-ss-blurred')).toBe(true);
    expect(score('bos-q1').hasAttribute('data-ss-blurred')).toBe(true);
  });
});

describe('early hiding of the winner arrow (#60)', () => {
  it('hides the winner arrow until checked, then keeps it hidden for a protected game', () => {
    document.body.innerHTML = `
      <section class="Scoreboard" data-game-date="2026-12-07">
        <ul>
          <li><div class="ScoreCell__TeamName">76ers</div><div class="ScoreCell__Score">112</div></li>
          <li>
            <div class="ScoreCell__TeamName">Celtics</div><div class="ScoreCell__Score">108</div>
            <svg class="ScoreboardScoreCell__WinnerIcon" id="arrow"></svg>
          </li>
        </ul>
      </section>`;

    expect(isHidden('arrow')).toBe(true);

    scan();

    expect(isHidden('arrow')).toBe(false);
    expect(score('arrow').hasAttribute('data-ss-hidden')).toBe(true);
  });
});

describe('early hiding on the homepage strip (#62)', () => {
  const HOME_SCHEDULE: Schedule = {
    ...SCHEDULE,
    games: [
      {
        id: 'espn:401910090',
        league: 'NBA',
        homeTeamId: 'nba-mem',
        awayTeamId: 'nba-mil',
        startTimeUtc: '2026-12-12T22:00:00Z',
        status: 'scheduled',
      },
    ],
  };

  function scanHome(favoriteTeamIds: string[]): void {
    applyEspnProtection(document, {
      schedule: HOME_SCHEDULE,
      settings: { ...SETTINGS, favoriteTeamIds },
      watchedGameIds: [],
      hostname: 'www.espn.com',
      now: new Date('2026-12-13T00:30:00Z'),
    });
    markScoresChecked(document);
  }

  beforeEach(() => {
    document.body.innerHTML = HOMEPAGE_STRIP;
  });

  it('hides NBA scores before state has loaded, but not other leagues', () => {
    expect(isHidden('mil-score')).toBe(true);
    expect(isHidden('mem-score')).toBe(true);
    expect(isHidden('college-score')).toBe(false);
  });

  it('neutralizes team rows (arrow and gray) until checked, without hiding them', () => {
    const hint = (id: string) => score(id).matches(UNCHECKED_HINT_SELECTOR);
    expect(hint('mem-team')).toBe(true);
    expect(isHidden('mem-team')).toBe(false);
    expect(hint('college-team')).toBe(false);

    scanHome([]);

    expect(hint('mem-team')).toBe(false);
    expect(isHidden('mem-score')).toBe(false);
    expect(score('mem-team').hasAttribute('data-ss-neutral')).toBe(false);
  });

  it('keeps a protected game neutral and blurred after the check', () => {
    scanHome(['nba-mem']);

    expect(isHidden('mem-score')).toBe(false);
    expect(score('mem-score').hasAttribute('data-ss-blurred')).toBe(true);
    expect(score('mem-team').hasAttribute('data-ss-neutral')).toBe(true);
  });
});
