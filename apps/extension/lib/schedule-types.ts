// TEMPORARY: copied from services/schedule-updater/src/schedule-types.ts.
// Replace with imports from @stopspoiling/shared once #26 is merged.

export type GameStatus = 'scheduled' | 'postponed' | 'canceled';

export interface ScheduleGame {
  id: string; // "tsdb:<idEvent>", stable even if the start time changes
  league: 'NBA';
  homeTeamId: string; // e.g. "nba-phi"
  awayTeamId: string;
  startTimeUtc: string | null; // ISO UTC like 2026-11-24T00:30:00Z
  status: GameStatus;
}

export interface Schedule {
  schemaVersion: 1;
  league: 'NBA';
  generatedAt: string;
  games: ScheduleGame[];
}

/** Light check that stored data looks like a schedule. #26 adds the full validator. */
export function isSchedule(value: unknown): value is Schedule {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Partial<Schedule>;
  return v.schemaVersion === 1 && Array.isArray(v.games);
}
