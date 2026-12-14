// User settings and what the extension saves, with defaults and checks.
// Field names match the engine's isGameProtected() options (#39).
// Pure functions only: the Chrome storage code lives in apps/extension.

import type { Schedule } from './schedule.js';
import { isTeamId } from './teams.js';

/** Settings saved in chrome.storage.sync (small, follow the user's Chrome account). */
export interface Settings {
  /** Watch-list team IDs, e.g. ["nba-phi"]. */
  favoriteTeamIds: string[];
  /** Hours after a game starts that its score stays hidden. */
  spoilerWindowHours: number;
  /** "Pause everywhere". */
  pausedGlobally: boolean;
  /** Hostnames paused with "Pause on this site", e.g. ["www.espn.com"]. */
  pausedSites: string[];
}

/** Only explicit saves are persisted. No scores, URLs or page text. */
export interface SavedMatch {
  id: string;
  away: string;
  home: string;
  date: string;
}

export interface BoardPreferences {
  hideAll: boolean;
  saved: SavedMatch[];
}

export const DEFAULT_BOARD: BoardPreferences = { hideAll: true, saved: [] };

/** What's saved in chrome.storage.local. Each field is its own key. */
export interface LocalState {
  /** Last good schedule. null until the first successful download. */
  schedule: Schedule | null;
  /** UTC time of the last successful download, saved together with `schedule`. */
  lastSuccessfulRefreshAt: string | null;
  /** Message from the last failed download. Cleared on success. */
  lastRefreshError: string | null;
  /** Games the user marked watched. Unwatching removes the ID. */
  watchedGameIds: string[];
  scoreboard: BoardPreferences;
  practice: BoardPreferences & { watched: string[] };
}

export const DEFAULT_SPOILER_WINDOW_HOURS = 48;
export const MIN_SPOILER_WINDOW_HOURS = 1;
/** 7 days: the updater keeps 7 days of past games (SCHEDULE_RECENT_DAYS). */
export const MAX_SPOILER_WINDOW_HOURS = 168;

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  favoriteTeamIds: [],
  spoilerWindowHours: DEFAULT_SPOILER_WINDOW_HOURS,
  pausedGlobally: false,
  pausedSites: [],
});

export const DEFAULT_LOCAL_STATE: Readonly<LocalState> = Object.freeze({
  schedule: null,
  lastSuccessfulRefreshAt: null,
  lastRefreshError: null,
  watchedGameIds: [],
  scoreboard: DEFAULT_BOARD,
  practice: { ...DEFAULT_BOARD, watched: [] },
});

/**
 * Storage key for every saved value, in WXT's "area:key" form.
 * Every package uses these names, so nobody invents a second key for the same thing.
 */
export const STORAGE_KEYS = {
  favoriteTeamIds: 'sync:favoriteTeamIds',
  spoilerWindowHours: 'sync:spoilerWindowHours',
  pausedGlobally: 'sync:pausedGlobally',
  pausedSites: 'sync:pausedSites',
  schedule: 'local:schedule',
  lastSuccessfulRefreshAt: 'local:lastSuccessfulRefreshAt',
  lastRefreshError: 'local:lastRefreshError',
  watchedGameIds: 'local:watchedGameIds',
  scoreboard: 'local:scoreboard',
  practice: 'local:practice',
} as const satisfies Record<keyof Settings | keyof LocalState, `${'sync' | 'local'}:${string}`>;

const uniqueStrings = (values: string[]): string[] => [...new Set(values)];

/** Keeps known team IDs only, without duplicates. */
export function cleanTeamIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return uniqueStrings(value.filter(isTeamId));
}

/** Whole hours from 1 to 168. Anything else falls back to 48. */
export function cleanSpoilerWindowHours(value: unknown): number {
  return typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= MIN_SPOILER_WINDOW_HOURS &&
    value <= MAX_SPOILER_WINDOW_HOURS
    ? value
    : DEFAULT_SPOILER_WINDOW_HOURS;
}

/** Lower-case hostname, e.g. "www.espn.com". Returns null for anything that isn't one. */
export function cleanHostname(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const host = value.trim().toLowerCase();
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) ? host : null;
}

export function cleanHostnames(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return uniqueStrings(value.map(cleanHostname).filter((host): host is string => host !== null));
}

/** Game IDs as saved, without duplicates or non-strings. */
export function cleanGameIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return uniqueStrings(value.filter((id): id is string => typeof id === 'string' && id.length > 0));
}

/**
 * Turns whatever was read from storage into valid settings.
 * Missing or bad values get the default; good values are kept as they are.
 * Use on every read, so a fresh install or old data never breaks the extension.
 */
export function withSettingsDefaults(saved: Partial<Record<keyof Settings, unknown>> = {}): Settings {
  return {
    favoriteTeamIds: cleanTeamIds(saved.favoriteTeamIds ?? DEFAULT_SETTINGS.favoriteTeamIds),
    spoilerWindowHours: cleanSpoilerWindowHours(saved.spoilerWindowHours ?? DEFAULT_SETTINGS.spoilerWindowHours),
    pausedGlobally: typeof saved.pausedGlobally === 'boolean' ? saved.pausedGlobally : DEFAULT_SETTINGS.pausedGlobally,
    pausedSites: cleanHostnames(saved.pausedSites ?? DEFAULT_SETTINGS.pausedSites),
  };
}

/**
 * Checks a partial settings update. Returns only the fields to write, cleaned,
 * or throws if a field is invalid. Fields not in the patch are left alone.
 */
export function cleanSettingsPatch(patch: Partial<Settings>): Partial<Settings> {
  const out: Partial<Settings> = {};
  if (patch.favoriteTeamIds !== undefined) {
    const bad = patch.favoriteTeamIds.filter((id) => !isTeamId(id));
    if (bad.length > 0) throw new Error(`Unknown team IDs: ${bad.join(', ')}`);
    out.favoriteTeamIds = uniqueStrings(patch.favoriteTeamIds);
  }
  if (patch.spoilerWindowHours !== undefined) {
    if (cleanSpoilerWindowHours(patch.spoilerWindowHours) !== patch.spoilerWindowHours) {
      throw new Error(
        `spoilerWindowHours must be a whole number from ${MIN_SPOILER_WINDOW_HOURS} to ${MAX_SPOILER_WINDOW_HOURS}`,
      );
    }
    out.spoilerWindowHours = patch.spoilerWindowHours;
  }
  if (patch.pausedGlobally !== undefined) {
    if (typeof patch.pausedGlobally !== 'boolean') throw new Error('pausedGlobally must be true or false');
    out.pausedGlobally = patch.pausedGlobally;
  }
  if (patch.pausedSites !== undefined) {
    const bad = patch.pausedSites.filter((host) => cleanHostname(host) === null);
    if (bad.length > 0) throw new Error(`Not hostnames: ${bad.join(', ')}`);
    out.pausedSites = cleanHostnames(patch.pausedSites);
  }
  return out;
}

/**
 * True if "Pause on this site" covers this hostname.
 * Pausing "espn.com" also pauses "www.espn.com"; pausing "www.espn.com" does not pause "espn.com".
 */
export function isSitePaused(settings: Pick<Settings, 'pausedSites'>, hostname: string): boolean {
  const host = cleanHostname(hostname);
  if (host === null) return false;
  return settings.pausedSites.some((site) => host === site || host.endsWith(`.${site}`));
}

/** True if protection is off for this page, either everywhere or for its site. */
export function isPaused(settings: Pick<Settings, 'pausedGlobally' | 'pausedSites'>, hostname?: string): boolean {
  return settings.pausedGlobally || (hostname !== undefined && isSitePaused(settings, hostname));
}
