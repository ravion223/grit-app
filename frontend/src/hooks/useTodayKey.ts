import { useEffect, useState } from 'react';
import { getDayKey } from '../utils/time';

/**
 * Returns the current local YYYY-MM-DD key and updates automatically
 * when local midnight passes or when the tab becomes visible on a new day.
 */
export function useTodayKey(): string {
  const [todayKey, setTodayKey] = useState<string>(() => getDayKey());

  useEffect(() => {
    const syncToday = () => {
      const next = getDayKey();
      setTodayKey((prev) => (prev === next ? prev : next));
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        syncToday();
      }
    };

    const now = new Date();
    const nextMidnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
      0,
      0,
      1,
      0,
    );
    const msUntilMidnight = Math.max(
      1000,
      nextMidnight.getTime() - now.getTime(),
    );

    const timerId = window.setTimeout(syncToday, msUntilMidnight);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', syncToday);

    return () => {
      window.clearTimeout(timerId);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', syncToday);
    };
  }, [todayKey]);

  return todayKey;
}
