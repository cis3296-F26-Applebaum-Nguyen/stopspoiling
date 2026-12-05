// The schedule format the updater publishes and the extension caches.
// Same fields as #38's services/schedule-updater/src/schedule-types.ts.
// It never contains scores or results.

export type League = 'NBA';

/** No "final" or "in progress": the schedule must not hint at results. */
export type GameStatus = 'scheduled' | 'postponed' | 'canceled';

export interface ScheduleGame {
  /** Provider-based ID, stable if the start time moves, e.g. "tsdb:2601914". */
  id: string;
  league: League;
  /** Team IDs from NBA_TEAMS, e.g. "nba-phi". */
  homeTeamId: string;
  awayTeamId: string;
  /** UTC time like "2026-11-24T00:30:00Z". null only when postponed or canceled. */
  startTimeUtc: string | null;
  status: GameStatus;
}

/** Short name for ScheduleGame. */
export type Game = ScheduleGame;

export interface Schedule {
  schemaVersion: 1;
  league: League;
  /** UTC time the updater ran. */
  generatedAt: string;
  /** An empty array is a valid schedule (for example, no games this week). */
  games: ScheduleGame[];
}

const GAME_ID = /^[a-z0-9]+:[A-Za-z0-9_-]+$/;
const TEAM_ID = /^nba-[a-z]{3}$/;
const UTC_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const GAME_KEYS = new Set(['id', 'league', 'homeTeamId', 'awayTeamId', 'startTimeUtc', 'status']);
const STATUSES = new Set(['scheduled', 'postponed', 'canceled']);

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** True for a real UTC time written exactly like "2026-11-24T00:30:00Z". */
export function isUtcTime(value: unknown): value is string {
  if (typeof value !== 'string' || !UTC_TIME.test(value)) return false;
  const date = new Date(value);
  // Rejects dates that roll over, like Feb 30.
  return !Number.isNaN(date.getTime()) && toUtcTime(date) === value;
}

/** Formats a date the way the schedule stores times: "2026-11-24T00:30:00Z" (no milliseconds). */
export function toUtcTime(date: Date): string {
  return `${date.toISOString().slice(0, 19)}Z`;
}

export function isGameId(value: unknown): value is string {
  return typeof value === 'string' && GAME_ID.test(value);
}

export function isTeamIdFormat(value: unknown): value is string {
  return typeof value === 'string' && TEAM_ID.test(value);
}

/**
 * Lists everything wrong with a downloaded schedule. An empty list means it's valid.
 * Same rules as #38's validate-output.ts.
 */
export function findScheduleProblems(value: unknown): string[] {
  if (!isObject(value)) return ['schedule must be an object'];
  const problems: string[] = [];

  if (value.schemaVersion !== 1) problems.push('schemaVersion must be 1');
  if (value.league !== 'NBA') problems.push('league must be "NBA"');
  if (!isUtcTime(value.generatedAt)) problems.push('generatedAt must be a valid UTC time');
  if (!Array.isArray(value.games)) {
    problems.push('games must be an array');
    return problems;
  }

  const seen = new Set<string>();
  value.games.forEach((game: unknown, i: number) => {
    const at = `games[${i}]`;
    if (!isObject(game)) {
      problems.push(`${at} must be an object`);
      return;
    }
    for (const key of Object.keys(game)) {
      if (!GAME_KEYS.has(key)) problems.push(`${at}.${key} is not an allowed field (no scores or results)`);
    }
    if (!isGameId(game.id)) {
      problems.push(`${at}.id is missing or invalid`);
    } else if (seen.has(game.id)) {
      problems.push(`${at}.id is a duplicate: ${game.id}`);
    } else {
      seen.add(game.id);
    }
    if (game.league !== 'NBA') problems.push(`${at}.league must be "NBA"`);
    for (const key of ['homeTeamId', 'awayTeamId'] as const) {
      if (!isTeamIdFormat(game[key])) problems.push(`${at}.${key} is invalid`);
    }
    if (game.homeTeamId === game.awayTeamId) problems.push(`${at} has the same home and away team`);
    if (typeof game.status !== 'string' || !STATUSES.has(game.status)) {
      problems.push(`${at}.status must be scheduled, postponed or canceled`);
    }
    if (game.startTimeUtc === null) {
      if (game.status === 'scheduled') problems.push(`${at}.startTimeUtc is required for scheduled games`);
    } else if (!isUtcTime(game.startTimeUtc)) {
      problems.push(`${at}.startTimeUtc must be a valid UTC time like 2026-11-24T00:30:00Z`);
    }
  });
  return problems;
}

export class ScheduleValidationError extends Error {
  constructor(readonly problems: string[]) {
    super(`Schedule failed validation:\n - ${problems.slice(0, 20).join('\n - ')}`);
    this.name = 'ScheduleValidationError';
  }
}

export function isValidSchedule(value: unknown): value is Schedule {
  return findScheduleProblems(value).length === 0;
}

/** Returns the schedule typed, or throws ScheduleValidationError listing the problems. */
export function validateSchedule(value: unknown): Schedule {
  const problems = findScheduleProblems(value);
  if (problems.length > 0) throw new ScheduleValidationError(problems);
  return value as Schedule;
}

/** A valid schedule with no games. */
export function emptySchedule(generatedAt: Date = new Date()): Schedule {
  return { schemaVersion: 1, league: 'NBA', generatedAt: toUtcTime(generatedAt), games: [] };
}
