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

/** Guard popup rendering against an incomplete or outdated cache. */
export function isSchedule(value: unknown): value is Schedule {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Partial<Schedule>;
  return v.schemaVersion === 1 && v.league === 'NBA' && typeof v.generatedAt === 'string'
    && Number.isFinite(Date.parse(v.generatedAt)) && Array.isArray(v.games) && v.games.every(isGame);
}

function isGame(value: unknown): value is ScheduleGame {
  if (typeof value !== 'object' || value === null) return false;
  const game = value as Partial<ScheduleGame>;
  return typeof game.id === 'string' && game.id.length > 0 && game.league === 'NBA'
    && typeof game.homeTeamId === 'string' && typeof game.awayTeamId === 'string'
    && (game.status === 'scheduled' || game.status === 'postponed' || game.status === 'canceled')
    && (game.startTimeUtc === null
      ? game.status !== 'scheduled'
      : typeof game.startTimeUtc === 'string' && Number.isFinite(Date.parse(game.startTimeUtc)));
}
