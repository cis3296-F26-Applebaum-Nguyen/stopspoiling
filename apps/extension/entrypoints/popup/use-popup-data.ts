import { useEffect, useState } from 'react';
import type { Schedule } from '@/lib/schedule-types';
import {
  favoriteTeamIdsItem,
  getCachedSchedule,
  scheduleItem,
  watchedGameIdsItem,
} from '@/lib/storage';

export interface PopupData {
  loading: boolean;
  loadFailed: boolean;
  favoriteTeamIds: string[];
  watchedGameIds: string[];
  schedule: Schedule | null;
  now: Date;
}

/**
 * Loads everything the popup needs from Chrome storage and keeps it up to date.
 * The popup never downloads the schedule itself. The background worker does (#27).
 */
export function usePopupData(): PopupData {
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [favoriteTeamIds, setFavoriteTeamIds] = useState<string[]>([]);
  const [watchedGameIds, setWatchedGameIds] = useState<string[]>([]);
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let active = true;
    let revision = 0;

    async function load() {
      const current = ++revision;
      try {
        const [favorites, watched, schedule] = await Promise.all([
          favoriteTeamIdsItem.getValue(),
          watchedGameIdsItem.getValue(),
          getCachedSchedule(),
        ]);
        if (!active || current !== revision) return;
        setFavoriteTeamIds(Array.isArray(favorites) ? favorites : []);
        setWatchedGameIds(Array.isArray(watched) ? watched : []);
        setSchedule(schedule);
        setLoadFailed(false);
      } catch {
        if (active && current === revision) setLoadFailed(true);
      } finally {
        if (active && current === revision) setLoading(false);
      }
    }

    // Update the screen when storage changes (here, in another popup, or from the worker).
    const unwatchFavorites = favoriteTeamIdsItem.watch(() => void load());
    const unwatchWatched = watchedGameIdsItem.watch(() => void load());
    const unwatchSchedule = scheduleItem.watch(() => void load());
    void load();

    // Move "now" forward every minute so labels like "Today" stay accurate.
    const timer = setInterval(() => setNow(new Date()), 60_000);

    return () => {
      active = false;
      unwatchFavorites();
      unwatchWatched();
      unwatchSchedule();
      clearInterval(timer);
    };
  }, []);

  return { loading, loadFailed, favoriteTeamIds, watchedGameIds, schedule, now };
}
