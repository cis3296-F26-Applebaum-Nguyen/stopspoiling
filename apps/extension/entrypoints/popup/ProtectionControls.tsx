import { useEffect, useState, type FormEvent } from 'react';
import {
  isPaused,
  isSitePaused,
  MAX_SPOILER_WINDOW_HOURS,
  MIN_SPOILER_WINDOW_HOURS,
  type Settings,
} from '@stopspoiling/shared';
import { updateSettings } from '@/lib/extension-storage';
import { SITE_MESSAGE, type SiteInfo } from '@/lib/page-state';

interface Props {
  settings: Settings;
  /** False when no schedule is loaded: then nothing is blurred, so never say "Active" (NFR-7). */
  hasSchedule: boolean;
}

/**
 * Active/Paused label, "Pause on this site", "Pause everywhere" (#29, REQ-5.1, REQ-5.2)
 * and the spoiler-window setting (REQ-1.5).
 * Pausing only changes the pause fields: teams, window and watched games stay.
 */
export default function ProtectionControls({ settings, hasSchedule }: Props) {
  const site = useCurrentEspnSite();
  const paused = isPaused(settings, site ?? undefined);
  const sitePaused = site !== null && isSitePaused(settings, site);

  function toggleSite() {
    if (site === null) return;
    const pausedSites = sitePaused
      ? settings.pausedSites.filter((host) => host !== site && !site.endsWith(`.${host}`))
      : [...settings.pausedSites, site];
    void updateSettings({ pausedSites });
  }

  return (
    <section className="protection" aria-label="Protection">
      <p
        className={`protection-state ${paused ? 'is-paused' : hasSchedule ? 'is-active' : 'is-off'}`}
        role="status"
      >
        {paused ? 'Paused' : hasSchedule ? 'Active' : 'Not protecting'}
        <span className="protection-detail">
          {settings.pausedGlobally
            ? ' · scores show on every site'
            : sitePaused
              ? ` · scores show on ${site}`
              : ''}
        </span>
      </p>

      <div className="protection-buttons">
        <button type="button" onClick={toggleSite} disabled={site === null || settings.pausedGlobally}>
          {sitePaused ? 'Resume on this site' : 'Pause on this site'}
        </button>
        <button type="button" onClick={() => void updateSettings({ pausedGlobally: !settings.pausedGlobally })}>
          {settings.pausedGlobally ? 'Resume everywhere' : 'Pause everywhere'}
        </button>
      </div>
      {site === null && <p className="note">Open an ESPN page to pause just that site.</p>}

      <SpoilerWindowSetting hours={settings.spoilerWindowHours} />
    </section>
  );
}

/** Hostname of the active tab, if it's an ESPN page the content script runs on. */
function useCurrentEspnSite(): string | null {
  const [site, setSite] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
        if (tab?.id === undefined) return;
        const info = (await browser.tabs.sendMessage(tab.id, SITE_MESSAGE)) as SiteInfo | undefined;
        if (active && info?.hostname) setSite(info.hostname);
      } catch {
        // No content script in this tab: not an ESPN page.
      }
    })();
    return () => {
      active = false;
    };
  }, []);
  return site;
}

function SpoilerWindowSetting({ hours }: { hours: number }) {
  const [draft, setDraft] = useState(String(hours));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  // Follow changes made elsewhere (another popup, Chrome sync).
  useEffect(() => setDraft(String(hours)), [hours]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaved(false);
    try {
      await updateSettings({ spoilerWindowHours: Number(draft) });
      setError(null);
      setSaved(true);
    } catch {
      setError(`Enter a whole number of hours from ${MIN_SPOILER_WINDOW_HOURS} to ${MAX_SPOILER_WINDOW_HOURS}.`);
    }
  }

  return (
    <form className="window-setting" onSubmit={(event) => void handleSubmit(event)}>
      <label htmlFor="window-hours">Hide scores for</label>
      <input
        id="window-hours"
        type="number"
        inputMode="numeric"
        min={MIN_SPOILER_WINDOW_HOURS}
        max={MAX_SPOILER_WINDOW_HOURS}
        step={1}
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          setSaved(false);
        }}
        aria-describedby="window-help"
      />
      <span id="window-help">hours after a game starts</span>
      <button type="submit" disabled={draft === String(hours)}>
        Save
      </button>
      {error && (
        <p className="window-error" role="alert">
          {error}
        </p>
      )}
      {saved && <span role="status">Saved</span>}
    </form>
  );
}
