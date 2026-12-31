import AsyncStorage from "@react-native-async-storage/async-storage";
import type { DailyOverview, DigestReportJson, Manifest, ReportId } from "./types";

export const DEFAULT_DATA_BASE_URL =
  "https://raw.githubusercontent.com/1WorldCapture/agents-radar/master";

export const DATA_SOURCE_PRESETS = [
  {
    label: "GitHub Raw (master)",
    url: "https://raw.githubusercontent.com/1WorldCapture/agents-radar/master",
  },
  {
    label: "GitHub Pages",
    url: "https://1worldcapture.github.io/agents-radar",
  },
  {
    label: "Local Dev (localhost:8080)",
    url: "http://localhost:8080",
  },
];

const CACHE_PREFIX = "ar_cache_v1:";

const FETCH_TIMEOUT_MS = 8000;

export interface FetchResult<T> {
  data: T;
  fromCache: boolean;
}

/** Called with the network copy when it arrives after a cached copy was returned. */
export type OnFresh<T> = (data: T) => void;

async function fetchFresh<T>(url: string, cacheKey: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { headers: { Accept: "application/json" }, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status} (${url.split("/").slice(-2).join("/")})`);
    const text = await res.text();
    const data = JSON.parse(text) as T;
    await AsyncStorage.setItem(cacheKey, text).catch(() => {});
    return data;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Returns the cached copy at once when there is one and refreshes it in the
 * background, calling onFresh only if the network copy differs. Without a
 * cached copy, or with forceRefresh, waits for the network and falls back to
 * the cache if that fails.
 */
async function fetchJsonWithCache<T>(
  baseUrl: string,
  relPath: string,
  forceRefresh = false,
  onFresh?: OnFresh<T>,
): Promise<FetchResult<T>> {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const url = `${cleanBase}/${relPath.replace(/^\/+/, "")}`;
  const cacheKey = `${CACHE_PREFIX}${url}`;
  const cached = await AsyncStorage.getItem(cacheKey).catch(() => null);

  if (cached && !forceRefresh) {
    void fetchFresh<T>(url, cacheKey)
      .then((fresh) => {
        if (onFresh && JSON.stringify(fresh) !== JSON.stringify(JSON.parse(cached))) onFresh(fresh);
      })
      .catch(() => {});
    return { data: JSON.parse(cached) as T, fromCache: true };
  }

  try {
    return { data: await fetchFresh<T>(url, cacheKey), fromCache: false };
  } catch (err) {
    if (cached) return { data: JSON.parse(cached) as T, fromCache: true };
    throw err;
  }
}

export function fetchManifest(
  baseUrl: string,
  forceRefresh = false,
  onFresh?: OnFresh<Manifest>,
): Promise<FetchResult<Manifest>> {
  return fetchJsonWithCache<Manifest>(baseUrl, "manifest.json", forceRefresh, onFresh);
}

export function fetchOverview(
  baseUrl: string,
  date: string,
  forceRefresh = false,
  onFresh?: OnFresh<DailyOverview>,
): Promise<FetchResult<DailyOverview>> {
  return fetchJsonWithCache<DailyOverview>(baseUrl, `digests/${date}/overview.json`, forceRefresh, onFresh);
}

export function fetchReport(
  baseUrl: string,
  date: string,
  reportId: ReportId,
  forceRefresh = false,
  onFresh?: OnFresh<DigestReportJson>,
): Promise<FetchResult<DigestReportJson>> {
  return fetchJsonWithCache<DigestReportJson>(
    baseUrl,
    `digests/${date}/${reportId}.json`,
    forceRefresh,
    onFresh,
  );
}

export async function clearOfflineCache(): Promise<void> {
  const keys = await AsyncStorage.getAllKeys();
  const cacheKeys = keys.filter((k) => k.startsWith(CACHE_PREFIX));
  if (cacheKeys.length > 0) {
    await AsyncStorage.multiRemove(cacheKeys);
  }
}
