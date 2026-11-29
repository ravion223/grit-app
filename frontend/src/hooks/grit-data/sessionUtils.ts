import type { TimeSession } from '../../types';
import { parseBackendDate } from '../../utils/time';

export const SESSIONS_LIMIT = 2000;
export const STALE_AFTER_MS = 60_000;

export function getApiErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

export function finishSessionLocally(
  session: TimeSession,
  endTimeIso: string,
  note?: string,
): TimeSession {
  const startMs = parseBackendDate(session.start_time).getTime();
  const endMs = Date.parse(endTimeIso);
  const durationSeconds = Math.max(0, Math.floor((endMs - startMs) / 1000));

  return {
    ...session,
    end_time: endTimeIso,
    duration_seconds: durationSeconds,
    note: note?.trim() ? note.trim() : session.note,
  };
}

export function upsertSession(
  list: TimeSession[],
  item: TimeSession,
  replaceId = item.id,
): TimeSession[] {
  const exists = list.some((s) => s.id === replaceId);
  return exists
    ? list.map((s) => (s.id === replaceId ? item : s))
    : [item, ...list];
}
