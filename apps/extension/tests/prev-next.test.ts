import { describe, expect, it } from 'vitest';
import { getPrevNextGame, homeOrAway, opponentId } from '@/lib/prev-next';
import type { ScheduleGame } from '@stopspoiling/shared';

function game(id: string, home: string, away: string, start: string | null, status: ScheduleGame['status'] = 'scheduled'): ScheduleGame {
  return { id, league: 'NBA', homeTeamId: home, awayTeamId: away, startTimeUtc: start, status };
}

const NOW = new Date('2026-12-02T17:00:00Z'); // Dec 2, 12:00 PM Eastern

describe('getPrevNextGame', () => {
  it('finds the previous and next game for a team', () => {
    const games = [
      game('a', 'nba-phi', 'nba-bos', '2026-11-28T00:30:00Z'),
      game('b', 'nba-nyk', 'nba-phi', '2026-12-01T00:30:00Z'),
      game('c', 'nba-phi', 'nba-tor', '2026-12-04T00:00:00Z'),
      game('d', 'nba-phi', 'nba-mil', '2026-12-06T00:00:00Z'),
    ];
    const { previous, next } = getPrevNextGame(games, 'nba-phi', NOW);
    expect(previous?.id).toBe('b');
    expect(next?.id).toBe('c');
  });

  it('gives the same answer when games are out of order', () => {
    const games = [
      game('d', 'nba-phi', 'nba-mil', '2026-12-06T00:00:00Z'),
      game('a', 'nba-phi', 'nba-bos', '2026-11-28T00:30:00Z'),
      game('c', 'nba-phi', 'nba-tor', '2026-12-04T00:00:00Z'),
      game('b', 'nba-nyk', 'nba-phi', '2026-12-01T00:30:00Z'),
    ];
    const { previous, next } = getPrevNextGame(games, 'nba-phi', NOW);
    expect(previous?.id).toBe('b');
    expect(next?.id).toBe('c');
  });

  it('skips canceled games', () => {
    const games = [
      game('canceled', 'nba-phi', 'nba-bos', '2026-12-03T00:00:00Z', 'canceled'),
      game('real', 'nba-phi', 'nba-tor', '2026-12-05T00:00:00Z'),
    ];
    expect(getPrevNextGame(games, 'nba-phi', NOW).next?.id).toBe('real');
  });

  it('skips games with no start time', () => {
    const games = [
      game('no-time', 'nba-phi', 'nba-bos', null, 'postponed'),
      game('real', 'nba-phi', 'nba-tor', '2026-12-05T00:00:00Z'),
    ];
    expect(getPrevNextGame(games, 'nba-phi', NOW).next?.id).toBe('real');
  });

  it('keeps postponed games that still have a start time', () => {
    const games = [game('moved', 'nba-phi', 'nba-bos', '2026-12-10T00:00:00Z', 'postponed')];
    expect(getPrevNextGame(games, 'nba-phi', NOW).next?.id).toBe('moved');
  });

  it('returns null for both when the team has no games', () => {
    const games = [game('x', 'nba-lal', 'nba-bos', '2026-12-03T00:00:00Z')];
    expect(getPrevNextGame(games, 'nba-phi', NOW)).toEqual({ previous: null, next: null });
  });

  it('counts a game that starts exactly now as the next game', () => {
    const games = [game('now', 'nba-phi', 'nba-bos', NOW.toISOString())];
    const { previous, next } = getPrevNextGame(games, 'nba-phi', NOW);
    expect(previous).toBeNull();
    expect(next?.id).toBe('now');
  });

  it('handles a late game that is already the next day in UTC', () => {
    // 11:30 PM Eastern on Dec 2 is 04:30 UTC on Dec 3.
    const lateNight = game('late', 'nba-phi', 'nba-lal', '2026-12-03T04:30:00Z');
    const earlier = game('early', 'nba-phi', 'nba-bos', '2026-12-02T16:00:00Z');
    const { previous, next } = getPrevNextGame([lateNight, earlier], 'nba-phi', NOW);
    expect(previous?.id).toBe('early');
    expect(next?.id).toBe('late');
  });
});

describe('opponentId and homeOrAway', () => {
  const g = game('a', 'nba-phi', 'nba-bos', '2026-12-04T00:00:00Z');

  it('finds the other team', () => {
    expect(opponentId(g, 'nba-phi')).toBe('nba-bos');
    expect(opponentId(g, 'nba-bos')).toBe('nba-phi');
  });

  it('says vs for home games and at for away games', () => {
    expect(homeOrAway(g, 'nba-phi')).toBe('vs');
    expect(homeOrAway(g, 'nba-bos')).toBe('at');
  });
});
