import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import App from '@/entrypoints/popup/App';
import { toUtcTime, type Schedule } from '@stopspoiling/shared';
import { favoriteTeamIdsItem, lastRefreshErrorItem, scheduleItem, watchedGameIdsItem } from '@/lib/extension-storage';
import type { SiteInfo } from '@/lib/page-state';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const HOUR = 60 * 60 * 1000;
const at = (hoursFromNow: number) => toUtcTime(new Date(Date.now() + hoursFromNow * HOUR));

function makeSchedule(): Schedule {
  return {
    schemaVersion: 1,
    league: 'NBA',
    generatedAt: toUtcTime(new Date()),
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

async function renderPopup(useSampleWhenEmpty = false) {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root.render(<App useSampleWhenEmpty={useSampleWhenEmpty} />));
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
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

it('accepts the first scoreboard response even if ESPN takes longer than the polling interval', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  vi.spyOn(fakeBrowser.tabs, 'query').mockResolvedValue([{ id: 7 }] as never);
  let respond!: (info: SiteInfo) => void;
  const reply = new Promise<SiteInfo>((resolve) => { respond = resolve; });
  const send = vi.spyOn(fakeBrowser.tabs, 'sendMessage').mockReturnValue(reply as never);

  await renderPopup();
  expect(container.textContent).toContain('Checking this tab…');
  await act(async () => vi.advanceTimersByTimeAsync(2300));
  expect(send).toHaveBeenCalledTimes(1);

  await act(async () => respond({ hostname: 'www.espn.com', scoreboard: [], ready: true }));
  expect(container.textContent).toContain('Connected · no games detected');
});

describe('watch-list dashboard', () => {
  it('explains what to do when the user has no teams', async () => {
    await scheduleItem.setValue(makeSchedule());
    await renderPopup();
    expect(container.textContent).toContain('Choose a team to blur its scores on ESPN');
    expect(container.textContent).not.toContain('Active');
  });

  it('shows the Spoilers Ahead warning when no schedule is saved', async () => {
    await renderPopup(false);
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('Spoilers Ahead!');
  });

  it('uses sample games in development when no schedule is saved', async () => {
    await favoriteTeamIdsItem.setValue(['nba-phi']);
    await renderPopup(true);
    expect(container.textContent).toContain('Showing sample games');
    expect(container.textContent).toContain('Philadelphia 76ers');
  });

  it('shows the previous and next game for a saved team, with no scores', async () => {
    await scheduleItem.setValue(makeSchedule());
    await favoriteTeamIdsItem.setValue(['nba-phi']);
    await renderPopup();

    const text = container.textContent ?? '';
    expect(text).toContain('Philadelphia 76ers');
    expect(text).toContain('vs Boston Celtics'); // previous, home game
    expect(text).toContain('at Toronto Raptors'); // next, away game
    expect(text).toContain('Blurred');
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
    expect(container.textContent).toContain('No games for this team');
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
      container.querySelector('form.team-picker')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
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
    await renderPopup(false);
    expect(container.textContent).toContain('Spoilers Ahead!');

    await act(async () => {
      await scheduleItem.setValue(makeSchedule());
    });
    await settle();
    expect(container.textContent).not.toContain('Spoilers Ahead!');
    expect(container.textContent).toContain('at Toronto Raptors');
  });
});

describe('watched / unwatched button (#31)', () => {
  const row = (gameId: string) => container.querySelector(`[data-game-id="${gameId}"]`)!;
  const button = (gameId: string) => row(gameId).querySelector<HTMLButtonElement>('button.watched-button');

  async function click(gameId: string) {
    await act(async () => button(gameId)!.click());
    await settle();
  }

  beforeEach(async () => {
    await scheduleItem.setValue(makeSchedule());
    await favoriteTeamIdsItem.setValue(['nba-phi']);
  });

  it('shows a button on a game that has started, but not on an upcoming one', async () => {
    await renderPopup();
    expect(button('tsdb:1')?.textContent).toBe('Mark watched');
    expect(button('tsdb:1')?.getAttribute('aria-label')).toBe('Mark vs Boston Celtics as watched');
    expect(button('tsdb:2')).toBeNull();
  });

  it('marks a game watched, keeps other watched games, and survives reopening', async () => {
    await watchedGameIdsItem.setValue(['tsdb:other']);
    await renderPopup();

    await click('tsdb:1');
    expect(await watchedGameIdsItem.getValue()).toEqual(['tsdb:other', 'tsdb:1']);
    expect(row('tsdb:1').textContent).toContain('Watched');
    expect(button('tsdb:1')?.textContent).toBe('Mark unwatched');
    expect(await favoriteTeamIdsItem.getValue()).toEqual(['nba-phi']);

    act(() => root.unmount());
    document.body.innerHTML = '';
    await renderPopup();
    expect(button('tsdb:1')?.textContent).toBe('Mark unwatched');
  });

  it('marks a game unwatched and blurs it again inside the window', async () => {
    await watchedGameIdsItem.setValue(['tsdb:other', 'tsdb:1']);
    await renderPopup();
    expect(row('tsdb:1').textContent).toContain('Watched');

    await click('tsdb:1');
    expect(await watchedGameIdsItem.getValue()).toEqual(['tsdb:other']);
    expect(row('tsdb:1').textContent).toContain('Blurred');
    expect(button('tsdb:1')?.textContent).toBe('Mark watched');
  });

  it('shows Not blurred, not Blurred, for an unwatched game outside the window', async () => {
    await favoriteTeamIdsItem.setValue(['nba-mia']);
    await scheduleItem.setValue({
      ...makeSchedule(),
      games: [{ id: 'tsdb:old', league: 'NBA', homeTeamId: 'nba-mia', awayTeamId: 'nba-nyk', startTimeUtc: at(-100), status: 'scheduled' }],
    });
    await watchedGameIdsItem.setValue(['tsdb:old']);
    await renderPopup();

    await click('tsdb:old');
    expect(row('tsdb:old').textContent).toContain('Not blurred');
  });

  it('follows watched changes made somewhere else while the popup is open', async () => {
    await renderPopup();
    await act(async () => {
      await watchedGameIdsItem.setValue(['tsdb:1']);
    });
    await settle();
    expect(button('tsdb:1')?.textContent).toBe('Mark unwatched');
  });

  it('says so and keeps the old state when saving fails', async () => {
    await renderPopup();
    vi.spyOn(watchedGameIdsItem, 'setValue').mockRejectedValueOnce(new Error('quota'));

    await click('tsdb:1');
    expect(row('tsdb:1').querySelector('[role="alert"]')?.textContent).toContain("Couldn't save");
    expect(button('tsdb:1')?.disabled).toBe(false);
    expect(button('tsdb:1')?.textContent).toBe('Mark watched');
    expect(await watchedGameIdsItem.getValue()).toEqual([]);
  });
});

describe('schedule refresh in the popup (#27)', () => {
  it('says the schedule was never downloaded on a fresh profile', async () => {
    await renderPopup(false);
    expect(container.textContent).toContain('Schedule not downloaded yet');
    expect(container.textContent).toContain('Spoilers Ahead!');
  });

  it('asks the worker to refresh and shows done', async () => {
    const send = vi.spyOn(fakeBrowser.runtime, 'sendMessage').mockResolvedValue({ ok: true, games: 2 } as never);
    await renderPopup();
    const button = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Refresh')!;
    await act(async () => button.click());
    await settle();
    expect(send).toHaveBeenCalledWith({ type: 'stopspoiling:refresh-schedule' });
    expect(container.textContent).toContain('Up to date');
  });

  it('shows a failed refresh and the saved error', async () => {
    vi.spyOn(fakeBrowser.runtime, 'sendMessage').mockResolvedValue({ ok: false, error: 'HTTP 404' } as never);
    await renderPopup();
    const button = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Refresh')!;
    await act(async () => button.click());
    await act(async () => {
      await lastRefreshErrorItem.setValue('Schedule download failed (HTTP 404)');
    });
    await settle();
    expect(container.textContent).toContain('Refresh failed');
    expect(container.textContent).toContain('Last refresh failed: Schedule download failed (HTTP 404)');
  });
});
