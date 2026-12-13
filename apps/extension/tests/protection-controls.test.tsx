import { toUtcTime, type Schedule } from '@stopspoiling/shared';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import App from '@/entrypoints/popup/App';
import { getSettings, getWatchedGameIds, scheduleItem, updateSettings, watchedGameIdsItem } from '@/lib/extension-storage';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const HOUR = 60 * 60 * 1000;
const at = (hoursFromNow: number) => toUtcTime(new Date(Date.now() + hoursFromNow * HOUR));

// One 76ers game 30 hours ago: blurred with the 48 h default, not blurred with 24 h.
const schedule: Schedule = {
  schemaVersion: 1,
  league: 'NBA',
  generatedAt: at(0),
  games: [{ id: 'tsdb:1', league: 'NBA', homeTeamId: 'nba-phi', awayTeamId: 'nba-bos', startTimeUtc: at(-30), status: 'scheduled' }],
};

let container: HTMLDivElement;
let root: Root;

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

/** Opens the popup. `espnHost` is what the active tab's content script answers, or null for a non-ESPN tab. */
async function renderPopup(espnHost: string | null = 'www.espn.com') {
  vi.spyOn(fakeBrowser.tabs, 'query').mockResolvedValue([{ id: 7 }] as never);
  vi.spyOn(fakeBrowser.tabs, 'sendMessage').mockImplementation((async () => {
    if (espnHost === null) throw new Error('Could not establish connection. Receiving end does not exist.');
    return { hostname: espnHost };
  }) as never);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root.render(<App useSampleWhenEmpty={false} />));
  await settle();
}

const button = (text: string) =>
  [...container.querySelectorAll('button')].find((b) => b.textContent === text) as HTMLButtonElement;
const stateLabel = () => container.querySelector('.protection-state')?.textContent ?? '';

async function click(text: string) {
  await act(async () => button(text).click());
  await settle();
}

beforeEach(async () => {
  fakeBrowser.reset();
  vi.spyOn(fakeBrowser.runtime, 'getManifest').mockReturnValue({ manifest_version: 3, name: 'StopSpoiling', version: '0.0.0' });
  await scheduleItem.setValue(schedule);
  await updateSettings({ favoriteTeamIds: ['nba-phi'] });
});

afterEach(() => {
  act(() => root.unmount());
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('pause (REQ-5.1, REQ-5.2)', () => {
  it('shows Active when a schedule is loaded and nothing is paused', async () => {
    await renderPopup();
    expect(stateLabel()).toContain('Active');
  });

  it('never says Active without a schedule (NFR-7)', async () => {
    await scheduleItem.removeValue();
    await renderPopup();
    expect(stateLabel()).toContain('Not protecting');
  });

  it('pauses everywhere and resumes, keeping teams, window and watched games', async () => {
    await updateSettings({ spoilerWindowHours: 24 });
    await watchedGameIdsItem.setValue(['tsdb:1']);
    await renderPopup();

    await click('Pause everywhere');
    expect((await getSettings()).pausedGlobally).toBe(true);
    expect(stateLabel()).toContain('Paused');
    expect(button('Pause on this site').disabled).toBe(true);

    await click('Resume everywhere');
    expect(await getSettings()).toEqual({
      favoriteTeamIds: ['nba-phi'],
      spoilerWindowHours: 24,
      pausedGlobally: false,
      pausedSites: [],
    });
    expect(await getWatchedGameIds()).toEqual(['tsdb:1']);
    expect(stateLabel()).toContain('Active');
  });

  it('pauses and resumes the current ESPN site only', async () => {
    await renderPopup('www.espn.com');
    await click('Pause on this site');
    expect((await getSettings()).pausedSites).toEqual(['www.espn.com']);
    expect(stateLabel()).toContain('scores show on www.espn.com');

    expect(container.querySelector('.badge')?.textContent).toBe('Not blurred');
    await click('Resume on this site');
    expect(container.querySelector('.badge')?.textContent).toBe('Blurred');
    expect((await getSettings()).pausedSites).toEqual([]);
  });

  it('offers only "Pause everywhere" on a non-ESPN tab', async () => {
    await renderPopup(null);
    expect(button('Pause on this site').disabled).toBe(true);
    expect(container.textContent).toContain('Open an ESPN page to pause just that site.');
  });
});

describe('spoiler window (REQ-1.5)', () => {
  async function setHours(value: string) {
    const input = container.querySelector<HTMLInputElement>('#window-hours')!;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      setter.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      container.querySelector('.window-setting')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await settle();
  }

  it('saves a new window and the dashboard follows it', async () => {
    await renderPopup();
    expect(container.querySelector('[data-game-id="tsdb:1"]')?.textContent).toContain('Blurred');

    await setHours('24');
    expect((await getSettings()).spoilerWindowHours).toBe(24);
    expect(container.querySelector('[data-game-id="tsdb:1"]')?.textContent).toContain('Not blurred');
  });

  it('rejects hours outside 1–168 and saves nothing', async () => {
    await renderPopup();
    await setHours('0');
    expect(container.querySelector('#window-error[role="alert"]')?.textContent).toContain('from 1 to 168');
    const input = container.querySelector<HTMLInputElement>('#window-hours')!;
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toContain('window-error');
    expect((await getSettings()).spoilerWindowHours).toBe(48);

    await setHours('24');
    expect(input.getAttribute('aria-invalid')).toBe('false');
    expect(container.querySelector('#window-error')).toBeNull();
    expect((await getSettings()).spoilerWindowHours).toBe(24);
  });
});
