import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { startScoreboard } from '@/lib/scoreboard';
import { resetSampleGames, revealGame, saveGame, setHideUnviewed, watchList, type WatchList } from '@/lib/saved-games';
import { addFavoriteTeam, favoriteTeamIdsItem } from '@/lib/storage';

const first = { id: '900000001', source: 'demo' as const, away: '76ers', home: 'Celtics', date: '20261203' };
const second = { ...first, id: '900000002', away: 'Knicks', home: 'Bulls' };

function gameCard(game: typeof first) {
  return `<section class="Scoreboard" id="${game.id}"><div class="Scoreboard__RowContainer">
    <div class="ScoreboardScoreCell__Item"><span class="ScoreCell__TeamName">${game.away}</span><span class="ScoreCell__Score">109</span></div>
    <div class="ScoreboardScoreCell__Item"><span class="ScoreCell__TeamName">${game.home}</span><span class="ScoreCell__Score">103</span></div>
  </div></section>`;
}

function card(id: string) {
  return document.getElementById(id)!;
}

function button(id: string, action: string) {
  return card(id).querySelector<HTMLButtonElement>(`button[data-stopspoiling-action="${action}"]`)!;
}

const isCovered = (id: string) => card(id).hasAttribute('data-stopspoiling-protected');

let stop: (() => void) | undefined;

beforeEach(() => {
  fakeBrowser.reset();
  document.body.innerHTML = `<div data-stopspoiling-toolbar-anchor>${gameCard(first)}${gameCard(second)}</div>`;
});

afterEach(() => {
  stop?.();
  document.body.innerHTML = '';
});

describe('scoreboard protection', () => {
  it('starts with every unviewed score covered and reveals only the chosen game', async () => {
    stop = startScoreboard(document, 'demo');
    expect(document.documentElement.hasAttribute('data-stopspoiling-ready')).toBe(false);
    await vi.waitFor(() => expect(isCovered(first.id) && isCovered(second.id)).toBe(true));
    button(second.id, 'reveal').click();

    await vi.waitFor(() => expect(isCovered(second.id)).toBe(false));
    expect(isCovered(first.id)).toBe(true);

    card(second.id).outerHTML = gameCard(second);
    await vi.waitFor(() => expect(button(second.id, 'hide').hidden).toBe(false));
    expect(isCovered(second.id)).toBe(false);
    button(second.id, 'hide').click();
    await vi.waitFor(() => expect(isCovered(second.id)).toBe(true));
  });

  it('keeps a saved or followed game covered when other scores are visible', async () => {
    await setHideUnviewed('demo', false);
    await addFavoriteTeam('nba-phi');
    document.body.insertAdjacentHTML('beforeend', `<div class="HeaderScoreboard"><div class="ScoreCell">
      <a href="/nba/game/_/gameId/${first.id}">Game</a>
    </div></div>`);
    stop = startScoreboard(document, 'demo');
    await vi.waitFor(() => expect(button(first.id, 'save').hidden).toBe(false));
    expect(isCovered(first.id)).toBe(true);
    expect(isCovered(second.id)).toBe(false);
    expect(document.querySelector('.ScoreCell')?.hasAttribute('data-stopspoiling-protected')).toBe(true);
    button(second.id, 'save').click();
    await vi.waitFor(() => expect(button(second.id, 'reveal').textContent).toBe('Mark watched'));
    expect(isCovered(second.id)).toBe(true);
    await revealGame(second);
    await vi.waitFor(() => expect(isCovered(second.id)).toBe(false));
    expect(isCovered(first.id)).toBe(true);
  });

  it('restores separately saved games and keeps a revealed game visible', async () => {
    await Promise.all([saveGame(first), saveGame(second)]);
    await revealGame(first);
    stop = startScoreboard(document, 'demo');
    await vi.waitFor(() => expect(button(first.id, 'save').hidden).toBe(false));
    expect(isCovered(first.id)).toBe(false);
    expect(isCovered(second.id)).toBe(true);
  });

  it('retains both favorite additions when their writes overlap', async () => {
    await Promise.all([addFavoriteTeam('nba-phi'), addFavoriteTeam('nba-bos')]);
    expect(await favoriteTeamIdsItem.getValue()).toEqual(expect.arrayContaining(['nba-phi', 'nba-bos']));
  });

  it('keeps a saved game covered when it changes from scheduled to live', async () => {
    await setHideUnviewed('demo', false);
    card(first.id).querySelector('.Scoreboard__RowContainer')!.classList.add('ScoreboardScoreCell--pre');
    stop = startScoreboard(document, 'demo');
    await vi.waitFor(() => expect(button(first.id, 'save').hidden).toBe(false));
    button(first.id, 'save').click();
    await vi.waitFor(() => expect(button(first.id, 'hide').textContent).toBe('Remove from saved'));
    await vi.waitFor(() => expect(button(first.id, 'save').hidden).toBe(true));
    card(first.id).querySelector('.Scoreboard__RowContainer')!.classList.remove('ScoreboardScoreCell--pre');
    await vi.waitFor(() => expect(isCovered(first.id)).toBe(true));
    expect(isCovered(second.id)).toBe(false);
  });

  it('resets sample choices without changing ESPN saves or score mode', async () => {
    const espn = { ...first, source: 'espn' as const };
    await Promise.all([saveGame(first), saveGame(espn), setHideUnviewed('demo', false), setHideUnviewed('espn', false)]);
    await resetSampleGames();

    let snapshot: WatchList | undefined;
    const unsubscribe = watchList((list) => { snapshot = list; }, () => {});
    try {
      await vi.waitFor(() => expect(snapshot).toEqual({
        choices: [{ ...espn, status: 'saved' }],
        hideUnviewed: { demo: true, espn: false },
      }));
    } finally {
      unsubscribe();
    }
  });
});
