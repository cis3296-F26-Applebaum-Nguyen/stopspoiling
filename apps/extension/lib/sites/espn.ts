/**
 * ESPN-specific DOM selectors and page parsing.
 *
 * This file only understands ESPN page layouts. General protection decisions
 * remain in @stopspoiling/engine.
 */

import { isGameProtected, matchSpoiler } from '@stopspoiling/engine';
import {
  NBA_TEAMS,
  teamNamesFor,
  type Schedule,
  type ScheduleGame,
  type Settings,
} from '@stopspoiling/shared';
import {
  BLURRED_ATTRIBUTE,
  REVEALED_ATTRIBUTE,
} from '@/lib/reveal';

export const ESPN_GAME_SELECTOR = [
  '[data-ss-espn-game]',
  '.Scoreboard',
  '.ScoreCell',
  '.Gamestrip',
  '[data-testid="competitors"]',
].join(', ');

export const ESPN_TEAM_SELECTOR = [
  '[data-ss-team]',
  '.ScoreCell__TeamName',
  '.Gamestrip__TeamName',
  '[data-testid="team-name"]',
].join(', ');

export const ESPN_SCORE_SELECTOR = [
  '[data-ss-score]',
  '.ScoreCell__Score',
  '.Gamestrip__Score',
  '[data-testid="score"]',
].join(', ');

export interface EspnGameBlock {
  container: HTMLElement;
  teamNames: [string, string];
  scoreElements: [HTMLElement, HTMLElement];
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

export interface EspnProtectionState {
  schedule: Schedule | null;
  settings: Settings;
  watchedGameIds: readonly string[];
  hostname: string;
  now?: Date;
}

function normalizeName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

/** Converts an ESPN team name, nickname, abbreviation or alias to our team ID. */
export function findTeamId(name: string): string | null {
  const wanted = normalizeName(name);

  for (const team of NBA_TEAMS) {
    const names = [
      team.name,
      team.shortName,
      team.abbr,
      ...team.aliases,
      ...(team.providerNames ?? []),
    ];

    if (names.some((candidate) => normalizeName(candidate) === wanted)) {
      return team.id;
    }
  }

  return null;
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

function displayedDate(container: HTMLElement): string | null {
  const explicitDate = container.dataset.gameDate;
  if (explicitDate) return explicitDate.slice(0, 10);

  const time = container.querySelector<HTMLTimeElement>('time[datetime]');
  return time?.dateTime ? time.dateTime.slice(0, 10) : null;
}

/**
 * Finds the schedule game represented by an ESPN block.
 *
 * For repeated matchups, a displayed date must identify exactly one game.
 * If the match is uncertain, nothing is hidden.
 */
export function matchScheduleGame(
  block: EspnGameBlock,
  schedule: Schedule | null,
): ScheduleGame | null {
  if (!schedule) return null;

  const firstTeamId = findTeamId(block.teamNames[0]);
  const secondTeamId = findTeamId(block.teamNames[1]);
  if (!firstTeamId || !secondTeamId) return null;

  let candidates = schedule.games.filter((game) =>
    sameTeams(game, firstTeamId, secondTeamId),
  );

  const date = displayedDate(block.container);
  if (date) {
    candidates = candidates.filter(
      (game) => game.startTimeUtc?.slice(0, 10) === date,
    );
  }

  return candidates.length === 1 ? candidates[0]! : null;
}

function clearProtection(block: EspnGameBlock): void {
  for (const score of block.scoreElements) {
    score.removeAttribute(BLURRED_ATTRIBUTE);
    score.removeAttribute('data-ss-game-id');
    score.removeAttribute('data-ss-reason');
  }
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
  const pausedForSite = state.settings.pausedSites.some(
    (site) =>
      state.hostname === site || state.hostname.endsWith(`.${site}`),
  );

  let protectedGames = 0;

  for (const block of findEspnGameBlocks(root)) {
    const game = matchScheduleGame(block, state.schedule);

    if (
      !game ||
      game.status !== 'scheduled' ||
      game.startTimeUtc === null
    ) {
      clearProtection(block);
      continue;
    }

    const hasSelectedTeam =
      state.settings.favoriteTeamIds.includes(game.homeTeamId) ||
      state.settings.favoriteTeamIds.includes(game.awayTeamId);

    const protectedGame = isGameProtected(
      Date.parse(game.startTimeUtc),
      nowMs,
      {
        watched: state.watchedGameIds.includes(game.id),
        hasSelectedTeam,
        pausedGlobally: state.settings.pausedGlobally,
        pausedForSite,
        windowHours: state.settings.spoilerWindowHours,
      },
    );

    const engineMatch = matchSpoiler(
      block.normalizedText,
      [
        {
          id: game.id,
          teams: [
            teamNamesFor(game.homeTeamId),
            teamNamesFor(game.awayTeamId),
          ],
          isProtected: protectedGame,
        },
      ],
      game.id,
    );

    if (!engineMatch) {
      clearProtection(block);
      continue;
    }

    for (const score of block.scoreElements) {
      // A user-confirmed temporary reveal remains visible until page reload,
      // but only for the same game. ESPN can reuse an element for another one.
      if (score.hasAttribute(REVEALED_ATTRIBUTE)) {
        if (score.getAttribute('data-ss-game-id') === engineMatch.gameId) {
          continue;
        }
        score.removeAttribute(REVEALED_ATTRIBUTE);
      }

      score.setAttribute(BLURRED_ATTRIBUTE, '');
      score.setAttribute('data-ss-game-id', engineMatch.gameId);
      score.setAttribute('data-ss-reason', engineMatch.reason);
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