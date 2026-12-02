import type { ScheduleGame } from './schedule-types';

// TEMPORARY: same rule as isGameProtected() in PR #39 (#32).
// Once #39 is merged, replace this copy with:
//   import { isGameProtected } from '@stopspoiling/engine';
const MS_PER_HOUR = 60 * 60 * 1000;

export function isGameProtected(
  startMs: number,
  nowMs: number,
  options: {
    watched: boolean;
    hasSelectedTeam: boolean;
    pausedGlobally?: boolean;
    pausedForSite?: boolean;
    windowHours?: number;
  },
): boolean {
  const endMs = startMs + (options.windowHours ?? 48) * MS_PER_HOUR;
  return (
    options.hasSelectedTeam &&
    !options.watched &&
    !options.pausedGlobally &&
    !options.pausedForSite &&
    nowMs >= startMs &&
    nowMs < endMs
  );
}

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
