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
  site: string | null;
  /** False when no schedule is loaded: then nothing is blurred, so never say "Active" (NFR-7). */
  hasSchedule: boolean;
  boardActive?: boolean;
}

/**
 * Active/Paused label, "Pause on this site", "Pause everywhere" (#29, REQ-5.1, REQ-5.2)
 * and the spoiler-window setting (REQ-1.5).
 * Pausing only changes the pause fields: teams, window and watched games stay.
 */
export default function ProtectionControls({ settings, hasSchedule, site, boardActive = false }: Props) {
  const paused = isPaused(settings, site ?? undefined);
  const protecting = hasSchedule || boardActive;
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
        className={`protection-state ${paused ? 'is-paused' : protecting ? 'is-active' : 'is-off'}`}
        role="status"
      >
        <span className="protection-label">{paused ? 'Paused' : protecting ? 'Active' : 'Not protecting'}</span>
        <span className="protection-detail">
          {settings.pausedGlobally
            ? 'Scores show on every site'
            : sitePaused
              ? `scores show on ${site}`
              : boardActive
                ? 'All unwatched NBA scores'
                : hasSchedule
                ? `${settings.favoriteTeamIds.length} ${settings.favoriteTeamIds.length === 1 ? 'team' : 'teams'} selected`
                : 'No schedule'}
        </span>
      </p>

      <div className="protection-buttons">
        <button
          type="button"
          className={sitePaused && !settings.pausedGlobally ? 'button button-primary' : 'button'}
          onClick={toggleSite}
          disabled={site === null || settings.pausedGlobally}
        >
          {sitePaused ? 'Resume on this site' : 'Pause on this site'}
        </button>
        <button
          type="button"
          className={settings.pausedGlobally ? 'button button-primary' : 'button'}
          onClick={() => void updateSettings({ pausedGlobally: !settings.pausedGlobally })}
        >
          {settings.pausedGlobally ? 'Resume everywhere' : 'Pause everywhere'}
        </button>
      </div>
      {site === null && <p className="note">Open an ESPN page to pause just that site.</p>}

      <SpoilerWindowSetting hours={settings.spoilerWindowHours} />
    </section>
  );
}

/** Hostname of the active tab, if it's an ESPN page the content script runs on. */
export function useCurrentEspnTab() {
  const [tab, setTab] = useState<{ id?: number; info?: SiteInfo; checking: boolean }>({ checking: true });
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function check() {
      let id: number | undefined;
      let info: SiteInfo | undefined;
      try {
        const [currentTab] = await browser.tabs.query({ active: true, currentWindow: true });
        if (!active) return;
        id = currentTab?.id;
        if (id !== undefined) info = await browser.tabs.sendMessage(id, SITE_MESSAGE);
      } catch {
        // Pages without the content script do not answer.
      }
      if (!active) return;
      setTab({ id, info, checking: false });
      // Recheck for scoreboard date changes without discarding slow tab responses.
      timer = setTimeout(() => void check(), 2000);
    }
    void check();
    return () => { active = false; clearTimeout(timer); };
  }, []);
  return tab;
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
    <form className="window-setting" noValidate onSubmit={(event) => void handleSubmit(event)}>
      <label htmlFor="window-hours">Hide scores for</label>
      <input
        className="field window-input"
        id="window-hours"
        type="number"
        inputMode="numeric"
        min={MIN_SPOILER_WINDOW_HOURS}
        max={MAX_SPOILER_WINDOW_HOURS}
        step={1}
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          setError(null);
          setSaved(false);
        }}
        aria-describedby={error ? 'window-help window-error' : 'window-help'}
        aria-invalid={error !== null}
      />
      <span id="window-help">{draft === '1' ? 'hour' : 'hours'} after tipoff</span>
      <button type="submit" className="button button-small button-primary" disabled={draft === String(hours)}>
        Save
      </button>
      {error && (
        <p id="window-error" className="window-error" role="alert">
          {error}
        </p>
      )}
      {saved && (
        <span className="window-saved" role="status">
          Saved
        </span>
      )}
    </form>
  );
}
