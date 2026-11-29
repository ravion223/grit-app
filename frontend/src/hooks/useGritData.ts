import { useCallback, useEffect, useRef, useState } from 'react';
import { categoriesApi } from '../api/categories';
import {
  clearStoredSecretKey,
  getStoredSecretKey,
  isUnauthorizedError,
  setStoredSecretKey,
  subscribeUnauthorized,
} from '../api/client';
import { dailyLogsApi } from '../api/dailyLogs';
import { sessionsApi } from '../api/sessions';
import {
  getApiErrorMessage,
  SESSIONS_LIMIT,
  STALE_AFTER_MS,
} from './grit-data/sessionUtils';
import { useCategories } from './grit-data/useCategories';
import { useDailyLogs } from './grit-data/useDailyLogs';
import { useSessions } from './grit-data/useSessions';

export function useGritData() {
  const [isLocked, setIsLocked] = useState<boolean>(
    () => !getStoredSecretKey(),
  );
  const [loading, setLoading] = useState<boolean>(() =>
    Boolean(getStoredSecretKey()),
  );
  const [error, setError] = useState<string | null>(null);

  const lastFetchedAtRef = useRef(0);
  const inFlightLoadRef = useRef<Promise<void> | null>(null);

  const {
    sessions,
    setSessions,
    activeSession,
    setActiveSession,
    mutationSeqRef,
    startOrSwitchSession,
    stopActiveSession,
    updateSession,
    deleteSession,
    handleCategoryArchived,
  } = useSessions({ setError });

  const {
    categories,
    setCategories,
    activeCategories,
    createCategory,
    updateCategory,
    archiveCategory,
  } = useCategories({ onCategoryArchived: handleCategoryArchived });

  const {
    dailyLogs,
    setDailyLogs,
    dailyLogsMap,
    upsertDailyLog,
    deleteDailyLog,
  } = useDailyLogs();

  const loadAllData = useCallback(
    async (sessionLimit = SESSIONS_LIMIT) => {
      if (inFlightLoadRef.current) {
        return inFlightLoadRef.current;
      }

      const request = (async () => {
        const seqBefore = mutationSeqRef.current;
        const [catsData, sessionsData, activeData, logsData] =
          await Promise.all([
            categoriesApi.getAll(),
            sessionsApi.getAll({ limit: sessionLimit }),
            sessionsApi.getActive(),
            dailyLogsApi.getAll(),
          ]);
        if (seqBefore !== mutationSeqRef.current) return;

        setCategories(catsData);
        setSessions(sessionsData);
        setActiveSession(activeData);
        setDailyLogs(logsData);
        lastFetchedAtRef.current = Date.now();
      })();

      inFlightLoadRef.current = request;
      try {
        await request;
      } finally {
        inFlightLoadRef.current = null;
      }
    },
    [
      mutationSeqRef,
      setActiveSession,
      setCategories,
      setDailyLogs,
      setSessions,
    ],
  );

  const refresh = useCallback(async () => {
    setError(null);
    try {
      await loadAllData(SESSIONS_LIMIT);
      setIsLocked(false);
    } catch (err) {
      if (isUnauthorizedError(err)) {
        setIsLocked(true);
        return;
      }
      setError(
        getApiErrorMessage(err, 'Unable to connect to the Grit API server.'),
      );
    }
  }, [loadAllData]);

  const unlock = useCallback(
    async (secretKey: string) => {
      const trimmed = secretKey.trim();
      if (!trimmed) {
        throw new Error('Please enter your access key.');
      }
      setStoredSecretKey(trimmed);
      setLoading(true);
      try {
        await loadAllData(SESSIONS_LIMIT);
        setIsLocked(false);
        setError(null);
      } catch (err) {
        if (isUnauthorizedError(err)) {
          clearStoredSecretKey();
          setIsLocked(true);
          throw new Error('Invalid access key.', { cause: err });
        }
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [loadAllData],
  );

  useEffect(() => {
    const unsubscribe = subscribeUnauthorized(() => {
      lastFetchedAtRef.current = 0;
      setIsLocked(true);
      setError(null);
    });

    if (!getStoredSecretKey()) {
      return unsubscribe;
    }

    let cancelled = false;
    (async () => {
      try {
        await loadAllData(SESSIONS_LIMIT);
        if (!cancelled) {
          setIsLocked(false);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          if (isUnauthorizedError(err)) {
            setIsLocked(true);
          } else {
            setError(
              getApiErrorMessage(
                err,
                'Unable to connect to the Grit API server.',
              ),
            );
          }
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [loadAllData]);

  useEffect(() => {
    if (isLocked) return;

    const revalidateIfStale = () => {
      // Stale data check
      if (Date.now() - lastFetchedAtRef.current < STALE_AFTER_MS) return;
      void refresh();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        revalidateIfStale();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', revalidateIfStale);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', revalidateIfStale);
    };
  }, [isLocked, refresh]);

  return {
    categories,
    activeCategories,
    sessions,
    dailyLogs,
    dailyLogsMap,
    activeSession,
    isLocked,
    loading,
    error,
    setError,
    refresh,
    unlock,
    startOrSwitchSession,
    stopActiveSession,
    createCategory,
    updateCategory,
    archiveCategory,
    updateSession,
    deleteSession,
    upsertDailyLog,
    deleteDailyLog,
  };
}
