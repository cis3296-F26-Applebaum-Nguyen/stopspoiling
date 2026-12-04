import { storage } from 'wxt/utils/storage';
import { isSchedule, type Schedule } from './schedule-types';

// TEMPORARY storage helpers. #26 (Daniel) adds the shared versions.
// Keep the key names in sync with #26, #27 (schedule) and #33 (ESPN script).
//   sync:  favorite teams (small settings that follow the user's Chrome account)
//   local: cached schedule and watched game IDs

export const favoriteTeamIdsItem = storage.defineItem<string[]>('sync:favoriteTeamIds', {
  fallback: [],
});

// Read only in #30. #31 adds the Watched / Unwatched buttons that write it.
export const watchedGameIdsItem = storage.defineItem<string[]>('local:watchedGameIds', {
  fallback: [],
});

// Written by the background worker in #27. The popup only reads it.
export const scheduleItem = storage.defineItem<unknown>('local:schedule', {
  fallback: null,
});

let favoriteUpdate = Promise.resolve();

async function updateFavorites(update: (current: string[]) => string[]): Promise<void> {
  const write = async () => {
    const current = await favoriteTeamIdsItem.getValue();
    await favoriteTeamIdsItem.setValue(update(current));
  };
  if (navigator.locks) return await navigator.locks.request('stopspoiling:favorites', write);
  const next = favoriteUpdate.then(write);
  favoriteUpdate = next.catch(() => {});
  return next;
}

export function addFavoriteTeam(teamId: string): Promise<void> {
  return updateFavorites((current) => current.includes(teamId) ? current : [...current, teamId]);
}

export function removeFavoriteTeam(teamId: string): Promise<void> {
  return updateFavorites((current) => current.filter((id) => id !== teamId));
}

/** Returns the cached schedule, or null if none is saved or it looks wrong. */
export async function getCachedSchedule(): Promise<Schedule | null> {
  const value = await scheduleItem.getValue();
  return isSchedule(value) ? value : null;
}
