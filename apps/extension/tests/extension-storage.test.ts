import { isGameProtected } from '@stopspoiling/engine';
import {
  makeSampleSchedule,
  SAMPLE_FAVORITE_TEAM_IDS,
  SAMPLE_GAME_IDS,
  SAMPLE_WATCHED_GAME_IDS,
  ScheduleValidationError,
} from '@stopspoiling/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import {
  addFavoriteTeam,
  getCachedSchedule,
  getLastSuccessfulRefreshAt,
  getSettings,
  getWatchedGameIds,
  lastRefreshErrorItem,
  removeFavoriteTeam,
  saveRefreshError,
  saveSchedule,
  setGameWatched,
  updateSettings,
  watchSettings,
} from '@/lib/extension-storage';

const now = new Date('2026-12-04T12:00:00Z');

beforeEach(() => {
  fakeBrowser.reset();
});

describe('settings storage', () => {
  it('gives a fresh install the defaults', async () => {
    expect(await getSettings()).toEqual({
      favoriteTeamIds: [],
      spoilerWindowHours: 48,
      pausedGlobally: false,
      pausedSites: [],
    });
    expect(await getWatchedGameIds()).toEqual([]);
    expect(await getCachedSchedule()).toBeNull();
    expect(await getLastSuccessfulRefreshAt()).toBeNull();
  });

  it('keeps settings in chrome.storage.sync under one key each', async () => {
    await updateSettings({ favoriteTeamIds: ['nba-phi'], spoilerWindowHours: 24 });
    expect(await fakeBrowser.storage.sync.get(null)).toEqual({
      favoriteTeamIds: ['nba-phi'],
      spoilerWindowHours: 24,
    });
    expect(await fakeBrowser.storage.local.get(null)).toEqual({});
  });

  it('keeps other settings when one is updated', async () => {
    await updateSettings({ favoriteTeamIds: ['nba-phi'], spoilerWindowHours: 24, pausedSites: ['www.espn.com'] });
    await updateSettings({ pausedGlobally: true });
    expect(await getSettings()).toEqual({
      favoriteTeamIds: ['nba-phi'],
      spoilerWindowHours: 24,
      pausedGlobally: true,
      pausedSites: ['www.espn.com'],
    });
  });

  it('saves nothing when an update is invalid', async () => {
    await updateSettings({ spoilerWindowHours: 24 });
    await expect(updateSettings({ pausedGlobally: true, spoilerWindowHours: 0 })).rejects.toThrow('spoilerWindowHours');
    expect(await getSettings()).toMatchObject({ spoilerWindowHours: 24, pausedGlobally: false });
  });

  it('reads bad saved values as defaults', async () => {
    await fakeBrowser.storage.sync.set({ spoilerWindowHours: 'two days', favoriteTeamIds: ['nba-phi', 'nope'] });
    expect(await getSettings()).toMatchObject({ spoilerWindowHours: 48, favoriteTeamIds: ['nba-phi'] });
  });

  it('adds and removes favorite teams without duplicates', async () => {
    await addFavoriteTeam('nba-phi');
    await addFavoriteTeam('nba-phi');
    await addFavoriteTeam('nba-bos');
    await removeFavoriteTeam('nba-phi');
    expect((await getSettings()).favoriteTeamIds).toEqual(['nba-bos']);
  });

  it('tells watchers about changes', async () => {
    const seen = vi.fn();
    const stop = watchSettings(seen);
    await updateSettings({ pausedGlobally: true });
    await vi.waitFor(() => expect(seen).toHaveBeenCalledWith(expect.objectContaining({ pausedGlobally: true })));
    stop();
  });
});

describe('watched games storage', () => {
  it('marks and unmarks games without touching settings', async () => {
    await updateSettings({ favoriteTeamIds: ['nba-phi'] });
    await setGameWatched('tsdb:1', true);
    await setGameWatched('tsdb:2', true);
    await setGameWatched('tsdb:1', true);
    await setGameWatched('tsdb:2', false);
    expect(await getWatchedGameIds()).toEqual(['tsdb:1']);
    expect(await fakeBrowser.storage.local.get('watchedGameIds')).toEqual({ watchedGameIds: ['tsdb:1'] });
    expect((await getSettings()).favoriteTeamIds).toEqual(['nba-phi']);
  });
});

describe('schedule storage', () => {
  it('saves a valid schedule with its refresh time and clears the last error', async () => {
    await saveRefreshError('offline');
    const schedule = makeSampleSchedule(now);
    await saveSchedule(schedule, now);
    expect(await getCachedSchedule()).toEqual(schedule);
    expect(await getLastSuccessfulRefreshAt()).toBe('2026-12-04T12:00:00Z');
    expect(await lastRefreshErrorItem.getValue()).toBeNull();
  });

  it('keeps the last good schedule when new data is invalid', async () => {
    const good = makeSampleSchedule(now);
    await saveSchedule(good, now);
    await expect(saveSchedule({ ...good, games: [{ id: 'bad' }] })).rejects.toThrow(ScheduleValidationError);
    expect(await getCachedSchedule()).toEqual(good);
    expect(await getLastSuccessfulRefreshAt()).toBe('2026-12-04T12:00:00Z');
  });

  it('keeps the schedule when a refresh fails', async () => {
    await saveSchedule(makeSampleSchedule(now), now);
    await saveRefreshError('Network error');
    expect(await getCachedSchedule()).not.toBeNull();
    expect(await lastRefreshErrorItem.getValue()).toBe('Network error');
  });

  it('ignores a cached schedule that no longer passes validation', async () => {
    await fakeBrowser.storage.local.set({ schedule: { schemaVersion: 1, games: [] } });
    expect(await getCachedSchedule()).toBeNull();
  });
});

describe('shared samples with the engine', () => {
  it('protects only the recent, unwatched game of a followed team', () => {
    const protectedIds = makeSampleSchedule(now)
      .games.filter((game) => game.startTimeUtc !== null)
      .filter((game) =>
        isGameProtected(Date.parse(game.startTimeUtc!), now.getTime(), {
          watched: SAMPLE_WATCHED_GAME_IDS.includes(game.id),
          hasSelectedTeam: [game.homeTeamId, game.awayTeamId].some((id) => SAMPLE_FAVORITE_TEAM_IDS.includes(id)),
        }),
      )
      .map((game) => game.id);
    expect(protectedIds).toEqual([SAMPLE_GAME_IDS.recent]);
  });
});
