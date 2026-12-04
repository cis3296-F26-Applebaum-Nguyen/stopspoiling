import {
  cleanGameIds,
  cleanSettingsPatch,
  isUtcTime,
  isValidSchedule,
  STORAGE_KEYS,
  toUtcTime,
  validateSchedule,
  withSettingsDefaults,
  type Schedule,
  type Settings,
} from '@stopspoiling/shared';
import { storage } from 'wxt/utils/storage';

// Chrome storage for settings, watched games and the cached schedule (#26).
// Key names and checks come from @stopspoiling/shared, so the popup (#30, #31),
// background worker (#27) and ESPN script (#33) all read the same values.
//   sync:  settings (small, follow the user's Chrome account)
//   local: cached schedule, refresh status, watched game IDs
// Reads never throw: missing or bad values come back as defaults.

// ---- settings (sync) ----

export const favoriteTeamIdsItem = storage.defineItem<string[]>(STORAGE_KEYS.favoriteTeamIds, { fallback: [] });
export const spoilerWindowHoursItem = storage.defineItem<number>(STORAGE_KEYS.spoilerWindowHours, { fallback: 48 });
export const pausedGloballyItem = storage.defineItem<boolean>(STORAGE_KEYS.pausedGlobally, { fallback: false });
export const pausedSitesItem = storage.defineItem<string[]>(STORAGE_KEYS.pausedSites, { fallback: [] });

const settingsItems = {
  favoriteTeamIds: favoriteTeamIdsItem,
  spoilerWindowHours: spoilerWindowHoursItem,
  pausedGlobally: pausedGloballyItem,
  pausedSites: pausedSitesItem,
} as const;

/** All settings, with defaults for anything missing or invalid. */
export async function getSettings(): Promise<Settings> {
  const [favoriteTeamIds, spoilerWindowHours, pausedGlobally, pausedSites] = await Promise.all([
    favoriteTeamIdsItem.getValue(),
    spoilerWindowHoursItem.getValue(),
    pausedGloballyItem.getValue(),
    pausedSitesItem.getValue(),
  ]);
  return withSettingsDefaults({ favoriteTeamIds, spoilerWindowHours, pausedGlobally, pausedSites });
}

/**
 * Saves only the fields given. Other settings, watched games and the schedule are untouched.
 * Throws (and saves nothing) if a field is invalid.
 */
export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  const clean = cleanSettingsPatch(patch);
  const values = (Object.keys(clean) as (keyof Settings)[]).map((key) => ({
    item: settingsItems[key],
    value: clean[key],
  }));
  if (values.length > 0) await storage.setItems(values);
}

/** Calls back with the latest settings whenever any of them changes. Returns a function that stops watching. */
export function watchSettings(callback: (settings: Settings) => void): () => void {
  const unwatchers = Object.values(settingsItems).map((item) =>
    item.watch(() => {
      void getSettings().then(callback);
    }),
  );
  return () => unwatchers.forEach((unwatch) => unwatch());
}

export async function addFavoriteTeam(teamId: string): Promise<void> {
  const { favoriteTeamIds } = await getSettings();
  if (!favoriteTeamIds.includes(teamId)) await updateSettings({ favoriteTeamIds: [...favoriteTeamIds, teamId] });
}

export async function removeFavoriteTeam(teamId: string): Promise<void> {
  const { favoriteTeamIds } = await getSettings();
  await updateSettings({ favoriteTeamIds: favoriteTeamIds.filter((id) => id !== teamId) });
}

// ---- watched games (local) ----

export const watchedGameIdsItem = storage.defineItem<string[]>(STORAGE_KEYS.watchedGameIds, { fallback: [] });

export async function getWatchedGameIds(): Promise<string[]> {
  return cleanGameIds(await watchedGameIdsItem.getValue());
}

/** Marks a game watched (true) or unwatched (false). Other watched games are kept. */
export async function setGameWatched(gameId: string, watched: boolean): Promise<void> {
  const current = await getWatchedGameIds();
  const next = watched ? [...current, gameId] : current.filter((id) => id !== gameId);
  await watchedGameIdsItem.setValue(cleanGameIds(next));
}

// ---- cached schedule and refresh status (local) ----

/** Stored as unknown because it is checked on every read. Written only by saveSchedule(). */
export const scheduleItem = storage.defineItem<unknown>(STORAGE_KEYS.schedule, { fallback: null });
export const lastSuccessfulRefreshAtItem = storage.defineItem<string | null>(STORAGE_KEYS.lastSuccessfulRefreshAt, {
  fallback: null,
});
export const lastRefreshErrorItem = storage.defineItem<string | null>(STORAGE_KEYS.lastRefreshError, {
  fallback: null,
});

/** Returns the cached schedule, or null if none is saved or it fails validation. */
export async function getCachedSchedule(): Promise<Schedule | null> {
  const value = await scheduleItem.getValue();
  return isValidSchedule(value) ? value : null;
}

/** UTC time of the last successful download, or null if there never was one. */
export async function getLastSuccessfulRefreshAt(): Promise<string | null> {
  const value = await lastSuccessfulRefreshAtItem.getValue();
  return isUtcTime(value) ? value : null;
}

/**
 * Saves a downloaded schedule together with the time it was saved, and clears the last error.
 * Validates first: invalid data throws and the previous good schedule stays.
 */
export async function saveSchedule(value: unknown, refreshedAt: Date = new Date()): Promise<Schedule> {
  const schedule = validateSchedule(value);
  await storage.setItems([
    { item: scheduleItem, value: schedule },
    { item: lastSuccessfulRefreshAtItem, value: toUtcTime(refreshedAt) },
    { item: lastRefreshErrorItem, value: null },
  ]);
  return schedule;
}

/** Records a failed download. The cached schedule is not touched. */
export async function saveRefreshError(message: string): Promise<void> {
  await lastRefreshErrorItem.setValue(message);
}
