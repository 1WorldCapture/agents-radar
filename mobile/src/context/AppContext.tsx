import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { DEFAULT_DATA_BASE_URL, fetchManifest } from "../api";
import { ALL_REPORT_IDS } from "../i18n";
import { PALETTES, type ThemePalette } from "../theme";
import type { BookmarkItem, Lang, Manifest, ReportId, ThemeMode } from "../types";

const STORAGE_KEYS = {
  lang: "ar_pref_lang",
  theme: "ar_pref_theme",
  baseUrl: "ar_pref_base_url",
  channels: "ar_pref_channels",
  bookmarks: "ar_bookmarks",
  read: "ar_read_reports",
  seen: "ar_seen_items",
};

interface AppContextValue {
  lang: Lang;
  setLang: (next: Lang) => void;
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
  palette: ThemePalette;
  baseUrl: string;
  setBaseUrl: (next: string) => void;
  subscribedChannels: ReportId[];
  toggleChannel: (id: ReportId) => void;
  bookmarks: BookmarkItem[];
  isBookmarked: (url: string) => boolean;
  toggleBookmark: (item: Omit<BookmarkItem, "savedAt">) => void;
  clearBookmarks: () => void;
  readKeys: string[];
  markRead: (date: string, reportId: ReportId) => void;
  isRead: (date: string, reportId: ReportId) => boolean;
  /** Keys of single items the reader has swiped past, as `${date}/${reportId}/${itemId}`. */
  seenItems: string[];
  markSeen: (key: string) => void;
  manifest: Manifest | null;
  selectedDate: string | null;
  setSelectedDate: (date: string) => void;
  loadingManifest: boolean;
  manifestError: string | null;
  refreshManifest: (force?: boolean) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("zh");
  const [theme, setThemeState] = useState<ThemeMode>("dark");
  const [baseUrl, setBaseUrlState] = useState<string>(DEFAULT_DATA_BASE_URL);
  const [subscribedChannels, setSubscribedChannels] = useState<ReportId[]>(ALL_REPORT_IDS);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [readKeys, setReadKeys] = useState<string[]>([]);
  const [seenItems, setSeenItems] = useState<string[]>([]);

  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [loadingManifest, setLoadingManifest] = useState<boolean>(true);
  const [manifestError, setManifestError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  // Hydrate user preferences & saved state
  useEffect(() => {
    (async () => {
      try {
        const [savedLang, savedTheme, savedUrl, savedChannels, savedBm, savedRead, savedSeen] =
          await Promise.all([
          AsyncStorage.getItem(STORAGE_KEYS.lang),
          AsyncStorage.getItem(STORAGE_KEYS.theme),
          AsyncStorage.getItem(STORAGE_KEYS.baseUrl),
          AsyncStorage.getItem(STORAGE_KEYS.channels),
          AsyncStorage.getItem(STORAGE_KEYS.bookmarks),
          AsyncStorage.getItem(STORAGE_KEYS.read),
          AsyncStorage.getItem(STORAGE_KEYS.seen),
        ]);
        if (savedLang === "zh" || savedLang === "en") setLangState(savedLang);
        if (savedTheme === "dark" || savedTheme === "light") setThemeState(savedTheme);
        if (savedUrl) setBaseUrlState(savedUrl);
        if (savedChannels) {
          const parsed = JSON.parse(savedChannels) as ReportId[];
          if (Array.isArray(parsed) && parsed.length > 0) setSubscribedChannels(parsed);
        }
        if (savedBm) {
          const parsed = JSON.parse(savedBm) as BookmarkItem[];
          if (Array.isArray(parsed)) setBookmarks(parsed);
        }
        if (savedRead) {
          const parsed = JSON.parse(savedRead) as string[];
          if (Array.isArray(parsed)) setReadKeys(parsed);
        }
        if (savedSeen) {
          const parsed = JSON.parse(savedSeen) as string[];
          if (Array.isArray(parsed)) setSeenItems(parsed);
        }
      } catch {
        // Use defaults
      } finally {
        setHydrated(true);
      }
    })();
  }, []);

  const refreshManifest = useCallback(
    async (force = false) => {
      setLoadingManifest(true);
      setManifestError(null);
      const apply = (data: Manifest) => {
        setManifest(data);
        if (data.dates.length > 0) {
          setSelectedDate((prev) =>
            prev && data.dates.some((d) => d.date === prev) ? prev : data.dates[0]!.date,
          );
        } else {
          setSelectedDate(null);
        }
      };
      try {
        const { data } = await fetchManifest(baseUrl, force, apply);
        apply(data);
      } catch (err) {
        setManifestError(err instanceof Error ? err.message : String(err));
      } finally {
        setLoadingManifest(false);
      }
    },
    [baseUrl],
  );

  useEffect(() => {
    if (hydrated) {
      void refreshManifest(false);
    }
  }, [hydrated, refreshManifest]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    void AsyncStorage.setItem(STORAGE_KEYS.lang, next);
  }, []);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
    void AsyncStorage.setItem(STORAGE_KEYS.theme, next);
  }, []);

  const setBaseUrl = useCallback((next: string) => {
    const trimmed = next.trim().replace(/\/+$/, "");
    if (!trimmed) return;
    setBaseUrlState(trimmed);
    void AsyncStorage.setItem(STORAGE_KEYS.baseUrl, trimmed);
  }, []);

  const toggleChannel = useCallback((id: ReportId) => {
    setSubscribedChannels((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((c) => c !== id) : [...prev, id];
      const safe = next.length > 0 ? next : prev;
      void AsyncStorage.setItem(STORAGE_KEYS.channels, JSON.stringify(safe));
      return safe;
    });
  }, []);

  const isBookmarked = useCallback((url: string) => bookmarks.some((b) => b.url === url), [bookmarks]);

  const toggleBookmark = useCallback((item: Omit<BookmarkItem, "savedAt">) => {
    setBookmarks((prev) => {
      const exists = prev.some((b) => b.url === item.url);
      const next = exists
        ? prev.filter((b) => b.url !== item.url)
        : [{ ...item, savedAt: new Date().toISOString() }, ...prev];
      void AsyncStorage.setItem(STORAGE_KEYS.bookmarks, JSON.stringify(next));
      return next;
    });
  }, []);

  const clearBookmarks = useCallback(() => {
    setBookmarks([]);
    void AsyncStorage.setItem(STORAGE_KEYS.bookmarks, "[]");
  }, []);

  const markRead = useCallback((date: string, reportId: ReportId) => {
    const key = `${date}/${reportId}`;
    setReadKeys((prev) => {
      if (prev.includes(key)) return prev;
      const next = [key, ...prev].slice(0, 300);
      void AsyncStorage.setItem(STORAGE_KEYS.read, JSON.stringify(next));
      return next;
    });
  }, []);

  const markSeen = useCallback((key: string) => {
    setSeenItems((prev) => {
      if (prev.includes(key)) return prev;
      const next = [key, ...prev].slice(0, 1000);
      void AsyncStorage.setItem(STORAGE_KEYS.seen, JSON.stringify(next));
      return next;
    });
  }, []);

  const isRead = useCallback(
    (date: string, reportId: ReportId) => readKeys.includes(`${date}/${reportId}`),
    [readKeys],
  );

  const palette = useMemo(() => PALETTES[theme], [theme]);

  const value = useMemo<AppContextValue>(
    () => ({
      lang,
      setLang,
      theme,
      setTheme,
      palette,
      baseUrl,
      setBaseUrl,
      subscribedChannels,
      toggleChannel,
      bookmarks,
      isBookmarked,
      toggleBookmark,
      clearBookmarks,
      readKeys,
      markRead,
      isRead,
      seenItems,
      markSeen,
      manifest,
      selectedDate,
      setSelectedDate,
      loadingManifest,
      manifestError,
      refreshManifest,
    }),
    [
      lang,
      setLang,
      theme,
      setTheme,
      palette,
      baseUrl,
      setBaseUrl,
      subscribedChannels,
      toggleChannel,
      bookmarks,
      isBookmarked,
      toggleBookmark,
      clearBookmarks,
      readKeys,
      markRead,
      isRead,
      seenItems,
      markSeen,
      manifest,
      selectedDate,
      loadingManifest,
      manifestError,
      refreshManifest,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
