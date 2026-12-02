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

export async function addFavoriteTeam(teamId: string): Promise<void> {
  const current = await favoriteTeamIdsItem.getValue();
  if (!current.includes(teamId)) {
    await favoriteTeamIdsItem.setValue([...current, teamId]);
  }
}

export async function removeFavoriteTeam(teamId: string): Promise<void> {
  const current = await favoriteTeamIdsItem.getValue();
  await favoriteTeamIdsItem.setValue(current.filter((id) => id !== teamId));
}

/** Returns the cached schedule, or null if none is saved or it looks wrong. */
export async function getCachedSchedule(): Promise<Schedule | null> {
  const value = await scheduleItem.getValue();
  return isSchedule(value) ? value : null;
}
