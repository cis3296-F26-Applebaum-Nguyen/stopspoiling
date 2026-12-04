import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import App from '@/entrypoints/popup/App';
import { saveGame } from '@/lib/saved-games';
import type { Schedule } from '@/lib/schedule-types';
import { favoriteTeamIdsItem, scheduleItem, watchedGameIdsItem } from '@/lib/storage';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const HOUR = 60 * 60 * 1000;
const at = (hoursFromNow: number) => new Date(Date.now() + hoursFromNow * HOUR).toISOString();
const practiceGame = { id: '900000001', source: 'demo' as const, away: '76ers', home: 'Celtics', date: '20261203' };
const espnGame = { id: '1234', source: 'espn' as const, away: 'Jazz', home: 'Trail Blazers', date: '20261203' };

function makeSchedule(): Schedule {
  return {
    schemaVersion: 1,
    league: 'NBA',
    generatedAt: new Date().toISOString(),
    games: [
      { id: 'tsdb:1', league: 'NBA', homeTeamId: 'nba-phi', awayTeamId: 'nba-bos', startTimeUtc: at(-20), status: 'scheduled' },
      { id: 'tsdb:2', league: 'NBA', homeTeamId: 'nba-tor', awayTeamId: 'nba-phi', startTimeUtc: at(30), status: 'scheduled' },
    ],
  };
}

let container: HTMLDivElement;
let root: Root;

/** Lets storage reads and React updates finish. */
async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function renderPopup() {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root.render(<App />));
  await settle();
}

beforeEach(() => {
  fakeBrowser.reset();
  vi.spyOn(fakeBrowser.runtime, 'getManifest').mockReturnValue({
    manifest_version: 3,
    name: 'StopSpoiling',
    version: '0.0.0',
  });
});

afterEach(() => {
  act(() => root.unmount());
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('watch-list dashboard', () => {
  it('explains what to do when the user has no teams', async () => {
    await scheduleItem.setValue(makeSchedule());
    await renderPopup();
    expect(container.textContent).toContain('Follow a team');
  });

  it('keeps score protection enabled when no schedule is saved', async () => {
    await renderPopup();
    expect(container.querySelector('[role="switch"]')?.getAttribute('aria-checked')).toBe('true');
  });

  it('offers to reload an open tab when the scoreboard script does not respond', async () => {
    await fakeBrowser.windows.create({ focused: true });
    const tab = await fakeBrowser.tabs.create({ active: true, url: 'https://www.espn.com/nba/scoreboard' });
    vi.spyOn(fakeBrowser.tabs, 'sendMessage').mockRejectedValue(new Error('No receiving end'));
    const reload = vi.spyOn(fakeBrowser.tabs, 'reload').mockResolvedValue(undefined);
    await renderPopup();

    expect(container.querySelector('[role="status"]')?.textContent).toContain('No ESPN scoreboard connected');
    const button = Array.from(container.querySelectorAll('button')).find((element) => element.textContent === 'Reload this tab');
    expect(button).toBeDefined();
    await act(async () => button!.click());
    expect(reload).toHaveBeenCalledWith(tab.id);
  });

  it('shows only practice saves while the practice scoreboard is active', async () => {
    await Promise.all([saveGame(practiceGame), saveGame(espnGame)]);
    await fakeBrowser.windows.create({ focused: true });
    await fakeBrowser.tabs.create({ active: true, url: fakeBrowser.runtime.getURL('/demo.html#900000001') });
    await renderPopup();

    expect(container.querySelector('[role="status"]')?.textContent).toContain('Practice scoreboard open');
    expect(container.querySelector('.saved-list')?.textContent).toContain('76ers at Celtics');
    expect(container.querySelector('.saved-list')?.textContent).not.toContain('Jazz at Trail Blazers');
  });

  it('keeps practice saves out of the live saved list and links to the practice game', async () => {
    await Promise.all([saveGame(practiceGame), saveGame(espnGame)]);
    await renderPopup();
    expect(container.querySelector('.saved-list')?.textContent).toContain('Jazz at Trail Blazers');
    expect(container.querySelector('.saved-list')?.textContent).not.toContain('76ers at Celtics');
    expect(container.querySelector('.sample-link')?.textContent).toBe('Try a practice game');
  });

  it('shows the previous and next game for a saved team, with no scores', async () => {
    await scheduleItem.setValue(makeSchedule());
    await favoriteTeamIdsItem.setValue(['nba-phi']);
    await renderPopup();

    const text = container.textContent ?? '';
    expect(text).toContain('Philadelphia 76ers');
    expect(text).toContain('vs Boston Celtics'); // previous, home game
    expect(text).toContain('at Toronto Raptors'); // next, away game
    expect(text).toContain('Recent');
    expect(text).not.toMatch(/\d{1,3}\s*[-–]\s*\d{1,3}/); // no score like 112-108
  });

  it('shows Watched when the game ID is saved as watched', async () => {
    await scheduleItem.setValue(makeSchedule());
    await favoriteTeamIdsItem.setValue(['nba-phi']);
    await watchedGameIdsItem.setValue(['tsdb:1']);
    await renderPopup();
    expect(container.querySelector('[data-game-id="tsdb:1"]')?.textContent).toContain('Watched');
  });

  it('explains when a saved team has no games', async () => {
    await scheduleItem.setValue(makeSchedule());
    await favoriteTeamIdsItem.setValue(['nba-lal']);
    await renderPopup();
    expect(container.textContent).toContain('Connect to the ESPN scoreboard to see matchups.');
  });

  it('adds a team from the dropdown and saves it', async () => {
    await scheduleItem.setValue(makeSchedule());
    await renderPopup();

    const select = container.querySelector('select')!;
    await act(async () => {
      select.value = 'nba-phi';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await settle();

    expect(await favoriteTeamIdsItem.getValue()).toEqual(['nba-phi']);
    expect(container.querySelector('.team-card h2')?.textContent).toBe('Philadelphia 76ers');
  });

  it('removes a team and keeps it removed after reopening', async () => {
    await scheduleItem.setValue(makeSchedule());
    await favoriteTeamIdsItem.setValue(['nba-phi', 'nba-bos']);
    await renderPopup();

    const removeButton = container.querySelector<HTMLButtonElement>('[aria-label="Remove Philadelphia 76ers"]')!;
    await act(async () => removeButton.click());
    await settle();
    expect(await favoriteTeamIdsItem.getValue()).toEqual(['nba-bos']);

    // Close and reopen the popup.
    act(() => root.unmount());
    document.body.innerHTML = '';
    await renderPopup();
    const cards = [...container.querySelectorAll('.team-card h2')].map((h) => h.textContent);
    expect(cards).toEqual(['Boston Celtics']);
  });

  it('updates when a new schedule is saved while the popup is open', async () => {
    await favoriteTeamIdsItem.setValue(['nba-phi']);
    await renderPopup();
    expect(container.textContent).toContain('Connect to the ESPN scoreboard to see matchups.');

    await act(async () => {
      await scheduleItem.setValue(makeSchedule());
    });
    await settle();
    expect(container.textContent).toContain('at Toronto Raptors');
  });
});
