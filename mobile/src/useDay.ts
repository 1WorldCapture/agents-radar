import { useCallback, useEffect, useRef, useState } from "react";
import { fetchOverview, fetchReport } from "./api";
import { useApp } from "./context/AppContext";
import type { DayReports } from "./signals";
import type { DailyOverview, DigestReportJson, ReportId } from "./types";

/**
 * Loads one day's overview and every report listed for it in the manifest,
 * cache first. Loading all reports up front makes the top picks possible and
 * keeps the whole day readable offline.
 */
export function useDay(date: string | null) {
  const { baseUrl, manifest } = useApp();
  const reportIds = manifest?.dates.find((d) => d.date === date)?.reports ?? [];
  const idsKey = reportIds.join(",");

  const [overview, setOverview] = useState<DailyOverview | null>(null);
  const [reports, setReports] = useState<DayReports>({});
  const [loading, setLoading] = useState(false);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** True when a pull-to-refresh failed and the screen still shows cached data. */
  const [offline, setOffline] = useState(false);
  const current = useRef(date);

  const load = useCallback(
    async (force = false) => {
      if (!date) return;
      const stillCurrent = () => current.current === date;
      const setReport = (id: ReportId) => (data: DigestReportJson) => {
        if (stillCurrent()) setReports((prev) => ({ ...prev, [id]: data }));
      };

      setLoading(true);
      setReportsLoading(true);
      setError(null);

      const overviewTask = fetchOverview(baseUrl, date, force, (fresh) => {
        if (stillCurrent()) setOverview(fresh);
      })
        .then((res) => {
          if (!stillCurrent()) return;
          setOverview(res.data);
          if (force) setOffline(res.fromCache);
        })
        .catch((err: unknown) => {
          if (!stillCurrent()) return;
          setOverview(null);
          setError(err instanceof Error ? err.message : String(err));
        })
        .finally(() => {
          if (stillCurrent()) setLoading(false);
        });

      const ids = idsKey ? (idsKey.split(",") as ReportId[]) : [];
      const reportTasks = Promise.allSettled(
        ids.map((id) =>
          fetchReport(baseUrl, date, id, force, setReport(id)).then((res) => setReport(id)(res.data)),
        ),
      ).finally(() => {
        if (stillCurrent()) setReportsLoading(false);
      });

      await Promise.all([overviewTask, reportTasks]);
    },
    [baseUrl, date, idsKey],
  );

  useEffect(() => {
    current.current = date;
    setOverview(null);
    setReports({});
    setOffline(false);
  }, [date]);

  useEffect(() => {
    void load(false);
  }, [load]);

  return { overview, reports, loading, reportsLoading, error, offline, reload: load };
}
