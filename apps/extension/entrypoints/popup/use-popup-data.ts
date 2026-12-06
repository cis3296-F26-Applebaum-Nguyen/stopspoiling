import { useEffect, useState } from 'react';
import { DEFAULT_SETTINGS, makeSampleSchedule, type Schedule, type Settings } from '@stopspoiling/shared';
import {
  getCachedSchedule,
  getSettings,
  getWatchedGameIds,
  scheduleItem,
  watchedGameIdsItem,
  watchSettings,
} from '@/lib/extension-storage';

export interface PopupData {
  loading: boolean;
  settings: Settings;
  favoriteTeamIds: string[];
  watchedGameIds: string[];
  schedule: Schedule | null;
  usingSample: boolean;
  now: Date;
}

/**
 * Loads everything the popup needs from Chrome storage and keeps it up to date.
 * The popup never downloads the schedule itself. The background worker does (#27).
 */
export function usePopupData(useSampleWhenEmpty: boolean): PopupData {
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<Settings>({ ...DEFAULT_SETTINGS });
  const [watchedGameIds, setWatchedGameIds] = useState<string[]>([]);
  const [cached, setCached] = useState<Schedule | null>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let active = true;

    async function load() {
      const [saved, watched, schedule] = await Promise.all([
        getSettings(),
        getWatchedGameIds(),
        getCachedSchedule(),
      ]);
      if (!active) return;
      setSettings(saved);
      setWatchedGameIds(watched);
      setCached(schedule);
      setLoading(false);
    }
    void load();

    // Update the screen when storage changes (here, in another popup, or from the worker).
    const unwatchSettings = watchSettings((value) => active && setSettings(value));
    const unwatchWatched = watchedGameIdsItem.watch(() => {
      void getWatchedGameIds().then((ids) => active && setWatchedGameIds(ids));
    });
    const unwatchSchedule = scheduleItem.watch(() => {
      void getCachedSchedule().then((schedule) => active && setCached(schedule));
    });

    // Move "now" forward every minute so labels like "Today" and "Blurred" stay right.
    const timer = setInterval(() => setNow(new Date()), 60_000);

    return () => {
      active = false;
      unwatchSettings();
      unwatchWatched();
      unwatchSchedule();
      clearInterval(timer);
    };
  }, []);

  const usingSample = cached === null && useSampleWhenEmpty;
  const schedule = cached ?? (usingSample ? makeSampleSchedule(now) : null);

  return {
    loading,
    settings,
    favoriteTeamIds: settings.favoriteTeamIds,
    watchedGameIds,
    schedule,
    usingSample,
    now,
  };
}
