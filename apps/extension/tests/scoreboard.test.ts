import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { startScoreboard } from '@/lib/scoreboard';
import { markWatched, saveGame } from '@/lib/saved-games';

function gameCard(id: string) {
  return `<section class="Scoreboard" id="${id}">
    <div class="Scoreboard__RowContainer">
      <div class="ScoreboardScoreCell__Item"><span class="ScoreCell__TeamName">76ers</span><span class="ScoreCell__Score">109</span></div>
      <div class="ScoreboardScoreCell__Item"><span class="ScoreCell__TeamName">Celtics</span><span class="ScoreCell__Score">103</span></div>
    </div>
  </section>`;
}

function card(id: string) {
  return document.getElementById(id)!;
}

function action(id: string) {
  return card(id).querySelector<HTMLButtonElement>('button[data-stopspoiling-action]')!;
}

const protectedGame = (id: string) => card(id).hasAttribute('data-stopspoiling-protected');

let stop: (() => void) | undefined;

beforeEach(() => {
  fakeBrowser.reset();
  document.body.innerHTML = `
    <div class="HeaderScoreboard"><div class="ScoreCell"><a href="/nba/game/_/gameId/900000001">Game</a></div></div>
    ${gameCard('900000001')}${gameCard('900000002')}
  `;
});

afterEach(() => {
  stop?.();
  document.body.innerHTML = '';
});

describe('scoreboard protection', () => {
  it('saves one game, protects its ticker, and reveals it after a watched action', async () => {
    stop = startScoreboard(document, 'demo');
    await vi.waitFor(() => expect(action('900000001').textContent).toBe('Save for later'));
    action('900000001').click();

    await vi.waitFor(() => expect(protectedGame('900000001')).toBe(true));
    expect(protectedGame('900000002')).toBe(false);
    expect(document.querySelector('.ScoreCell')?.hasAttribute('data-stopspoiling-protected')).toBe(true);

    // Simulate ESPN replacing one card and a watched action from the popup.
    card('900000001').outerHTML = gameCard('900000001');
    await vi.waitFor(() => expect(action('900000001').textContent).toContain('Mark watched'));
    expect(protectedGame('900000001')).toBe(true);
    await markWatched({ id: '900000001', source: 'demo' });
    await vi.waitFor(() => expect(action('900000001').textContent).toBe('Save for later'));
    expect(protectedGame('900000001')).toBe(false);
    expect(document.querySelector('.ScoreCell')?.hasAttribute('data-stopspoiling-protected')).toBe(false);
  });

  it('restores separately saved matchups on a fresh page', async () => {
    const details = { source: 'demo' as const, away: '76ers', home: 'Celtics', date: '20261203' };
    await Promise.all([
      saveGame({ ...details, id: '900000001' }),
      saveGame({ ...details, id: '900000002' }),
    ]);
    stop = startScoreboard(document, 'demo');

    await vi.waitFor(() => expect(protectedGame('900000001') && protectedGame('900000002')).toBe(true));
    action('900000001').click();
    await vi.waitFor(() => expect(protectedGame('900000001')).toBe(false));
    expect(protectedGame('900000002')).toBe(true);
  });
});
