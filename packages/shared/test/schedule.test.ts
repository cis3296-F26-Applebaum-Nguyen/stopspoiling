import { describe, expect, it } from 'vitest';
import {
  emptySchedule,
  findScheduleProblems,
  isUtcTime,
  isValidSchedule,
  makeSampleSchedule,
  ScheduleValidationError,
  toUtcTime,
  validateSchedule,
} from '../src/index.js';

const goodGame = {
  id: 'tsdb:2601914',
  league: 'NBA',
  homeTeamId: 'nba-phi',
  awayTeamId: 'nba-por',
  startTimeUtc: '2026-11-24T00:00:00Z',
  status: 'scheduled',
};

const schedule = (games: unknown[]) => ({
  schemaVersion: 1,
  league: 'NBA',
  generatedAt: '2026-11-23T19:40:43Z',
  games,
});

describe('validateSchedule', () => {
  it('accepts a good schedule and returns it', () => {
    const value = schedule([goodGame]);
    expect(validateSchedule(value)).toBe(value);
    expect(findScheduleProblems(value)).toEqual([]);
  });

  it('accepts a valid empty schedule', () => {
    expect(isValidSchedule(schedule([]))).toBe(true);
    expect(isValidSchedule(emptySchedule(new Date('2026-12-04T12:00:00Z')))).toBe(true);
  });

  it('accepts a postponed game with no start time', () => {
    expect(isValidSchedule(schedule([{ ...goodGame, startTimeUtc: null, status: 'postponed' }]))).toBe(true);
  });

  it('accepts the sample schedule', () => {
    expect(findScheduleProblems(makeSampleSchedule(new Date('2026-12-04T12:34:56.789Z')))).toEqual([]);
  });

  it.each([
    ['not an object', null, 'schedule must be an object'],
    ['wrong schema version', { ...schedule([]), schemaVersion: 2 }, 'schemaVersion must be 1'],
    ['wrong league', { ...schedule([]), league: 'NFL' }, 'league must be "NBA"'],
    ['bad generatedAt', { ...schedule([]), generatedAt: 'yesterday' }, 'generatedAt must be a valid UTC time'],
    ['games not an array', { ...schedule([]), games: {} }, 'games must be an array'],
  ])('rejects a schedule with %s', (_name, value, problem) => {
    expect(findScheduleProblems(value)).toContain(problem);
  });

  it.each([
    ['missing ID', { ...goodGame, id: undefined }, 'games[0].id is missing or invalid'],
    ['ID without a provider prefix', { ...goodGame, id: '2601914' }, 'games[0].id is missing or invalid'],
    ['unknown team format', { ...goodGame, homeTeamId: 'PHI' }, 'games[0].homeTeamId is invalid'],
    ['same home and away', { ...goodGame, awayTeamId: 'nba-phi' }, 'games[0] has the same home and away team'],
    ['bad status', { ...goodGame, status: 'final' }, 'games[0].status must be scheduled, postponed or canceled'],
    ['scheduled with no time', { ...goodGame, startTimeUtc: null }, 'games[0].startTimeUtc is required for scheduled games'],
    [
      'local time',
      { ...goodGame, startTimeUtc: '2026-11-24T00:00:00-05:00' },
      'games[0].startTimeUtc must be a valid UTC time like 2026-11-24T00:30:00Z',
    ],
    [
      'impossible date',
      { ...goodGame, startTimeUtc: '2026-02-30T00:00:00Z' },
      'games[0].startTimeUtc must be a valid UTC time like 2026-11-24T00:30:00Z',
    ],
    ['a score', { ...goodGame, homeScore: 112 }, 'games[0].homeScore is not an allowed field (no scores or results)'],
  ])('rejects a game with %s', (_name, game, problem) => {
    expect(findScheduleProblems(schedule([game]))).toContain(problem);
  });

  it('rejects duplicate game IDs', () => {
    expect(findScheduleProblems(schedule([goodGame, goodGame]))).toContain(
      'games[1].id is a duplicate: tsdb:2601914',
    );
  });

  it('throws an error that lists every problem', () => {
    const bad = schedule([{ ...goodGame, id: '', status: 'final' }]);
    expect(() => validateSchedule(bad)).toThrow(ScheduleValidationError);
    try {
      validateSchedule(bad);
    } catch (error) {
      expect((error as ScheduleValidationError).problems).toHaveLength(2);
      expect((error as Error).message).toContain('games[0].id is missing or invalid');
    }
  });
});

describe('UTC times', () => {
  it('formats dates without milliseconds', () => {
    expect(toUtcTime(new Date('2026-11-24T00:30:00.123Z'))).toBe('2026-11-24T00:30:00Z');
  });

  it('accepts only the exact schedule format', () => {
    expect(isUtcTime('2026-11-24T00:30:00Z')).toBe(true);
    expect(isUtcTime('2026-11-24T00:30:00.000Z')).toBe(false);
    expect(isUtcTime('2026-11-24')).toBe(false);
    expect(isUtcTime(1764000000000)).toBe(false);
  });
});
