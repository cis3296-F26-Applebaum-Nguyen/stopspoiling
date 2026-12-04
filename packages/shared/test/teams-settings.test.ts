import { describe, expect, it } from 'vitest';
import {
  cleanSettingsPatch,
  DEFAULT_SETTINGS,
  getTeam,
  isPaused,
  isSitePaused,
  isTeamId,
  makeSampleSchedule,
  NBA_TEAMS,
  SAMPLE_FAVORITE_TEAM_IDS,
  SAMPLE_GAME_IDS,
  SAMPLE_WATCHED_GAME_IDS,
  STORAGE_KEYS,
  teamIdFromName,
  teamNamesFor,
  withSettingsDefaults,
} from '../src/index.js';

describe('teams', () => {
  it('has 30 teams with unique IDs and abbreviations', () => {
    expect(NBA_TEAMS).toHaveLength(30);
    expect(new Set(NBA_TEAMS.map((t) => t.id)).size).toBe(30);
    expect(new Set(NBA_TEAMS.map((t) => t.abbr)).size).toBe(30);
    for (const team of NBA_TEAMS) expect(team.id).toMatch(/^nba-[a-z]{3}$/);
  });

  it('finds a team by ID', () => {
    expect(getTeam('nba-phi')?.name).toBe('Philadelphia 76ers');
    expect(isTeamId('nba-phi')).toBe(true);
    expect(isTeamId('nba-xyz')).toBe(false);
  });

  it('maps provider names to IDs like the updater needs', () => {
    expect(teamIdFromName('  Philadelphia 76ers ')).toBe('nba-phi');
    expect(teamIdFromName('LA Clippers')).toBe('nba-lac');
    expect(teamIdFromName('Los Angeles Clippers')).toBe('nba-lac');
    expect(teamIdFromName('Los Angeles Lakers')).toBe('nba-lal');
    expect(teamIdFromName('Sixers')).toBeUndefined();
    expect(teamIdFromName(null)).toBeUndefined();
  });

  it('gives the engine full name, nickname and aliases', () => {
    expect(teamNamesFor('nba-phi')).toEqual(['Philadelphia 76ers', '76ers', 'Sixers']);
    expect(teamNamesFor('nba-xyz')).toEqual([]);
  });
});

describe('settings', () => {
  it('gives a fresh install the defaults', () => {
    expect(withSettingsDefaults()).toEqual({
      favoriteTeamIds: [],
      spoilerWindowHours: 48,
      pausedGlobally: false,
      pausedSites: [],
    });
  });

  it('keeps good saved values and replaces bad ones', () => {
    expect(
      withSettingsDefaults({
        favoriteTeamIds: ['nba-phi', 'nba-phi', 'nba-xyz', 7],
        spoilerWindowHours: 500,
        pausedGlobally: 'yes',
        pausedSites: ['WWW.ESPN.COM', 'not a host'],
      }),
    ).toEqual({
      favoriteTeamIds: ['nba-phi'],
      spoilerWindowHours: 48,
      pausedGlobally: false,
      pausedSites: ['www.espn.com'],
    });
    expect(withSettingsDefaults({ spoilerWindowHours: 24, pausedGlobally: true }).spoilerWindowHours).toBe(24);
  });

  it('cleans a partial update and only returns the fields it was given', () => {
    expect(cleanSettingsPatch({ spoilerWindowHours: 24 })).toEqual({ spoilerWindowHours: 24 });
    expect(cleanSettingsPatch({ favoriteTeamIds: ['nba-bos', 'nba-bos'] })).toEqual({ favoriteTeamIds: ['nba-bos'] });
    expect(cleanSettingsPatch({ pausedSites: ['www.ESPN.com'] })).toEqual({ pausedSites: ['www.espn.com'] });
  });

  it.each([
    [{ favoriteTeamIds: ['nba-xyz'] }, 'Unknown team IDs: nba-xyz'],
    [{ spoilerWindowHours: 0 }, 'spoilerWindowHours must be a whole number from 1 to 168'],
    [{ spoilerWindowHours: 1.5 }, 'spoilerWindowHours must be a whole number from 1 to 168'],
    [{ pausedSites: ['https://espn.com/'] }, 'Not hostnames: https://espn.com/'],
  ])('rejects a bad update %o', (patch, message) => {
    expect(() => cleanSettingsPatch(patch)).toThrow(message);
  });

  it('pauses a site and its subdomains only', () => {
    const settings = { ...DEFAULT_SETTINGS, pausedSites: ['espn.com'] };
    expect(isSitePaused(settings, 'espn.com')).toBe(true);
    expect(isSitePaused(settings, 'www.espn.com')).toBe(true);
    expect(isSitePaused(settings, 'notespn.com')).toBe(false);
    expect(isSitePaused({ pausedSites: ['www.espn.com'] }, 'espn.com')).toBe(false);
  });

  it('is paused globally or for the current site', () => {
    expect(isPaused(DEFAULT_SETTINGS, 'www.espn.com')).toBe(false);
    expect(isPaused({ ...DEFAULT_SETTINGS, pausedGlobally: true })).toBe(true);
    expect(isPaused({ ...DEFAULT_SETTINGS, pausedSites: ['www.espn.com'] }, 'www.espn.com')).toBe(true);
    expect(isPaused({ ...DEFAULT_SETTINGS, pausedSites: ['www.espn.com'] })).toBe(false);
  });

  it('uses one sync or local key per saved value', () => {
    expect(Object.values(STORAGE_KEYS)).toEqual([
      'sync:favoriteTeamIds',
      'sync:spoilerWindowHours',
      'sync:pausedGlobally',
      'sync:pausedSites',
      'local:schedule',
      'local:lastSuccessfulRefreshAt',
      'local:lastRefreshError',
      'local:watchedGameIds',
    ]);
  });
});

describe('samples', () => {
  const now = new Date('2026-12-04T12:00:00Z');
  const games = makeSampleSchedule(now).games;
  const byId = new Map(games.map((g) => [g.id, g]));

  it('uses real team IDs only', () => {
    for (const g of games) {
      expect(isTeamId(g.homeTeamId)).toBe(true);
      expect(isTeamId(g.awayTeamId)).toBe(true);
    }
    for (const id of SAMPLE_FAVORITE_TEAM_IDS) expect(isTeamId(id)).toBe(true);
  });

  it('covers recent, expired, upcoming, watched and repeated-matchup games', () => {
    const hoursAgo = (id: string) => (now.getTime() - Date.parse(byId.get(id)!.startTimeUtc!)) / 3_600_000;
    expect(hoursAgo(SAMPLE_GAME_IDS.recent)).toBe(3);
    expect(hoursAgo(SAMPLE_GAME_IDS.expired)).toBeGreaterThan(48);
    expect(hoursAgo(SAMPLE_GAME_IDS.upcoming)).toBeLessThan(0);
    expect(SAMPLE_WATCHED_GAME_IDS).toEqual([SAMPLE_GAME_IDS.watchedRepeat]);

    const recent = byId.get(SAMPLE_GAME_IDS.recent)!;
    const repeat = byId.get(SAMPLE_GAME_IDS.watchedRepeat)!;
    expect(new Set([recent.homeTeamId, recent.awayTeamId])).toEqual(new Set([repeat.homeTeamId, repeat.awayTeamId]));
  });
});
