import type { ScheduleGame } from '@stopspoiling/shared';

export interface PrevNext {
  previous: ScheduleGame | null;
  next: ScheduleGame | null;
}

/**
 * Finds a team's previous and next game.
 * - previous: the latest game that started before `now`
 * - next: the earliest game that starts at or after `now`
 * Canceled games and games with no start time are skipped.
 * Times are compared as UTC numbers, so time zones do not matter here.
 */
export function getPrevNextGame(
  games: readonly ScheduleGame[],
  teamId: string,
  now: Date,
): PrevNext {
  const nowMs = now.getTime();
  let previous: ScheduleGame | null = null;
  let previousMs = -Infinity;
  let next: ScheduleGame | null = null;
  let nextMs = Infinity;

  for (const game of games) {
    if (game.homeTeamId !== teamId && game.awayTeamId !== teamId) continue;
    if (game.status === 'canceled' || game.startTimeUtc === null) continue;

    const startMs = Date.parse(game.startTimeUtc);
    if (Number.isNaN(startMs)) continue;

    if (startMs < nowMs && startMs > previousMs) {
      previous = game;
      previousMs = startMs;
    } else if (startMs >= nowMs && startMs < nextMs) {
      next = game;
      nextMs = startMs;
    }
  }

  return { previous, next };
}

/** The other team in a game. */
export function opponentId(game: ScheduleGame, teamId: string): string {
  return game.homeTeamId === teamId ? game.awayTeamId : game.homeTeamId;
}

/** "vs" for home games, "at" for away games. */
export function homeOrAway(game: ScheduleGame, teamId: string): 'vs' | 'at' {
  return game.homeTeamId === teamId ? 'vs' : 'at';
}
