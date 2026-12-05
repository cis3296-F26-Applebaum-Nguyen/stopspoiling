import { isGameProtected } from '@stopspoiling/engine';
import type { ScheduleGame } from '@stopspoiling/shared';

/** What the popup shows next to a game. Never a score. */
export type GameLabel = 'Upcoming' | 'Blurred' | 'Watched' | 'Not blurred';

export function gameLabel(
  game: ScheduleGame,
  now: Date,
  watchedGameIds: readonly string[],
  windowHours = 48,
): GameLabel {
  if (watchedGameIds.includes(game.id)) return 'Watched';
  if (game.startTimeUtc === null) return 'Upcoming';

  const startMs = Date.parse(game.startTimeUtc);
  if (startMs > now.getTime()) return 'Upcoming';

  // This game is always one of the user's favorite teams' games.
  const isProtected = isGameProtected(startMs, now.getTime(), {
    watched: false,
    hasSelectedTeam: true,
    windowHours,
  });
  return isProtected ? 'Blurred' : 'Not blurred';
}
