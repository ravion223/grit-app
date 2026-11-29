import { useCallback, useRef, useState } from 'react';
import { sessionsApi } from '../../api/sessions';
import type { SessionUpdate, TimeSession } from '../../types';
import {
  finishSessionLocally,
  getApiErrorMessage,
  SESSIONS_LIMIT,
  upsertSession,
} from './sessionUtils';

interface UseSessionsOptions {
  setError: (msg: string | null) => void;
}

export function useSessions({ setError }: UseSessionsOptions) {
  const [sessions, setSessions] = useState<TimeSession[]>([]);
  const [activeSession, setActiveSession] = useState<TimeSession | null>(null);
  const mutationSeqRef = useRef(0);

  const startOrSwitchSession = useCallback(
    async (categoryId: number) => {
      setError(null);
      const prevActive = activeSession;
      const prevSessions = sessions;
      const reqId = ++mutationSeqRef.current;

      try {
        const nowIso = new Date().toISOString();
        const optimisticActive: TimeSession = {
          id: -Date.now(),
          category_id: categoryId,
          start_time: nowIso,
          end_time: null,
          duration_seconds: null,
          note: null,
        };

        if (prevActive) {
          setSessions((prev) =>
            upsertSession(prev, finishSessionLocally(prevActive, nowIso)),
          );
        }
        setActiveSession(optimisticActive);

        const started = await sessionsApi.start({ category_id: categoryId });
        if (reqId !== mutationSeqRef.current) return;
        setActiveSession(started);

        if (prevActive) {
          const updatedSessions = await sessionsApi.getAll({
            limit: SESSIONS_LIMIT,
          });
          if (reqId !== mutationSeqRef.current) return;
          setSessions(updatedSessions);
        }
      } catch (err) {
        if (reqId !== mutationSeqRef.current) return;
        setActiveSession(prevActive);
        setSessions(prevSessions);
        setError(getApiErrorMessage(err, 'Failed to start session'));
      }
    },
    [activeSession, sessions, setError],
  );

  const stopActiveSession = useCallback(
    async (optionalNote?: string) => {
      setError(null);
      if (!activeSession) return;
      const prevActive = activeSession;
      const prevSessions = sessions;
      const reqId = ++mutationSeqRef.current;

      try {
        const nowIso = new Date().toISOString();
        const optimisticStopped = finishSessionLocally(
          prevActive,
          nowIso,
          optionalNote,
        );
        setActiveSession(null);
        setSessions((prev) => upsertSession(prev, optimisticStopped));

        let stopped = await sessionsApi.stop();
        if (optionalNote?.trim()) {
          stopped = await sessionsApi.update(stopped.id, {
            note: optionalNote.trim(),
          });
        }
        if (reqId !== mutationSeqRef.current) return;
        setActiveSession(null);
        setSessions((prev) => upsertSession(prev, stopped, prevActive.id));
      } catch (err) {
        if (reqId !== mutationSeqRef.current) return;
        setActiveSession(prevActive);
        setSessions(prevSessions);
        setError(getApiErrorMessage(err, 'Failed to stop session'));
      }
    },
    [activeSession, sessions, setError],
  );

  const updateSession = useCallback(async (id: number, data: SessionUpdate) => {
    const updated = await sessionsApi.update(id, data);
    setSessions((prev) => prev.map((s) => (s.id === id ? updated : s)));
    return updated;
  }, []);

  const deleteSession = useCallback(async (id: number) => {
    await sessionsApi.delete(id);
    setSessions((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const handleCategoryArchived = useCallback(async (categoryId: number) => {
    setActiveSession((prev) =>
      prev?.category_id === categoryId ? null : prev,
    );
    const updatedSessions = await sessionsApi.getAll({ limit: SESSIONS_LIMIT });
    setSessions(updatedSessions);
  }, []);

  return {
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
  };
}
