import { useCallback, useMemo, useState } from 'react';
import { dailyLogsApi } from '../../api/dailyLogs';
import type { DailyLog, DailyLogUpsert } from '../../types';

export function useDailyLogs() {
  const [dailyLogs, setDailyLogs] = useState<DailyLog[]>([]);

  const dailyLogsMap = useMemo(
    () => new Map(dailyLogs.map((log) => [log.log_date, log])),
    [dailyLogs],
  );

  const upsertDailyLog = useCallback(
    async (logDate: string, data: DailyLogUpsert) => {
      const saved = await dailyLogsApi.upsert(logDate, data);
      setDailyLogs((prev) => {
        const exists = prev.some((l) => l.log_date === logDate);
        if (exists) {
          return prev.map((l) => (l.log_date === logDate ? saved : l));
        }
        return [saved, ...prev];
      });
      return saved;
    },
    [],
  );

  const deleteDailyLog = useCallback(async (logDate: string) => {
    await dailyLogsApi.delete(logDate);
    setDailyLogs((prev) => prev.filter((l) => l.log_date !== logDate));
  }, []);

  return {
    dailyLogs,
    setDailyLogs,
    dailyLogsMap,
    upsertDailyLog,
    deleteDailyLog,
  };
}
