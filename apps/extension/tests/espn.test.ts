import { beforeEach, describe, expect, it } from 'vitest';

import {
  applyEspnProtection,
  espnGameId,
  findEspnGameBlocks,
  matchScheduleGame,
  observeEspnChanges,
  readEspnGameBlock,
} from '@/lib/sites/espn';
import { prepareBlurred, PROVISIONAL_BLUR_CSS } from '@/lib/reveal';
import type { Schedule, Settings } from '@stopspoiling/shared';
import { HOMEPAGE_STRIP } from './espn-homepage-fixture';

const SCOREBOARD_FIXTURE = `
  <main>
    <section class="Scoreboard">
      <article class="ScoreCell" id="sixers-celtics">
        <span class="ScoreCell__TeamName">76ers</span>
        <span class="ScoreCell__Score">112</span>

        <span class="ScoreCell__TeamName">Celtics</span>
        <span class="ScoreCell__Score">108</span>

        <a href="/nba/game/_/gameId/1">Game details</a>
      </article>

      <article class="ScoreCell" id="lakers-heat">
        <span class="ScoreCell__TeamName">Lakers</span>
        <span class="ScoreCell__Score">99</span>

        <span class="ScoreCell__TeamName">Heat</span>
        <span class="ScoreCell__Score">101</span>
      </article>
    </section>

    <p id="unrelated">The 76ers announced a community event.</p>
  </main>
`;

const GAME_PAGE_FIXTURE = `
  <section class="Gamestrip" id="game-page">
    <div>
      <span class="Gamestrip__TeamName">Philadelphia 76ers</span>
      <span class="Gamestrip__Score">120</span>
    </div>

    <div>
      <span class="Gamestrip__TeamName">Boston Celtics</span>
      <span class="Gamestrip__Score">118</span>
    </div>

    <button id="box-score">Box Score</button>
  </section>
`;

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('ESPN page parsing', () => {
  it('finds separate games inside a scoreboard wrapper', () => {
    document.body.innerHTML = SCOREBOARD_FIXTURE;

    const games = findEspnGameBlocks(document);

    expect(games).toHaveLength(2);
    expect(games[0]?.container.id).toBe('sixers-celtics');
    expect(games[0]?.teamNames).toEqual(['76ers', 'Celtics']);
    expect(games[0]?.normalizedText).toBe('76ers 112-108 Celtics');

    expect(games[1]?.container.id).toBe('lakers-heat');
    expect(games[1]?.normalizedText).toBe('Lakers 99-101 Heat');
  });

  it('reads team names and scores from separate DOM elements', () => {
    document.body.innerHTML = GAME_PAGE_FIXTURE;

    const container = document.getElementById('game-page') as HTMLElement;
    const game = readEspnGameBlock(container);

    expect(game).not.toBeNull();
    expect(game?.teamNames).toEqual([
      'Philadelphia 76ers',
      'Boston Celtics',
    ]);
    expect(game?.scoreElements).toHaveLength(2);
    expect(game?.normalizedText).toBe(
      'Philadelphia 76ers 120-118 Boston Celtics',
    );
  });

  it('does not treat an unrelated team mention as a game score', () => {
    document.body.innerHTML = `
      <article>
        <p>Philadelphia 76ers community event starts tomorrow.</p>
      </article>
    `;

    expect(findEspnGameBlocks(document)).toEqual([]);
  });

  it('returns null when a game block is incomplete or uncertain', () => {
    document.body.innerHTML = `
      <section class="ScoreCell" id="incomplete">
        <span class="ScoreCell__TeamName">76ers</span>
        <span class="ScoreCell__Score">112</span>
      </section>
    `;

    const container = document.getElementById('incomplete') as HTMLElement;
    expect(readEspnGameBlock(container)).toBeNull();
  });

  it('keeps page controls outside the score elements', () => {
    document.body.innerHTML = GAME_PAGE_FIXTURE;

    const game = findEspnGameBlocks(document)[0]!;
    const button = document.getElementById('box-score')!;

    expect(game.scoreElements).not.toContain(button);
    expect(button.textContent).toBe('Box Score');
  });
});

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
  ],
};

const PROTECTED_FIXTURE = `
  <article
    class="ScoreCell"
    id="protected-game"
    data-game-date="2026-12-07"
  >
    <span class="ScoreCell__TeamName">76ers</span>
    <span class="ScoreCell__Score" id="phi-score">112</span>

    <span class="ScoreCell__TeamName">Celtics</span>
    <span class="ScoreCell__Score" id="bos-score">108</span>

    <a id="game-link" href="/nba/game/_/gameId/401">
      Game details
    </a>
  </article>
`;

function apply(
  overrides: Partial<{
    settings: Settings;
    watchedGameIds: string[];
    schedule: Schedule | null;
  }> = {},
): number {
  return applyEspnProtection(document, {
    schedule: overrides.schedule ?? SCHEDULE,
    settings: overrides.settings ?? SETTINGS,
    watchedGameIds: overrides.watchedGameIds ?? [],
    hostname: 'www.espn.com',
    now: new Date('2026-12-07T21:00:00Z'),
  });
}

describe('ESPN score protection', () => {
  beforeEach(() => {
    document.body.innerHTML = PROTECTED_FIXTURE;
  });

  it('blurs only the score elements for a protected game', () => {
    expect(apply()).toBe(1);

    expect(
      document.getElementById('phi-score')?.hasAttribute('data-ss-blurred'),
    ).toBe(true);

    expect(
      document.getElementById('bos-score')?.hasAttribute('data-ss-blurred'),
    ).toBe(true);

    expect(
      document.getElementById('game-link')?.hasAttribute('data-ss-blurred'),
    ).toBe(false);
  });

  it('does not blur a watched game', () => {
    expect(apply({ watchedGameIds: ['espn:401'] })).toBe(0);

    expect(
      document.getElementById('phi-score')?.hasAttribute('data-ss-blurred'),
    ).toBe(false);
  });

  it('does not blur when neither team is selected', () => {
    expect(
      apply({
        settings: {
          ...SETTINGS,
          favoriteTeamIds: ['nba-lal'],
        },
      }),
    ).toBe(0);
  });

  it('removes existing protection when settings change', () => {
    apply();

    expect(
      document.getElementById('phi-score')?.hasAttribute('data-ss-blurred'),
    ).toBe(true);

    apply({
      settings: {
        ...SETTINGS,
        pausedGlobally: true,
      },
    });

    expect(
      document.getElementById('phi-score')?.hasAttribute('data-ss-blurred'),
    ).toBe(false);
  });

  it('keeps a temporary reveal visible during reevaluation', () => {
    apply();

    const score = document.getElementById('phi-score')!;
    score.removeAttribute('data-ss-blurred');
    score.setAttribute('data-ss-revealed', '');

    apply();

    expect(score.hasAttribute('data-ss-blurred')).toBe(false);
    expect(score.hasAttribute('data-ss-revealed')).toBe(true);
  });

  it('uses the date to distinguish repeated matchups', () => {
    const repeatedSchedule: Schedule = {
      ...SCHEDULE,
      games: [
        SCHEDULE.games[0]!,
        {
          ...SCHEDULE.games[0]!,
          id: 'espn:402',
          startTimeUtc: '2026-12-10T20:00:00Z',
        },
      ],
    };

    const block = findEspnGameBlocks(document)[0]!;
    expect(matchScheduleGame(block, repeatedSchedule)?.id).toBe('espn:401');
  });

  it('does not guess when repeated matchups have no date context', () => {
    document
      .getElementById('protected-game')
      ?.removeAttribute('data-game-date');
    // No game link either, so there is no ESPN game id to go by.
    document.getElementById('game-link')?.remove();

    const repeatedSchedule: Schedule = {
      ...SCHEDULE,
      games: [
        SCHEDULE.games[0]!,
        {
          ...SCHEDULE.games[0]!,
          id: 'espn:402',
          startTimeUtc: '2026-12-10T20:00:00Z',
        },
      ],
    };

    const block = findEspnGameBlocks(document)[0]!;
    expect(matchScheduleGame(block, repeatedSchedule)).toBeNull();
  });
});

const flushObserver = () =>
  new Promise((resolve) => setTimeout(resolve, 0));

describe('ESPN dynamic page updates', () => {
  it('protects a game added after the page initially loads', async () => {
    document.body.innerHTML = '<main id="feed"></main>';

    const stopWatching = observeEspnChanges(document.body, () => {
      apply();
    });

    document.getElementById('feed')?.insertAdjacentHTML(
      'beforeend',
      PROTECTED_FIXTURE,
    );

    await flushObserver();

    expect(
      document.getElementById('phi-score')?.hasAttribute('data-ss-blurred'),
    ).toBe(true);

    expect(
      document.getElementById('bos-score')?.hasAttribute('data-ss-blurred'),
    ).toBe(true);

    stopWatching();
  });

  it('does not react to its own blur attribute changes', async () => {
    document.body.innerHTML = PROTECTED_FIXTURE;
    let observerCalls = 0;

    const stopWatching = observeEspnChanges(document.body, () => {
      observerCalls += 1;
    });

    apply();
    await flushObserver();

    expect(observerCalls).toBe(0);

    stopWatching();
  });

  it('combines multiple quick page additions into one update', async () => {
    document.body.innerHTML = '<main id="feed"></main>';
    let observerCalls = 0;

    const stopWatching = observeEspnChanges(document.body, () => {
      observerCalls += 1;
    });

    const feed = document.getElementById('feed')!;
    feed.append(document.createElement('section'));
    feed.append(document.createElement('article'));

    await flushObserver();

    expect(observerCalls).toBe(1);

    stopWatching();
  });
});

describe('ESPN review fixes (#53)', () => {
  const STRIP_SCHEDULE: Schedule = {
    ...SCHEDULE,
    games: [
      {
        id: 'espn:mia-ind',
        league: 'NBA',
        homeTeamId: 'nba-ind',
        awayTeamId: 'nba-mia',
        startTimeUtc: '2026-12-07T20:00:00Z',
        status: 'scheduled',
      },
      {
        id: 'espn:gsw-nop',
        league: 'NBA',
        homeTeamId: 'nba-nop',
        awayTeamId: 'nba-gsw',
        startTimeUtc: '2026-12-07T20:00:00Z',
        status: 'scheduled',
      },
    ],
  };

  it('blurs the score strip, which uses abbreviations and ESPN short forms', () => {
    document.body.innerHTML = `
      <article class="ScoreCell">
        <span class="ScoreCell__TeamName">MIA</span>
        <span class="ScoreCell__Score" id="mia">100</span>
        <span class="ScoreCell__TeamName">IND</span>
        <span class="ScoreCell__Score" id="ind">98</span>
      </article>
      <article class="ScoreCell">
        <span class="ScoreCell__TeamName">GS</span>
        <span class="ScoreCell__Score" id="gs">110</span>
        <span class="ScoreCell__TeamName">NO</span>
        <span class="ScoreCell__Score" id="no">105</span>
      </article>
    `;

    const count = apply({
      schedule: STRIP_SCHEDULE,
      settings: { ...SETTINGS, favoriteTeamIds: ['nba-mia', 'nba-gsw'] },
    });

    expect(count).toBe(2);
    for (const id of ['mia', 'ind', 'gs', 'no']) {
      expect(document.getElementById(id)?.hasAttribute('data-ss-blurred')).toBe(true);
    }
    expect(document.getElementById('gs')?.getAttribute('data-ss-game-id')).toBe('espn:gsw-nop');
  });

  it("matches a date shown on the page against the game's local date, not UTC", () => {
    const originalTz = process.env.TZ;
    process.env.TZ = 'America/New_York';
    try {
      // 7:30 pm ET on Dec 7 is 00:30 UTC on Dec 8.
      const evening: Schedule = {
        ...SCHEDULE,
        games: [{ ...SCHEDULE.games[0]!, startTimeUtc: '2026-12-08T00:30:00Z' }],
      };
      document.body.innerHTML = PROTECTED_FIXTURE;
      const block = findEspnGameBlocks(document)[0]!;

      expect(matchScheduleGame(block, evening)?.id).toBe('espn:401');
    } finally {
      if (originalTz === undefined) delete process.env.TZ;
      else process.env.TZ = originalTz;
    }
  });

  it('removes the accessibility attributes it added when a score stops being protected', () => {
    document.body.innerHTML = PROTECTED_FIXTURE;
    apply();
    prepareBlurred(document);

    const score = document.getElementById('phi-score')!;
    expect(score.getAttribute('role')).toBe('button');

    apply({ settings: { ...SETTINGS, pausedGlobally: true } });

    expect(score.hasAttribute('data-ss-blurred')).toBe(false);
    expect(score.hasAttribute('role')).toBe(false);
    expect(score.hasAttribute('aria-label')).toBe(false);
    expect(score.hasAttribute('tabindex')).toBe(false);
  });

  it("leaves ESPN's own attributes alone on scores it never blurred", () => {
    document.body.innerHTML = PROTECTED_FIXTURE;
    const score = document.getElementById('phi-score')!;
    score.setAttribute('role', 'cell');

    apply({ watchedGameIds: ['espn:401'] });

    expect(score.getAttribute('role')).toBe('cell');
  });
});

describe('ESPN quarter scores (#60)', () => {
  // Shaped like a live scoreboard row on Dec 12, 2026, without images and styling classes.
  function scoreboardRow(
    id: string,
    espnId: number,
    teams: [string, string],
    quarters: [number[], number[]],
    totals: [number, number],
  ): string {
    const side = (i: 0 | 1) => `
      <li class="ScoreboardScoreCell__Item">
        <div class="ScoreCell__Team">
          <div class="ScoreCell__TeamName">${teams[i]}</div>
          <div class="ScoreboardScoreCell__RecordContainer">(<span class="ScoreboardScoreCell__Record">5-20</span>)</div>
        </div>
        <div class="ScoreboardScoreCell_Linescores">
          ${quarters[i].map((q, n) => `<div class="ScoreboardScoreCell__Value" id="${id}-${i}-q${n + 1}">${q}</div>`).join('')}
        </div>
        <div class="ScoreCell__Score" id="${id}-${i}-total">${totals[i]}</div>
      </li>`;
    return `
      <section class="Scoreboard" id="${id}" data-game-date="2026-12-07">
        <ul>${side(0)}${side(1)}</ul>
        <a href="/nba/game/_/gameId/${espnId}" id="${id}-gamecast">Gamecast</a>
      </section>`;
  }

  const QUARTER_SCHEDULE: Schedule = {
    ...SCHEDULE,
    games: [
      SCHEDULE.games[0]!,
      {
        id: 'espn:501',
        league: 'NBA',
        homeTeamId: 'nba-mia',
        awayTeamId: 'nba-lal',
        startTimeUtc: '2026-12-07T20:00:00Z',
        status: 'scheduled',
      },
    ],
  };

  const quarterIds = (id: string) =>
    [0, 1].flatMap((i) => [1, 2, 3, 4].map((q) => `${id}-${i}-q${q}`));
  const blurred = (id: string) =>
    document.getElementById(id)!.hasAttribute('data-ss-blurred');

  beforeEach(() => {
    document.body.innerHTML =
      scoreboardRow('phi', 401, ['76ers', 'Celtics'], [[21, 22, 37, 13], [28, 39, 31, 27]], [93, 125]) +
      scoreboardRow('lal', 501, ['Lakers', 'Heat'], [[30, 25, 20, 24], [26, 27, 22, 26]], [99, 101]);
  });

  it('reads quarter scores without changing how the game is matched', () => {
    const block = findEspnGameBlocks(document).find((b) => b.container.id === 'phi')!;

    expect(block.scoreElements.map((e) => e.id)).toEqual(['phi-0-total', 'phi-1-total']);
    expect(block.lineScoreElements).toHaveLength(8);
    expect(block.normalizedText).toBe('76ers 93-125 Celtics');
    expect(matchScheduleGame(block, QUARTER_SCHEDULE)?.id).toBe('espn:401');
  });

  it("blurs a protected game's quarter scores along with its final score", () => {
    expect(apply({ schedule: QUARTER_SCHEDULE })).toBe(1);

    for (const id of [...quarterIds('phi'), 'phi-0-total', 'phi-1-total']) {
      expect(blurred(id)).toBe(true);
    }
    expect(document.getElementById('phi-0-q1')?.getAttribute('data-ss-game-id')).toBe('espn:401');
    expect(blurred('phi-gamecast')).toBe(false);

    // The Lakers game has no followed team.
    for (const id of [...quarterIds('lal'), 'lal-0-total', 'lal-1-total']) {
      expect(blurred(id)).toBe(false);
    }
  });

  it('shows the quarter scores again when the game is marked watched', () => {
    apply({ schedule: QUARTER_SCHEDULE });
    prepareBlurred(document);

    apply({ schedule: QUARTER_SCHEDULE, watchedGameIds: ['espn:401'] });

    for (const id of quarterIds('phi')) {
      const cell = document.getElementById(id)!;
      expect(cell.hasAttribute('data-ss-blurred')).toBe(false);
      expect(cell.hasAttribute('role')).toBe(false);
      expect(cell.hasAttribute('tabindex')).toBe(false);
    }
  });

  it('keeps a revealed quarter score visible, but not if ESPN reuses it for another game', () => {
    apply({ schedule: QUARTER_SCHEDULE });

    const same = document.getElementById('phi-0-q1')!;
    same.removeAttribute('data-ss-blurred');
    same.setAttribute('data-ss-revealed', '');

    const reused = document.getElementById('phi-0-q2')!;
    reused.removeAttribute('data-ss-blurred');
    reused.setAttribute('data-ss-revealed', '');
    reused.setAttribute('data-ss-game-id', 'espn:other');

    apply({ schedule: QUARTER_SCHEDULE });

    expect(same.hasAttribute('data-ss-blurred')).toBe(false);
    expect(reused.hasAttribute('data-ss-blurred')).toBe(true);
    expect(reused.hasAttribute('data-ss-revealed')).toBe(false);
  });
});

describe('ESPN winner hints (#60)', () => {
  // Shaped like the live scoreboard after Bucks @ Grizzlies went final on Dec 12, 2026.
  const FINAL_FIXTURE = `
    <section class="Scoreboard" id="final" data-game-date="2026-12-07">
      <ul>
        <li class="ScoreboardScoreCell__Item ScoreboardScoreCell__Item--loser">
          <div class="ScoreCell__TeamName">Celtics</div>
          <div class="ScoreboardScoreCell__Value" id="bos-q1">21</div>
          <div class="ScoreCell__Score" id="bos-total">103</div>
        </li>
        <li class="ScoreboardScoreCell__Item ScoreboardScoreCell__Item--winner">
          <div class="ScoreCell__TeamName">76ers</div>
          <div class="ScoreboardScoreCell__Value" id="phi-q1">28</div>
          <div class="ScoreCell__Score" id="phi-total">136</div>
          <svg class="ScoreboardScoreCell__WinnerIcon icon__svg" id="arrow"><use></use></svg>
        </li>
      </ul>
    </section>
    <div class="ScoreCell ScoreCell--post" data-game-date="2026-12-07">
      <ul>
        <li class="ScoreCell__Item--loser">
          <div class="ScoreCell__TeamName">BOS</div>
          <div class="ScoreCell__Score">103</div>
        </li>
        <li class="ScoreCell__Item--winner">
          <div class="ScoreCell__TeamName">PHI</div>
          <div class="ScoreCell__Score">136</div>
          <svg class="ScoreCell__WinnerIcon icon__svg" id="strip-arrow"><use></use></svg>
        </li>
      </ul>
    </div>
  `;

  const arrow = () => document.getElementById('arrow')!;

  beforeEach(() => {
    document.body.innerHTML = FINAL_FIXTURE;
  });

  it('hides the winner arrow on the scoreboard and in the score strip', () => {
    expect(apply()).toBe(2);

    expect(arrow().hasAttribute('data-ss-hidden')).toBe(true);
    expect(arrow().getAttribute('data-ss-game-id')).toBe('espn:401');
    expect(document.getElementById('strip-arrow')?.hasAttribute('data-ss-hidden')).toBe(true);
    // The arrow is hidden, not turned into a blurred score button.
    expect(arrow().hasAttribute('data-ss-blurred')).toBe(false);
  });

  it('shows the winner arrow again when the game is marked watched', () => {
    apply();
    apply({ watchedGameIds: ['espn:401'] });

    expect(arrow().hasAttribute('data-ss-hidden')).toBe(false);
    expect(arrow().hasAttribute('data-ss-game-id')).toBe(false);
  });

  it('gives every blurred score the same color, so a grayed-out loser does not show through', () => {
    const style = document.createElement('style');
    style.textContent = `
      .ScoreboardScoreCell__Item--loser .ScoreCell__Score,
      .ScoreboardScoreCell__Item--loser .ScoreboardScoreCell__Value { color: rgb(108, 109, 111); }
      .ScoreCell__Score, .ScoreboardScoreCell__Value { color: rgb(0, 0, 0); }
      ${PROVISIONAL_BLUR_CSS}
    `;
    document.head.append(style);
    try {
      apply();

      const colors = ['bos-total', 'phi-total', 'bos-q1', 'phi-q1'].map(
        (id) => getComputedStyle(document.getElementById(id)!).color,
      );
      expect(new Set(colors).size).toBe(1);
    } finally {
      style.remove();
    }
  });
});

describe('ESPN homepage score strip (#62)', () => {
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
      {
        id: 'espn:401910091',
        league: 'NBA',
        homeTeamId: 'nba-was',
        awayTeamId: 'nba-cha',
        startTimeUtc: '2026-12-13T00:00:00Z',
        status: 'scheduled',
      },
    ],
  };

  function applyHome(
    overrides: Partial<{
      schedule: Schedule;
      favoriteTeamIds: string[];
      watchedGameIds: string[];
    }> = {},
  ): number {
    return applyEspnProtection(document, {
      schedule: overrides.schedule ?? HOME_SCHEDULE,
      settings: {
        ...SETTINGS,
        favoriteTeamIds: overrides.favoriteTeamIds ?? ['nba-mem', 'nba-was', 'nba-mia'],
      },
      watchedGameIds: overrides.watchedGameIds ?? [],
      hostname: 'www.espn.com',
      now: new Date('2026-12-13T00:30:00Z'),
    });
  }

  const el = (id: string) => document.getElementById(id)!;
  const blurred = (id: string) => el(id).hasAttribute('data-ss-blurred');
  const neutral = (id: string) => el(id).hasAttribute('data-ss-neutral');

  beforeEach(() => {
    document.body.innerHTML = HOMEPAGE_STRIP;
  });

  it('reads NBA cards by their abbreviations and skips other leagues', () => {
    const games = findEspnGameBlocks(document);

    expect(games.map((game) => game.container.id)).toEqual(['live', 'final']);
    expect(games[0]?.teamNames).toEqual(['CHA', 'WSH']);
    expect(games[1]?.normalizedText).toBe('MIL 103-136 MEM');
  });

  it('blurs both scores of a followed game, live or final', () => {
    expect(applyHome()).toBe(2);

    for (const id of ['cha-score', 'wsh-score', 'mil-score', 'mem-score']) {
      expect(blurred(id)).toBe(true);
    }
    expect(el('mem-score').getAttribute('data-ss-game-id')).toBe('espn:401910090');
    expect(el('cha-score').getAttribute('data-ss-game-id')).toBe('espn:401910091');
  });

  it('leaves a college game alone even when its abbreviation is an NBA team', () => {
    applyHome();

    expect(blurred('college-score')).toBe(false);
    expect(neutral('college-team')).toBe(false);
  });

  it('removes the winner arrow and the gray loser from team rows', () => {
    applyHome();

    expect(neutral('mil-team')).toBe(true);
    expect(neutral('mem-team')).toBe(true);
    // The rows stay visible: only the CSS hints go.
    expect(el('mem-team').hasAttribute('data-ss-hidden')).toBe(false);
  });

  it('gives both teams one color, so the grayed-out loser does not show', () => {
    const style = document.createElement('style');
    // The colors ESPN used on Dec 12.
    style.textContent = `
      .cscore_truncate, .cscore_score { color: rgb(29, 30, 31); }
      .cscore_item--loser .cscore_truncate,
      .cscore_item--loser .cscore_score { color: rgb(165, 166, 167); }
      ${PROVISIONAL_BLUR_CSS}
    `;
    document.head.append(style);
    try {
      applyHome();

      const colors = ['mil-names', 'mem-names', 'mil-score', 'mem-score'].map(
        (id) => getComputedStyle(el(id)).color,
      );
      expect(new Set(colors).size).toBe(1);
    } finally {
      style.remove();
    }
  });

  it("matches by ESPN's game id when teams and date alone are not enough", () => {
    const schedule: Schedule = {
      ...HOME_SCHEDULE,
      games: [
        ...HOME_SCHEDULE.games,
        { ...HOME_SCHEDULE.games[0]!, id: 'espn:999' },
      ],
    };
    const block = findEspnGameBlocks(document).find((b) => b.container.id === 'final')!;

    expect(matchScheduleGame(block, schedule)?.id).toBe('espn:401910090');
  });

  it("does not trust a game id whose teams don't match the card", () => {
    const schedule: Schedule = {
      ...HOME_SCHEDULE,
      games: [{ ...HOME_SCHEDULE.games[0]!, homeTeamId: 'nba-phi', awayTeamId: 'nba-bos' }],
    };
    const block = findEspnGameBlocks(document).find((b) => b.container.id === 'final')!;

    expect(matchScheduleGame(block, schedule)).toBeNull();
  });

  it("with a TheSportsDB schedule, uses the card's start time to tell repeated matchups apart", () => {
    const schedule: Schedule = {
      ...HOME_SCHEDULE,
      games: [
        { ...HOME_SCHEDULE.games[1]!, id: 'tsdb:earlier', startTimeUtc: '2026-11-01T00:00:00Z' },
        { ...HOME_SCHEDULE.games[1]!, id: 'tsdb:2001' },
      ],
    };
    const block = findEspnGameBlocks(document).find((b) => b.container.id === 'live')!;

    expect(matchScheduleGame(block, schedule)?.id).toBe('tsdb:2001');
  });

  it('shows the scores and colors again when the game is marked watched', () => {
    applyHome();
    applyHome({ watchedGameIds: ['espn:401910090'] });

    expect(blurred('mem-score')).toBe(false);
    expect(neutral('mem-team')).toBe(false);
    expect(el('mem-team').hasAttribute('data-ss-game-id')).toBe(false);
    // The other game stays protected.
    expect(blurred('cha-score')).toBe(true);
  });

  it('leaves unfollowed games alone', () => {
    expect(applyHome({ favoriteTeamIds: ['nba-mem'] })).toBe(1);

    expect(blurred('cha-score')).toBe(false);
    expect(neutral('cha-team')).toBe(false);
  });
});

it('hides featured NBA scores and result hints until the game is watched', () => {
  const team = (side: string, name: string, score: number, record: string) => `
    <div class="team team-${side}">
      <div class="team-container icon-font-after">
        <span class="team-name"><span class="long-name">${name}</span><span class="short-name">${name}</span></span>
        <span class="record">${record}</span>
      </div>
      <div class="score-container"><span class="score update__score icon-font-after">${score}</span></div>
    </div>`;
  document.body.innerHTML = `
    <header class="game-strip post nba team-b-winner">
      <a class="competitors" href="/nba/game/_/gameId/401910100/pistons-pacers">
        ${team('a', 'Pistons', 108, '15-9')}
        <div class="game-status"><span class="game-time">Final</span></div>
        ${team('b', 'Pacers', 122, '10-15')}
      </a>
    </header>`;

  const state = { schedule: null, settings: { ...SETTINGS, favoriteTeamIds: [] },
    watchedGameIds: [], hostname: 'www.espn.com', hideAllOnLandingPage: true };
  expect(applyEspnProtection(document, state)).toBe(1);
  expect(document.querySelectorAll('.score[data-ss-blurred][data-ss-game-id="espn:401910100"]')).toHaveLength(2);
  expect(document.querySelectorAll('.team[data-ss-neutral]')).toHaveLength(2);
  expect(document.querySelectorAll('.record[data-ss-hidden]')).toHaveLength(2);

  expect(applyEspnProtection(document, { ...state, watchedGameIds: ['espn:401910100'] })).toBe(0);
  expect(document.querySelector('[data-ss-blurred], [data-ss-neutral], [data-ss-hidden]')).toBeNull();
});

describe('ESPN game ids (#56)', () => {
  // Shaped like the score strip on /nba/scoreboard on Dec 12, 2026: no date on the card.
  const stripCell = (espnId: number, scoreId: string) => `
    <div class="ScoreCell basketball nba ScoreCell--sm ScoreCell--in">
      <a href="/nba/game/_/gameId/${espnId}">
        <ul>
          <li><div class="ScoreCell__TeamName">ORL</div><div class="ScoreCell__Score" id="${scoreId}">31</div></li>
          <li><div class="ScoreCell__TeamName">PHI</div><div class="ScoreCell__Score">12</div></li>
        </ul>
      </a>
    </div>`;

  // The 76ers and Magic play twice within the schedule window.
  const twoMeetings = (prefix: 'espn' | 'tsdb', first: string, second: string): Schedule => ({
    ...SCHEDULE,
    games: [
      { id: `${prefix}:${first}`, league: 'NBA', homeTeamId: 'nba-phi', awayTeamId: 'nba-orl', startTimeUtc: '2026-12-07T20:00:00Z', status: 'scheduled' },
      { id: `${prefix}:${second}`, league: 'NBA', homeTeamId: 'nba-orl', awayTeamId: 'nba-phi', startTimeUtc: '2026-12-09T20:00:00Z', status: 'scheduled' },
    ],
  });

  const container = (html: string) => {
    document.body.innerHTML = html;
    return document.body.firstElementChild as HTMLElement;
  };

  it('reads the id from the scoreboard section and from game links', () => {
    expect(espnGameId(container(stripCell(401910092, 's')))).toBe('401910092');
    expect(espnGameId(container(
      '<section class="Scoreboard" id="401910092"><a href="/nba/boxscore/_/gameId/401910092">Box Score</a></section>',
    ))).toBe('401910092');
    expect(espnGameId(container(
      '<div class="ScoreCell"><a href="/nba/game?gameId=401910092">Gamecast</a></div>',
    ))).toBe('401910092');
    // Homepage strip cards (#62).
    expect(espnGameId(container(
      '<div class="cscore nba" data-id="401910092"><a class="cscore_link" href="/nba/game?gameId=401910092"></a></div>',
    ))).toBe('401910092');
  });

  it('has no id when the page gives none, or two that disagree', () => {
    expect(espnGameId(container('<div class="ScoreCell"></div>'))).toBeNull();
    expect(espnGameId(container(
      '<section class="Scoreboard" id="401910092"><a href="/nba/game/_/gameId/401910093">Gamecast</a></section>',
    ))).toBeNull();
  });

  it('blurs a repeated matchup with no date on the card, once the schedule has ESPN ids', () => {
    document.body.innerHTML = stripCell(401910092, 'orl-score');

    const count = apply({ schedule: twoMeetings('espn', '401910092', '401910200') });

    expect(count).toBe(1);
    expect(document.getElementById('orl-score')?.getAttribute('data-ss-game-id')).toBe('espn:401910092');
  });

  it("leaves a card alone when its ESPN id isn't in the schedule, even if the teams match", () => {
    document.body.innerHTML = stripCell(401910300, 'orl-score');

    expect(apply({ schedule: twoMeetings('espn', '401910092', '401910200') })).toBe(0);
    expect(document.getElementById('orl-score')?.hasAttribute('data-ss-blurred')).toBe(false);
  });

  it('with a TheSportsDB schedule, still matches by teams and date and skips an unclear repeat', () => {
    document.body.innerHTML = stripCell(401910092, 'orl-score');
    expect(apply({ schedule: twoMeetings('tsdb', '1', '2') })).toBe(0);

    document.body.innerHTML = PROTECTED_FIXTURE;
    expect(apply({ schedule: { ...SCHEDULE, games: [{ ...SCHEDULE.games[0]!, id: 'tsdb:1' }] } })).toBe(1);
  });
});
