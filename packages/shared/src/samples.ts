// Sample games for working offline and for tests. Times are relative to `now`,
// so every case below is always true whenever you run it.
// Use with favorites ["nba-phi"] and watched IDs SAMPLE_WATCHED_GAME_IDS.

import { toUtcTime, type GameStatus, type Schedule, type ScheduleGame } from './schedule.js';

const HOUR = 60 * 60 * 1000;

function game(
  id: string,
  homeTeamId: string,
  awayTeamId: string,
  hoursFromNow: number | null,
  now: Date,
  status: GameStatus = 'scheduled',
): ScheduleGame {
  return {
    id,
    league: 'NBA',
    homeTeamId,
    awayTeamId,
    startTimeUtc: hoursFromNow === null ? null : toUtcTime(new Date(now.getTime() + hoursFromNow * HOUR)),
    status,
  };
}

/** IDs of the sample games, named by the case each one covers. */
export const SAMPLE_GAME_IDS = {
  /** 76ers home vs Celtics, started 3 hours ago: protected. */
  recent: 'sample:recent',
  /** Celtics home vs 76ers, 26 hours ago. Same two teams as `recent`: watched. */
  watchedRepeat: 'sample:watched-repeat',
  /** 76ers at Knicks, 72 hours ago: outside the 48-hour window. */
  expired: 'sample:expired',
  /** 76ers vs Raptors, tomorrow: not started yet. */
  upcoming: 'sample:upcoming',
  /** 76ers vs Bucks, postponed with no start time. */
  postponed: 'sample:postponed',
  /** Lakers vs Warriors, 2 hours ago: not a followed team. */
  otherTeams: 'sample:other-teams',
} as const;

/** The repeated matchup marked watched: it must not reveal SAMPLE_GAME_IDS.recent. */
export const SAMPLE_WATCHED_GAME_IDS: readonly string[] = [SAMPLE_GAME_IDS.watchedRepeat];

export const SAMPLE_FAVORITE_TEAM_IDS: readonly string[] = ['nba-phi'];

export function makeSampleSchedule(now: Date = new Date()): Schedule {
  const ids = SAMPLE_GAME_IDS;
  return {
    schemaVersion: 1,
    league: 'NBA',
    generatedAt: toUtcTime(now),
    games: [
      game(ids.expired, 'nba-nyk', 'nba-phi', -72, now),
      game(ids.watchedRepeat, 'nba-bos', 'nba-phi', -26, now),
      game(ids.recent, 'nba-phi', 'nba-bos', -3, now),
      game(ids.otherTeams, 'nba-lal', 'nba-gsw', -2, now),
      game(ids.upcoming, 'nba-phi', 'nba-tor', 26, now),
      game(ids.postponed, 'nba-mil', 'nba-phi', null, now, 'postponed'),
    ],
  };
}
