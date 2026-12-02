import type { Schedule, ScheduleGame } from './schedule-types';

// Sample games for building the popup before #27 saves a real schedule.
// Times are based on `now`, so there is always a past and a future game.
// Only used in development (`yarn dev`). Remove once #27 is merged.

const HOUR = 60 * 60 * 1000;

function game(
  id: string,
  homeTeamId: string,
  awayTeamId: string,
  hoursFromNow: number,
  now: Date,
  status: ScheduleGame['status'] = 'scheduled',
): ScheduleGame {
  return {
    id,
    league: 'NBA',
    homeTeamId,
    awayTeamId,
    startTimeUtc: new Date(now.getTime() + hoursFromNow * HOUR).toISOString(),
    status,
  };
}

export function makeSampleSchedule(now: Date = new Date()): Schedule {
  return {
    schemaVersion: 1,
    league: 'NBA',
    generatedAt: now.toISOString(),
    games: [
      game('sample:1', 'nba-phi', 'nba-bos', -72, now), // 3 days ago
      game('sample:2', 'nba-nyk', 'nba-phi', -20, now), // last night
      game('sample:3', 'nba-phi', 'nba-mil', 6, now, 'canceled'), // skipped
      game('sample:4', 'nba-phi', 'nba-tor', 26, now), // tomorrow
      game('sample:5', 'nba-lal', 'nba-bos', -50, now),
      game('sample:6', 'nba-bos', 'nba-mia', 30, now),
      game('sample:7', 'nba-gsw', 'nba-lal', 52, now),
    ],
  };
}
