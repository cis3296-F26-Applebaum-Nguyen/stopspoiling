import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import {
  addFavoriteTeam,
  getSettings,
  getWatchedGameIds,
  removeFavoriteTeam,
  setGameWatched,
  updateSettings,
} from '@/lib/extension-storage';

// #51: overlapping read-change-write updates must not drop each other's changes.
// Runs once with a stand-in navigator.locks and once without it (promise-queue fallback).

/** Minimal Web Locks stand-in: one queue per lock name, like the real exclusive mode. */
function makeFakeLocks() {
  const tails = new Map<string, Promise<unknown>>();
  const names: string[] = [];
  return {
    names,
    request<T>(name: string, callback: () => Promise<T>): Promise<T> {
      names.push(name);
      const run = (tails.get(name) ?? Promise.resolve()).then(callback);
      tails.set(name, run.catch(() => {}));
      return run;
    },
  };
}

const sorted = (ids: string[]) => [...ids].sort();

describe.each([
  ['with navigator.locks', true],
  ['without navigator.locks', false],
])('overlapping storage updates %s', (_label, withLocks) => {
  let fakeLocks: ReturnType<typeof makeFakeLocks>;

  beforeEach(() => {
    fakeBrowser.reset();
    fakeLocks = makeFakeLocks();
    Object.defineProperty(navigator, 'locks', { value: withLocks ? fakeLocks : undefined, configurable: true });
  });

  afterEach(() => {
    Object.defineProperty(navigator, 'locks', { value: undefined, configurable: true });
  });

  it('keeps every favorite added or removed at the same time', async () => {
    await updateSettings({ favoriteTeamIds: ['nba-mia', 'nba-den'] });
    await Promise.all([
      addFavoriteTeam('nba-phi'),
      addFavoriteTeam('nba-bos'),
      removeFavoriteTeam('nba-mia'),
      addFavoriteTeam('nba-lal'),
      addFavoriteTeam('nba-phi'),
    ]);
    expect(sorted((await getSettings()).favoriteTeamIds)).toEqual(['nba-bos', 'nba-den', 'nba-lal', 'nba-phi']);
  });

  it('keeps every watched / unwatched change made at the same time', async () => {
    await setGameWatched('tsdb:9', true);
    await Promise.all([
      setGameWatched('tsdb:1', true),
      setGameWatched('tsdb:2', true),
      setGameWatched('tsdb:9', false),
      setGameWatched('tsdb:3', true),
    ]);
    expect(sorted(await getWatchedGameIds())).toEqual(['tsdb:1', 'tsdb:2', 'tsdb:3']);
  });

  it('leaves other settings and watched games alone', async () => {
    await updateSettings({ spoilerWindowHours: 24, pausedSites: ['www.espn.com'] });
    await Promise.all([
      addFavoriteTeam('nba-phi'),
      setGameWatched('tsdb:1', true),
      addFavoriteTeam('nba-bos'),
      setGameWatched('tsdb:2', true),
    ]);
    expect(await getSettings()).toEqual({
      favoriteTeamIds: expect.arrayContaining(['nba-phi', 'nba-bos']),
      spoilerWindowHours: 24,
      pausedGlobally: false,
      pausedSites: ['www.espn.com'],
    });
    expect(sorted(await getWatchedGameIds())).toEqual(['tsdb:1', 'tsdb:2']);
  });

  it('keeps going after one update fails', async () => {
    const results = await Promise.allSettled([
      addFavoriteTeam('nba-phi'),
      addFavoriteTeam('nba-xyz'),
      addFavoriteTeam('nba-bos'),
    ]);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected', 'fulfilled']);
    expect(sorted((await getSettings()).favoriteTeamIds)).toEqual(['nba-bos', 'nba-phi']);
  });

  it.runIf(withLocks)('uses one lock per stored list', async () => {
    await addFavoriteTeam('nba-phi');
    await removeFavoriteTeam('nba-phi');
    await setGameWatched('tsdb:1', true);
    expect(fakeLocks.names).toEqual([
      'stopspoiling:favoriteTeamIds',
      'stopspoiling:favoriteTeamIds',
      'stopspoiling:watchedGameIds',
    ]);
  });
});
