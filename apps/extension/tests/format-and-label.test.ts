import { describe, expect, it } from 'vitest';
import { formatGameTime } from '@/lib/format-time';
import { gameLabel } from '@/lib/protection';
import type { ScheduleGame } from '@/lib/schedule-types';

const NY = 'America/New_York';
const LA = 'America/Los_Angeles';

describe('formatGameTime', () => {
  const now = new Date('2026-12-02T17:00:00Z'); // Dec 2, 12:00 PM in New York

  it('says Today for a game later today', () => {
    expect(formatGameTime('2026-12-03T00:30:00Z', now, NY)).toBe('Today, 7:30 PM');
  });

  it('says Today for an 11:30 PM game that is the next day in UTC', () => {
    expect(formatGameTime('2026-12-03T04:30:00Z', now, NY)).toBe('Today, 11:30 PM');
  });

  it('says Tomorrow and Yesterday', () => {
    expect(formatGameTime('2026-12-04T00:00:00Z', now, NY)).toBe('Tomorrow, 7:00 PM');
    expect(formatGameTime('2026-12-02T01:00:00Z', now, NY)).toBe('Yesterday, 8:00 PM');
  });

  it('shows the weekday and date for games further away', () => {
    expect(formatGameTime('2026-12-07T00:30:00Z', now, NY)).toBe('Sun, Dec 6, 7:30 PM');
  });

  it('uses the user time zone, so the same game can be a different day', () => {
    // 04:30 UTC on Dec 3 is 8:30 PM on Dec 2 in Los Angeles.
    const nowLa = new Date('2026-12-02T20:00:00Z'); // Dec 2, 12:00 PM in Los Angeles
    expect(formatGameTime('2026-12-03T04:30:00Z', nowLa, LA)).toBe('Today, 8:30 PM');
  });
});

describe('gameLabel', () => {
  const now = new Date('2026-12-02T17:00:00Z');
  const base: ScheduleGame = {
    id: 'g1',
    league: 'NBA',
    homeTeamId: 'nba-phi',
    awayTeamId: 'nba-bos',
    startTimeUtc: '2026-12-02T00:30:00Z', // started 16.5 hours ago
    status: 'scheduled',
  };

  it('is Blurred inside the 48-hour window', () => {
    expect(gameLabel(base, now, [])).toBe('Blurred');
  });

  it('is Watched when the game ID is in the watched list', () => {
    expect(gameLabel(base, now, ['g1'])).toBe('Watched');
  });

  it('is Not blurred after the window ends', () => {
    const old = { ...base, startTimeUtc: '2026-11-29T00:30:00Z' };
    expect(gameLabel(old, now, [])).toBe('Not blurred');
  });

  it('is Upcoming before the game starts', () => {
    const later = { ...base, startTimeUtc: '2026-12-04T00:30:00Z' };
    expect(gameLabel(later, now, [])).toBe('Upcoming');
  });
});
