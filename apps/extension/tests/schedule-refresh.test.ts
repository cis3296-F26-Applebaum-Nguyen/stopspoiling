import { makeSampleSchedule } from '@stopspoiling/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import {
  getCachedSchedule,
  getLastSuccessfulRefreshAt,
  lastRefreshErrorItem,
  saveSchedule,
} from '@/lib/extension-storage';
import {
  DEFAULT_SCHEDULE_URL,
  ensureRefreshAlarm,
  isRefreshMessage,
  REFRESH_ALARM,
  REFRESH_MESSAGE,
  REFRESH_PERIOD_MINUTES,
  refreshSchedule,
} from '@/lib/schedule-refresh';

const now = new Date('2026-12-05T12:00:00Z');
const TEST_URL = 'https://cis3296-f26-applebaum-nguyen.github.io/stopspoiling/schedule.json';

function respond(body: unknown, status = 200): typeof fetch {
  return vi.fn(async () =>
    typeof body === 'string'
      ? new Response(body, { status })
      : new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  ) as unknown as typeof fetch;
}

beforeEach(() => {
  fakeBrowser.reset();
});

describe('refreshSchedule', () => {
  it('saves a valid schedule with the refresh time and clears the last error', async () => {
    await lastRefreshErrorItem.setValue('old error');
    const fetchFn = respond(makeSampleSchedule(now));

    const result = await refreshSchedule(fetchFn, TEST_URL, () => now);

    expect(result).toEqual({ ok: true, games: 6 });
    expect((await getCachedSchedule())?.games).toHaveLength(6);
    expect(await getLastSuccessfulRefreshAt()).toBe('2026-12-05T12:00:00Z');
    expect(await lastRefreshErrorItem.getValue()).toBeNull();
  });

  it('sends no cookies or referrer (NFR-3)', async () => {
    const fetchFn = respond(makeSampleSchedule(now));
    await refreshSchedule(fetchFn, TEST_URL, () => now);
    expect(fetchFn).toHaveBeenCalledWith(
      TEST_URL,
      expect.objectContaining({ credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-cache' }),
    );
  });

  it('keeps the last good schedule when offline (NFR-6)', async () => {
    await saveSchedule(makeSampleSchedule(now), now);
    const offline = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;

    const result = await refreshSchedule(offline, TEST_URL, () => new Date('2026-12-05T15:00:00Z'));

    expect(result).toEqual({ ok: false, error: 'Failed to fetch' });
    expect((await getCachedSchedule())?.games).toHaveLength(6);
    expect(await getLastSuccessfulRefreshAt()).toBe('2026-12-05T12:00:00Z');
    expect(await lastRefreshErrorItem.getValue()).toBe('Failed to fetch');
  });

  it('records HTTP errors, like a 404 before #35 publishes', async () => {
    const result = await refreshSchedule(respond('not found', 404), TEST_URL, () => now);
    expect(result).toEqual({ ok: false, error: 'Schedule download failed (HTTP 404)' });
    expect(await getCachedSchedule()).toBeNull();
  });

  it('rejects a file that is not JSON', async () => {
    const result = await refreshSchedule(respond('<html>oops</html>'), TEST_URL, () => now);
    expect(result).toEqual({ ok: false, error: 'Schedule file is not valid JSON' });
  });

  it('rejects a schedule with scores and keeps the old one', async () => {
    await saveSchedule(makeSampleSchedule(now), now);
    const bad = makeSampleSchedule(now);
    (bad.games[0] as unknown as Record<string, unknown>).homeScore = 112;

    const result = await refreshSchedule(respond(bad), TEST_URL, () => now);

    expect(result.ok).toBe(false);
    expect((await getCachedSchedule())?.games[0]).not.toHaveProperty('homeScore');
  });

  it('leaves a fresh profile with no schedule when the URL is unreachable (NFR-7)', async () => {
    await refreshSchedule(respond('', 503), TEST_URL, () => now);
    expect(await getCachedSchedule()).toBeNull();
    expect(await getLastSuccessfulRefreshAt()).toBeNull();
  });
});

describe('refresh alarm (REQ-3.2)', () => {
  it('creates a three-hour repeating alarm', async () => {
    await ensureRefreshAlarm();
    const alarm = await fakeBrowser.alarms.get(REFRESH_ALARM);
    expect(alarm?.periodInMinutes).toBe(REFRESH_PERIOD_MINUTES);
    expect(REFRESH_PERIOD_MINUTES).toBe(180);
  });

  it('does not reset an existing alarm when the worker restarts', async () => {
    await ensureRefreshAlarm();
    const first = await fakeBrowser.alarms.get(REFRESH_ALARM);
    vi.spyOn(fakeBrowser.alarms, 'create');
    await ensureRefreshAlarm();
    expect(fakeBrowser.alarms.create).not.toHaveBeenCalled();
    expect(await fakeBrowser.alarms.get(REFRESH_ALARM)).toEqual(first);
  });
});

describe('configuration', () => {
  it('defaults to the GitHub Pages host allowed by check:extension', () => {
    expect(new URL(DEFAULT_SCHEDULE_URL).host).toBe('cis3296-f26-applebaum-nguyen.github.io');
  });

  it('recognises only the refresh message', () => {
    expect(isRefreshMessage(REFRESH_MESSAGE)).toBe(true);
    expect(isRefreshMessage({ type: 'other' })).toBe(false);
    expect(isRefreshMessage(null)).toBe(false);
  });
});
