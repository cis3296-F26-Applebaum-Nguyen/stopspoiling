import { useEffect, useState } from 'react';
import { makeSampleSchedule } from '@/lib/sample-schedule';
import type { Schedule } from '@/lib/schedule-types';
import {
  favoriteTeamIdsItem,
  getCachedSchedule,
  scheduleItem,
  watchedGameIdsItem,
} from '@/lib/storage';

export interface PopupData {
  loading: boolean;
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
  const [favoriteTeamIds, setFavoriteTeamIds] = useState<string[]>([]);
  const [watchedGameIds, setWatchedGameIds] = useState<string[]>([]);
  const [cached, setCached] = useState<Schedule | null>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let active = true;

    async function load() {
      const [favorites, watched, schedule] = await Promise.all([
        favoriteTeamIdsItem.getValue(),
        watchedGameIdsItem.getValue(),
        getCachedSchedule(),
      ]);
      if (!active) return;
      setFavoriteTeamIds(favorites);
      setWatchedGameIds(watched);
      setCached(schedule);
      setLoading(false);
    }
    void load();

    // Update the screen when storage changes (here, in another popup, or from the worker).
    const unwatchFavorites = favoriteTeamIdsItem.watch((value) => setFavoriteTeamIds(value));
    const unwatchWatched = watchedGameIdsItem.watch((value) => setWatchedGameIds(value));
    const unwatchSchedule = scheduleItem.watch(() => {
      void getCachedSchedule().then((schedule) => active && setCached(schedule));
    });

    // Move "now" forward every minute so labels like "Today" and "Blurred" stay right.
    const timer = setInterval(() => setNow(new Date()), 60_000);

    return () => {
      active = false;
      unwatchFavorites();
      unwatchWatched();
      unwatchSchedule();
      clearInterval(timer);
    };
  }, []);

  const usingSample = cached === null && useSampleWhenEmpty;
  const schedule = cached ?? (usingSample ? makeSampleSchedule(now) : null);

  return { loading, favoriteTeamIds, watchedGameIds, schedule, usingSample, now };
}
