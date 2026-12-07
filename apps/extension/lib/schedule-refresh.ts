import { saveRefreshError, saveSchedule } from './extension-storage';

// Downloads schedule.json and saves it (#27). Used by the background worker only:
// the popup asks the worker to refresh, so there is one place that fetches.
// This is the extension's only network request (NFR-4).

/**
 * PROVISIONAL path: agree it with Elison on #35 before a real PR.
 * Must stay on the GitHub Pages host that `yarn check:extension` allows.
 * For local testing, set WXT_SCHEDULE_URL in apps/extension/.env.local (never committed).
 */
export const DEFAULT_SCHEDULE_URL = 'https://cis3296-f26-applebaum-nguyen.github.io/stopspoiling/schedule.json';

export const SCHEDULE_URL: string = import.meta.env.WXT_SCHEDULE_URL || DEFAULT_SCHEDULE_URL;

export const REFRESH_ALARM = 'schedule-refresh';
/** REQ-3.2: refresh every three hours. */
export const REFRESH_PERIOD_MINUTES = 180;
const TIMEOUT_MS = 15_000;

export type RefreshResult = { ok: true; games: number } | { ok: false; error: string };

/**
 * Downloads, validates and saves the schedule.
 * On any failure the last good schedule stays (NFR-6) and the error is saved for the popup.
 * Never throws.
 */
export async function refreshSchedule(
  fetchFn: typeof fetch = fetch,
  url: string = SCHEDULE_URL,
  now: () => Date = () => new Date(),
): Promise<RefreshResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    // No cookies, no referrer: the request carries nothing about the user (NFR-3).
    const response = await fetchFn(url, {
      cache: 'no-cache',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Schedule download failed (HTTP ${response.status})`);
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      throw new Error('Schedule file is not valid JSON');
    }
    const schedule = await saveSchedule(body, now());
    return { ok: true, games: schedule.games.length };
  } catch (error) {
    const message =
      error instanceof Error && error.name === 'AbortError'
        ? 'Schedule download timed out'
        : error instanceof Error
          ? error.message
          : String(error);
    await saveRefreshError(message);
    return { ok: false, error: message };
  } finally {
    clearTimeout(timer);
  }
}

// ---- popup ↔ worker message ----

export const REFRESH_MESSAGE = { type: 'stopspoiling:refresh-schedule' } as const;

export function isRefreshMessage(message: unknown): boolean {
  return (
    typeof message === 'object' &&
    message !== null &&
    (message as { type?: unknown }).type === REFRESH_MESSAGE.type
  );
}

/** Makes sure the three-hour alarm exists. Safe to call on every worker start. */
export async function ensureRefreshAlarm(): Promise<void> {
  const existing = await browser.alarms.get(REFRESH_ALARM);
  if (!existing || existing.periodInMinutes !== REFRESH_PERIOD_MINUTES) {
    await browser.alarms.create(REFRESH_ALARM, {
      delayInMinutes: REFRESH_PERIOD_MINUTES,
      periodInMinutes: REFRESH_PERIOD_MINUTES,
    });
  }
}
