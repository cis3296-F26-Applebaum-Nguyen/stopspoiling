import { useEffect, useState } from 'react';
import { formatGameTime } from '@/lib/format-time';
import {
  getLastSuccessfulRefreshAt,
  lastRefreshErrorItem,
  lastSuccessfulRefreshAtItem,
} from '@/lib/extension-storage';
import { REFRESH_MESSAGE, type RefreshResult } from '@/lib/schedule-refresh';

type ButtonState = 'idle' | 'loading' | 'done' | 'failed';

/**
 * Schedule status and the Refresh button (#27, REQ-3.3).
 * The popup never downloads: it asks the background worker, which saves the
 * result to storage, and this component shows what storage says.
 */
export default function RefreshStatus() {
  const [lastRefreshAt, setLastRefreshAt] = useState<string | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [state, setState] = useState<ButtonState>('idle');

  useEffect(() => {
    let active = true;
    void Promise.all([getLastSuccessfulRefreshAt(), lastRefreshErrorItem.getValue()]).then(([at, error]) => {
      if (!active) return;
      setLastRefreshAt(at);
      setLastError(error);
    });
    const unwatchAt = lastSuccessfulRefreshAtItem.watch(() => {
      void getLastSuccessfulRefreshAt().then((at) => active && setLastRefreshAt(at));
    });
    const unwatchError = lastRefreshErrorItem.watch((error) => active && setLastError(error));
    return () => {
      active = false;
      unwatchAt();
      unwatchError();
    };
  }, []);

  async function refresh() {
    setState('loading');
    try {
      const result = (await browser.runtime.sendMessage(REFRESH_MESSAGE)) as RefreshResult | undefined;
      setState(result?.ok ? 'done' : 'failed');
    } catch {
      setState('failed');
    }
  }

  return (
    <section className="refresh" aria-label="Schedule">
      <p className="refresh-when">
        {lastRefreshAt
          ? `Schedule updated ${formatGameTime(lastRefreshAt, new Date())}`
          : 'Schedule not downloaded yet'}
      </p>
      {lastError && (
        <p className="refresh-error" role="alert">
          Last refresh failed: {lastError}
          {lastRefreshAt ? '. Using the last good schedule.' : ''}
        </p>
      )}
      <button
        type="button"
        className="button button-small"
        onClick={() => void refresh()}
        disabled={state === 'loading'}
        aria-busy={state === 'loading'}
      >
        {state === 'loading' ? 'Refreshing…' : 'Refresh'}
      </button>
      <span className="refresh-state" role="status">
        {state === 'done' ? 'Up to date' : state === 'failed' ? 'Refresh failed' : ''}
      </span>
    </section>
  );
}
