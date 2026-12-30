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

export interface FetchResult<T> {
  data: T;
  fromCache: boolean;
}

async function fetchJsonWithCache<T>(
  baseUrl: string,
  relPath: string,
  forceRefresh = false,
): Promise<FetchResult<T>> {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const url = `${cleanBase}/${relPath.replace(/^\/+/, "")}`;
  const cacheKey = `${CACHE_PREFIX}${url}`;

  if (!forceRefresh) {
    try {
      const cached = await AsyncStorage.getItem(cacheKey);
      if (cached) {
        // Trigger background refresh for manifest/overview silently; return fresh if network fast
        try {
          const res = await fetch(url, { headers: { Accept: "application/json" } });
          if (res.ok) {
            const fresh = (await res.json()) as T;
            await AsyncStorage.setItem(cacheKey, JSON.stringify(fresh));
            return { data: fresh, fromCache: false };
          }
        } catch {
          // Offline — fall through to cached copy
        }
        return { data: JSON.parse(cached) as T, fromCache: true };
      }
    } catch {
      // Ignore cache read failures
    }
  }

  try {
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} (${relPath})`);
    }
    const fresh = (await res.json()) as T;
    await AsyncStorage.setItem(cacheKey, JSON.stringify(fresh)).catch(() => {});
    return { data: fresh, fromCache: false };
  } catch (err) {
    // Last-resort offline fallback
    const cached = await AsyncStorage.getItem(cacheKey).catch(() => null);
    if (cached) {
      return { data: JSON.parse(cached) as T, fromCache: true };
    }
    throw err;
  }
}

export function fetchManifest(baseUrl: string, forceRefresh = false): Promise<FetchResult<Manifest>> {
  return fetchJsonWithCache<Manifest>(baseUrl, "manifest.json", forceRefresh);
}

export function fetchOverview(
  baseUrl: string,
  date: string,
  forceRefresh = false,
): Promise<FetchResult<DailyOverview>> {
  return fetchJsonWithCache<DailyOverview>(baseUrl, `digests/${date}/overview.json`, forceRefresh);
}

export function fetchReport(
  baseUrl: string,
  date: string,
  reportId: ReportId,
  forceRefresh = false,
): Promise<FetchResult<DigestReportJson>> {
  return fetchJsonWithCache<DigestReportJson>(baseUrl, `digests/${date}/${reportId}.json`, forceRefresh);
}

export async function clearOfflineCache(): Promise<void> {
  const keys = await AsyncStorage.getAllKeys();
  const cacheKeys = keys.filter((k) => k.startsWith(CACHE_PREFIX));
  if (cacheKeys.length > 0) {
    await AsyncStorage.multiRemove(cacheKeys);
  }
}
