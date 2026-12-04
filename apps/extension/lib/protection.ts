import { isInsideProtectionWindow } from '@stopspoiling/engine';
import type { ScheduleGame } from './schedule-types';

/** What the popup shows next to a game. Never a score. */
export type GameLabel = 'Upcoming' | 'Recent' | 'Watched' | 'Past';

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

  return isInsideProtectionWindow(startMs, now.getTime(), windowHours) ? 'Recent' : 'Past';
}
