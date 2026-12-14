/**
 * ESPN-specific DOM selectors and page parsing.
 *
 * This file only understands ESPN page layouts. General protection decisions
 * remain in @stopspoiling/engine.
 */

import { isGameProtected } from '@stopspoiling/engine';
import {
  isSitePaused,
  teamIdFromLabel,
  type Schedule,
  type ScheduleGame,
  type Settings,
  type SavedMatch,
} from '@stopspoiling/shared';
import {
  BLURRED_ATTRIBUTE,
  HIDDEN_ATTRIBUTE,
  NEUTRAL_ATTRIBUTE,
  REVEALED_ATTRIBUTE,
} from '@/lib/reveal';

/**
 * A game card in the older score strip on the ESPN homepage (#62). The strip
 * mixes leagues, so only NBA cards count: a college "MIA" is not the Heat.
 */
export const ESPN_HOMEPAGE_CARD_SELECTOR = '.cscore.nba';
const ESPN_FEATURED_CARD_SELECTOR = 'header.game-strip.nba';
export const ESPN_FEATURED_RECORD_SELECTOR = `${ESPN_FEATURED_CARD_SELECTOR} .record`;

export const ESPN_GAME_SELECTOR = [
  '[data-ss-espn-game]',
  '.Scoreboard',
  '.ScoreCell',
  '.Gamestrip',
  '[data-testid="competitors"]',
  ESPN_HOMEPAGE_CARD_SELECTOR,
  ESPN_FEATURED_CARD_SELECTOR,
].join(', ');

export const ESPN_TEAM_SELECTOR = [
  '[data-ss-team]',
  '.ScoreCell__TeamName',
  '.Gamestrip__TeamName',
  '[data-testid="team-name"]',
  // Each homepage team has a long, short and abbreviated name. Read one.
  `${ESPN_HOMEPAGE_CARD_SELECTOR} .cscore_name--abbrev`,
  `${ESPN_FEATURED_CARD_SELECTOR} .team-name > .short-name`,
].join(', ');

export const ESPN_SCORE_SELECTOR = [
  '[data-ss-score]',
  '.ScoreCell__Score',
  '.Gamestrip__Score',
  '[data-testid="score"]',
  `${ESPN_HOMEPAGE_CARD_SELECTOR} .cscore_score`,
  `${ESPN_FEATURED_CARD_SELECTOR} .score-container > .score`,
].join(', ');

/** Quarter (and overtime) scores on the NBA scoreboard. They add up to the final score. */
export const ESPN_LINE_SCORE_SELECTOR = '.ScoreboardScoreCell__Value';

/** The arrow ESPN shows next to the winner of a finished game, on the scoreboard and in the score strip. */
export const ESPN_WINNER_ICON_SELECTOR =
  '.ScoreboardScoreCell__WinnerIcon, .ScoreCell__WinnerIcon';

/**
 * Team rows whose CSS draws winner arrows and grays out the loser's name.
 */
export const ESPN_RESULT_HINT_SELECTOR = [
  `${ESPN_HOMEPAGE_CARD_SELECTOR} .cscore_team`,
  `${ESPN_FEATURED_CARD_SELECTOR} .team`,
].join(', ');

export interface EspnGameBlock {
  container: HTMLElement;
  teamNames: [string, string];
  scoreElements: [HTMLElement, HTMLElement];
  /** Quarter scores. Hidden with the final score, but not used for matching. */
  lineScoreElements: HTMLElement[];
  /** Winner arrows. Hidden (not blurred) while the game is protected. */
  winnerIcons: Element[];
  /** Team rows whose CSS hints at the winner. Made neutral while the game is protected. */
  resultHints: HTMLElement[];
  scoreboardExtras: HTMLElement[];
  normalizedText: string;
}

function cleanText(value: string | null | undefined): string {
  return value?.replace(/\s+/g, ' ').trim() ?? '';
}

function uniqueElements(elements: HTMLElement[]): HTMLElement[] {
  return [...new Set(elements)];
}

/**
 * Reads one ESPN game block. Team names and scores may be in separate
 * elements. Returning null is safer than hiding an uncertain piece of content.
 */
export function readEspnGameBlock(
  container: HTMLElement,
): EspnGameBlock | null {
  const teamElements = uniqueElements([
    ...container.querySelectorAll<HTMLElement>(ESPN_TEAM_SELECTOR),
  ]);

  const scoreElements = uniqueElements([
    ...container.querySelectorAll<HTMLElement>(ESPN_SCORE_SELECTOR),
  ]);

  const teamNames = teamElements
    .map((element) => cleanText(element.textContent))
    .filter(Boolean);

  const scores = scoreElements
    .map((element) => cleanText(element.textContent))
    .filter(Boolean);

  if (
    teamNames.length !== 2 ||
    scoreElements.length !== 2 ||
    scores.length !== 2
  ) {
    return null;
  }

  // The engine expects a score pattern such as "112-108".
  const normalizedText =
    `${teamNames[0]} ${scores[0]}-${scores[1]} ${teamNames[1]}`;

  return {
    container,
    teamNames: [teamNames[0]!, teamNames[1]!],
    scoreElements: [scoreElements[0]!, scoreElements[1]!],
    lineScoreElements: [
      ...container.querySelectorAll<HTMLElement>(ESPN_LINE_SCORE_SELECTOR),
    ],
    winnerIcons: [...container.querySelectorAll(ESPN_WINNER_ICON_SELECTOR)],
    resultHints: [
      ...container.querySelectorAll<HTMLElement>(ESPN_RESULT_HINT_SELECTOR),
    ],
    scoreboardExtras: container.matches('.Scoreboard')
      ? [...container.querySelectorAll<HTMLElement>(
        '.ScoreboardScoreCell__RecordContainer, .Scoreboard__Callouts, .Scoreboard__Column--2, .Scoreboard__Column--3',
      )] : [...container.querySelectorAll<HTMLElement>(ESPN_FEATURED_RECORD_SELECTOR)],
    normalizedText,
  };
}

/**
 * Finds readable game blocks without returning the same nested block twice.
 */
export function findEspnGameBlocks(
  root: ParentNode = document,
): EspnGameBlock[] {
  const containers = [
    ...root.querySelectorAll<HTMLElement>(ESPN_GAME_SELECTOR),
  ];

  const gameContainers = containers.filter(
    (container) =>
      !containers.some(
        (other) => other !== container && container.contains(other),
      ),
  );

  return gameContainers
    .map(readEspnGameBlock)
    .filter((block): block is EspnGameBlock => block !== null);
}

/** ESPN's general and NBA landing pages share the same score strips. */
export function isEspnLandingPage(pathname: string): boolean {
  return pathname === '/' || pathname === '/nba' || pathname === '/nba/';
}

export interface EspnProtectionState {
  schedule: Schedule | null;
  settings: Settings;
  watchedGameIds: readonly string[];
  hostname: string;
  now?: Date;
  hideAllOnBoard?: boolean;
  hideAllOnLandingPage?: boolean;
  source?: 'demo';
  saved?: readonly SavedMatch[];
}

function sameTeams(
  game: ScheduleGame,
  firstTeamId: string,
  secondTeamId: string,
): boolean {
  return (
    (game.homeTeamId === firstTeamId &&
      game.awayTeamId === secondTeamId) ||
    (game.homeTeamId === secondTeamId &&
      game.awayTeamId === firstTeamId)
  );
}

/** The calendar date (YYYY-MM-DD) of an ISO time in the browser's time zone. */
function localDate(iso: string): string {
  const d = new Date(iso);
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}

function displayedDate(container: HTMLElement): string | null {
  const explicitDate = container.dataset.gameDate;
  if (explicitDate) return explicitDate.slice(0, 10);

  const time = container.querySelector<HTMLTimeElement>('time[datetime]');
  // The homepage strip has the start time on its date/time element (#62).
  const value =
    time?.dateTime ||
    container.querySelector<HTMLElement>('.cscore_date-time[data-date]')
      ?.dataset.date;
  if (!value) return null;
  // A value with a time is a moment, so use the viewer's local date for it.
  return value.includes('T') ? localDate(value) : value.slice(0, 10);
}

const GAME_LINK_ID = /gameId[/=](\d+)/;

/**
 * ESPN's id for the game a block shows, or null. Every layout has one
 * (#62): homepage cards in `data-id`, scoreboard games in the section id,
 * and all of them in the game link (`/nba/game/_/gameId/401910092` or
 * `/nba/game?gameId=401910092`). If these disagree, there is no id.
 */
export function espnGameId(container: HTMLElement): string | null {
  const ids = new Set<string>();

  if (container.matches(ESPN_HOMEPAGE_CARD_SELECTOR) && container.dataset.id) {
    ids.add(container.dataset.id);
  }
  if (container.matches('.Scoreboard') && /^\d+$/.test(container.id)) {
    ids.add(container.id);
  }
  for (const link of container.querySelectorAll('a[href*="gameId"]')) {
    const id = GAME_LINK_ID.exec(link.getAttribute('href') ?? '')?.[1];
    if (id) ids.add(id);
  }

  return ids.size === 1 ? [...ids][0]! : null;
}

/** True once the schedule comes from ESPN's feed (#56), so ids are `espn:<id>`. */
function usesEspnIds(schedule: Schedule): boolean {
  return schedule.games.some((game) => game.id.startsWith('espn:'));
}

/**
 * Finds the schedule game represented by an ESPN block.
 *
 * Matches by ESPN's game id when the schedule has ESPN ids. Otherwise, by
 * teams, and for repeated matchups a displayed date must identify exactly
 * one game. If the match is uncertain, nothing is hidden.
 */
export function matchScheduleGame(
  block: Pick<EspnGameBlock, 'container' | 'teamNames'>,
  schedule: Schedule | null,
): ScheduleGame | null {
  if (!schedule) return null;

  const firstTeamId = teamIdFromLabel(block.teamNames[0]);
  const secondTeamId = teamIdFromLabel(block.teamNames[1]);
  if (!firstTeamId || !secondTeamId) return null;

  // With ESPN ids on both sides the game is known exactly, even when the
  // same teams play twice. A block whose id isn't in the schedule is not a
  // scheduled game, so it is left alone. The teams must still agree.
  const espnId = espnGameId(block.container);
  if (espnId && usesEspnIds(schedule)) {
    const game = schedule.games.find((g) => g.id === `espn:${espnId}`);
    return game && sameTeams(game, firstTeamId, secondTeamId) ? game : null;
  }

  let candidates = schedule.games.filter((game) =>
    sameTeams(game, firstTeamId, secondTeamId),
  );

  const date = displayedDate(block.container);
  if (date) {
    candidates = candidates.filter(
      (game) =>
        game.startTimeUtc !== null && localDate(game.startTimeUtc) === date,
    );
  }

  return candidates.length === 1 ? candidates[0]! : null;
}

function clearProtection(block: EspnGameBlock): void {
  for (const score of [...block.scoreElements, ...block.lineScoreElements]) {
    // Only undo what we added, so ESPN's own attributes stay alone.
    if (!score.hasAttribute(BLURRED_ATTRIBUTE)) continue;
    score.removeAttribute(BLURRED_ATTRIBUTE);
    score.removeAttribute('data-ss-game-id');
    score.removeAttribute('data-ss-reason');
    score.removeAttribute('role');
    score.removeAttribute('aria-label');
    score.removeAttribute('tabindex');
  }

  for (const icon of [...block.winnerIcons, ...block.scoreboardExtras]) {
    if (!icon.hasAttribute(HIDDEN_ATTRIBUTE)) continue;
    icon.removeAttribute(HIDDEN_ATTRIBUTE);
    icon.removeAttribute('data-ss-game-id');
  }

  for (const hint of block.resultHints) {
    if (!hint.hasAttribute(NEUTRAL_ATTRIBUTE)) continue;
    hint.removeAttribute(NEUTRAL_ATTRIBUTE);
    hint.removeAttribute('data-ss-game-id');
  }
}

/**
 * A user-confirmed temporary reveal remains visible until page reload,
 * but only for the same game. ESPN can reuse an element for another one.
 */
function keepReveal(element: Element, gameId: string): boolean {
  if (!element.hasAttribute(REVEALED_ATTRIBUTE)) return false;
  if (element.getAttribute('data-ss-game-id') === gameId) return true;
  element.removeAttribute(REVEALED_ATTRIBUTE);
  return false;
}

/**
 * Applies the latest schedule and settings to existing ESPN score elements.
 * Returns the number of game blocks currently protected.
 */
export function applyEspnProtection(
  root: ParentNode,
  state: EspnProtectionState,
): number {
  const nowMs = (state.now ?? new Date()).getTime();
  const pausedForSite = isSitePaused(state.settings, state.hostname);

  let protectedGames = 0;

  for (const block of findEspnGameBlocks(root)) {
    const game = matchScheduleGame(block, state.schedule);
    const espnId = espnGameId(block.container) ?? espnGameId(block.container.closest('section.Scoreboard') ?? block.container);
    const [away, home] = block.teamNames.map(teamIdFromLabel);
    const hasNbaMatchup = away && home && away !== home &&
      !block.container.querySelector('a[href*="/gameId"]:not([href*="/nba/"])');
    const gameId = game?.id ?? (espnId && hasNbaMatchup ? `${state.source ?? 'espn'}:${espnId}` : null);
    const upcoming = block.container.matches(`${ESPN_FEATURED_CARD_SELECTOR}.pre`) ||
      Boolean(block.container.closest('.Scoreboard')?.querySelector('.ScoreboardScoreCell--pre'));
    const paused = state.settings.pausedGlobally || pausedForSite;
    const watched = gameId !== null && state.watchedGameIds.includes(gameId);
    const nbaTickerCard = block.container.closest('.HeaderScoreboard') &&
      block.container.querySelector('a[href*="/nba/"]');
    const hideAll = hasNbaMatchup && (
      (state.hideAllOnBoard && (block.container.closest('.Scoreboard') || nbaTickerCard)) ||
      (state.hideAllOnLandingPage &&
        (block.container.matches(`${ESPN_HOMEPAGE_CARD_SELECTOR}, ${ESPN_FEATURED_CARD_SELECTOR}`) || nbaTickerCard))
    );
    const saved = state.saved?.some((entry) => entry.id === gameId);
    const scheduledProtection = game?.status === 'scheduled' && game.startTimeUtc !== null &&
      isGameProtected(Date.parse(game.startTimeUtc), nowMs, {
        watched,
        hasSelectedTeam: state.settings.favoriteTeamIds.some((id) => id === game.homeTeamId || id === game.awayTeamId),
        windowHours: state.settings.spoilerWindowHours,
      });
    const protectedGame = !paused && !watched && !upcoming && !!gameId &&
      (hideAll || saved || scheduledProtection);

    if (!protectedGame || !gameId) {
      clearProtection(block);
      continue;
    }

    // The page layout already says these two elements are this game's scores,
    // so no text matching is needed (ESPN's score strip uses abbreviations).
    // Quarter scores add up to the final score, so they are hidden too (#60).
    for (const score of [...block.scoreElements, ...block.lineScoreElements]) {
      if (keepReveal(score, gameId)) continue;

      score.setAttribute(BLURRED_ATTRIBUTE, '');
      score.setAttribute('data-ss-game-id', gameId);
      score.setAttribute('data-ss-reason', 'score');
    }

    // The winner arrow gives the result away too, so hide it.
    for (const icon of [...block.winnerIcons, ...block.scoreboardExtras]) {
      if (keepReveal(icon, gameId)) continue;

      icon.setAttribute(HIDDEN_ATTRIBUTE, '');
      icon.setAttribute('data-ss-game-id', gameId);
    }

    // On the homepage the arrow and the loser's gray come from ESPN's CSS,
    // so the team rows get one color and no arrow instead (#62).
    for (const hint of block.resultHints) {
      if (keepReveal(hint, gameId)) continue;

      hint.setAttribute(NEUTRAL_ATTRIBUTE, '');
      hint.setAttribute('data-ss-game-id', gameId);
    }

    protectedGames += 1;
  }

  return protectedGames;
}

/**
 * Watches ESPN for newly added or changed content.
 *
 * Attribute changes are intentionally ignored so our own blur attributes
 * cannot trigger an observer loop.
 */
export function observeEspnChanges(
  root: Node,
  onChange: () => void,
): () => void {
  let updateQueued = false;

  const queueUpdate = () => {
    if (updateQueued) return;
    updateQueued = true;

    queueMicrotask(() => {
      updateQueued = false;
      onChange();
    });
  };

  const observer = new MutationObserver((records) => {
    const relevantChange = records.some(
      (record) =>
        record.type === 'characterData' ||
        [...record.addedNodes].some(
          (node) =>
            node instanceof Element || node.nodeType === Node.TEXT_NODE,
        ),
    );

    if (relevantChange) queueUpdate();
  });

  observer.observe(root, {
    childList: true,
    subtree: true,
    characterData: true,
  });

  return () => observer.disconnect();
}
