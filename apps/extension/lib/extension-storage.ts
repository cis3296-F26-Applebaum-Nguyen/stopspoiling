import {
  cleanGameIds,
  DEFAULT_BOARD,
  isTeamId,
  type SavedMatch,
  type BoardPreferences,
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

// ---- one-at-a-time updates (#51) ----
// The list helpers below read a list, change it and write it back. Two overlapping
// calls (two fast clicks, or the popup and the worker together) could each read the
// old list, and the second write would drop the first change. withLock() runs them
// in turn, one lock per stored list. Idea and first version by Daniel in #47.
//
// navigator.locks covers every extension page and the background worker (same origin).
// Without it (some test setups) a promise queue covers calls from this one page.
// Content scripts run in the web page's origin, so their locks don't reach the popup's.

const fallbackQueues = new Map<string, Promise<unknown>>();

async function withLock<T>(name: string, update: () => Promise<T>): Promise<T> {
  const lockName = `stopspoiling:${name}`;
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  if (locks) return await locks.request(lockName, update);
  const run = (fallbackQueues.get(lockName) ?? Promise.resolve()).then(update);
  fallbackQueues.set(lockName, run.catch(() => {}));
  return await run;
}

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

/** Adds a favorite team. Safe to call several times at once: no change is lost. */
export async function addFavoriteTeam(teamId: string): Promise<void> {
  await withLock('favoriteTeamIds', async () => {
    const { favoriteTeamIds } = await getSettings();
    if (!favoriteTeamIds.includes(teamId)) await updateSettings({ favoriteTeamIds: [...favoriteTeamIds, teamId] });
  });
}

/** Removes a favorite team. Safe to call several times at once: no change is lost. */
export async function removeFavoriteTeam(teamId: string): Promise<void> {
  await withLock('favoriteTeamIds', async () => {
    const { favoriteTeamIds } = await getSettings();
    await updateSettings({ favoriteTeamIds: favoriteTeamIds.filter((id) => id !== teamId) });
  });
}

// ---- watched games (local) ----

export const watchedGameIdsItem = storage.defineItem<string[]>(STORAGE_KEYS.watchedGameIds, { fallback: [] });

export async function getWatchedGameIds(): Promise<string[]> {
  return cleanGameIds(await watchedGameIdsItem.getValue());
}

/**
 * Marks a game watched (true) or unwatched (false). Other watched games are kept.
 * Safe to call several times at once: no change is lost.
 */
export async function setGameWatched(gameId: string, watched: boolean): Promise<void> {
  await withLock('watchedGameIds', async () => {
    const board = await readBoard('espn');
    if (watched && board.saved.some((g) => g.id === gameId)) {
      await storage.setItems([
        { item: scoreboardItem, value: { hideAll: board.hideAll, saved: board.saved.filter((g) => g.id !== gameId) } },
        { item: watchedGameIdsItem, value: cleanGameIds([...board.watched, gameId]) },
      ]);
      return;
    }
    const current = board.watched;
    const next = watched ? [...current, gameId] : current.filter((id) => id !== gameId);
    await watchedGameIdsItem.setValue(cleanGameIds(next));
  });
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

// Scoreboard writes from content scripts go through the worker so they share
// the popup's Web Lock. A practice reset can only touch the practice key.
export type BoardSource = 'espn' | 'demo';
export type BoardState = BoardPreferences & { watched: string[] };
export const scoreboardItem = storage.defineItem<BoardPreferences>(STORAGE_KEYS.scoreboard, { fallback: DEFAULT_BOARD });
export const practiceItem = storage.defineItem<BoardState>(STORAGE_KEYS.practice, {
  fallback: { ...DEFAULT_BOARD, watched: [] },
});

function validMatch(game: SavedMatch, source: BoardSource): boolean {
  return !!game && typeof game.id === 'string' &&
    (source === 'demo' ? /^demo:\d+$/.test(game.id) : /^(espn|tsdb):\d+$/.test(game.id)) &&
    isTeamId(game.home) && isTeamId(game.away) && game.home !== game.away && /^\d{8}$/.test(game.date);
}

export async function readBoard(source: BoardSource): Promise<BoardState> {
  const board = source === 'demo' ? await practiceItem.getValue() : {
    ...await scoreboardItem.getValue(), watched: await getWatchedGameIds(),
  };
  return {
    hideAll: board?.hideAll !== false,
    saved: Array.isArray(board?.saved) ? board.saved.filter((g) => validMatch(g, source)) : [],
    watched: cleanGameIds(board?.watched),
  };
}

export function watchBoard(source: BoardSource, update: (board: BoardState) => void, fail: () => void) {
  let revision = 0;
  function refresh() {
    const current = ++revision;
    void readBoard(source).then((state) => {
      if (current === revision) update(state);
    }, () => { if (current === revision) fail(); });
  }
  const stops = source === 'demo' ? [practiceItem.watch(refresh)]
    : [scoreboardItem.watch(refresh), watchedGameIdsItem.watch(refresh)];
  refresh();
  return () => { revision++; stops.forEach((stop) => stop()); };
}

export type BoardAction =
  | { action: 'mode'; hideAll: boolean }
  | { action: 'reset' }
  | { action: 'save' | 'remove' | 'watch' | 'unwatch'; game: SavedMatch };

export async function updateBoard(source: BoardSource, change: BoardAction): Promise<void> {
  if (!change || typeof change !== 'object') throw new Error('Invalid scoreboard change');
  switch (change.action) {
    case 'mode':
      if (typeof change.hideAll !== 'boolean') throw new Error('Invalid scoreboard mode');
      break;
    case 'reset':
      if (source !== 'demo') throw new Error('Only practice can be reset');
      break;
    case 'save':
    case 'remove':
    case 'watch':
    case 'unwatch':
      if (!validMatch(change.game, source)) throw new Error('Invalid matchup');
      break;
    default:
      throw new Error('Unknown scoreboard change');
  }
  if (source === 'espn' && (change.action === 'watch' || change.action === 'unwatch')) {
    return setGameWatched(change.game.id, change.action === 'watch');
  }
  await withLock(source === 'demo' ? 'practice' : 'watchedGameIds', async () => {
    const board = await readBoard(source);
    if (change.action === 'reset') return practiceItem.removeValue();
    if (change.action === 'mode') {
      board.hideAll = change.hideAll;
    } else if ('game' in change) {
      const { id, away, home, date } = change.game;
      board.saved = board.saved.filter((g) => g.id !== id);
      if (change.action === 'save') board.saved.unshift({ id, away, home, date });
      if (change.action !== 'remove') {
        board.watched = board.watched.filter((key) => key !== id);
        if (change.action === 'watch') board.watched.push(id);
      }
    }
    if (source === 'demo') return practiceItem.setValue(board);
    const item = { item: scoreboardItem, value: { hideAll: board.hideAll, saved: board.saved } };
    if (change.action === 'save') {
      await storage.setItems([item, { item: watchedGameIdsItem, value: board.watched }]);
    } else {
      await scoreboardItem.setValue(item.value);
    }
  });
}
