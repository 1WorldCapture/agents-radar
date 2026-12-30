import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { fetchOverview } from "../../src/api";
import { useApp } from "../../src/context/AppContext";
import { pickText, REPORT_META, UI_STRINGS } from "../../src/i18n";
import type { DailyOverview, OverviewReportCard } from "../../src/types";

export default function TodayScreen() {
  const router = useRouter();
  const {
    lang,
    palette,
    baseUrl,
    manifest,
    selectedDate,
    setSelectedDate,
    subscribedChannels,
    loadingManifest,
    manifestError,
    refreshManifest,
    isRead,
  } = useApp();
  const s = UI_STRINGS[lang];

  const [overview, setOverview] = useState<DailyOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [fromCache, setFromCache] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(
    async (date: string, force = false) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchOverview(baseUrl, date, force);
        setOverview(res.data);
        setFromCache(res.fromCache);
      } catch (err) {
        setOverview(null);
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setLoading(false);
      }
    },
    [baseUrl],
  );

  useEffect(() => {
    if (selectedDate) {
      void loadOverview(selectedDate, false);
    } else {
      setOverview(null);
    }
  }, [selectedDate, loadOverview]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refreshManifest(true);
    if (selectedDate) {
      await loadOverview(selectedDate, true);
    }
    setRefreshing(false);
  }, [refreshManifest, loadOverview, selectedDate]);

  const visibleCards: OverviewReportCard[] = (overview?.reports ?? []).filter((r) =>
    subscribedChannels.includes(r.id),
  );
  const readCount = selectedDate
    ? visibleCards.filter((r) => isRead(selectedDate, r.id)).length
    : 0;
  const progressPct = visibleCards.length > 0 ? Math.round((readCount / visibleCards.length) * 100) : 0;

  if (loadingManifest && !manifest) {
    return (
      <View style={[styles.center, { backgroundColor: palette.bg }]}>
        <ActivityIndicator color={palette.accent} size="large" />
      </View>
    );
  }

  if (manifestError && !manifest) {
    return (
      <View style={[styles.center, { backgroundColor: palette.bg, padding: 24 }]}>
        <Text style={{ fontSize: 34, marginBottom: 10 }}>⚠️</Text>
        <Text style={{ color: palette.text, fontSize: 16, fontWeight: "600", marginBottom: 6 }}>
          {s.loadError}
        </Text>
        <Text style={{ color: palette.muted, fontSize: 13, textAlign: "center", marginBottom: 16 }}>
          {manifestError}
        </Text>
        <Pressable
          onPress={() => void refreshManifest(true)}
          style={[styles.retryBtn, { backgroundColor: palette.accentBg, borderColor: palette.accent }]}
        >
          <Text style={{ color: palette.accent, fontWeight: "700" }}>{s.retry}</Text>
        </Pressable>
      </View>
    );
  }

  if (!manifest?.dates.length || !selectedDate) {
    return (
      <View style={[styles.center, { backgroundColor: palette.bg, padding: 24 }]}>
        <Text style={{ fontSize: 40, marginBottom: 12 }}>📡</Text>
        <Text style={{ color: palette.muted, fontSize: 14, textAlign: "center" }}>
          {s.emptyManifest}
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.bg }}
      contentContainerStyle={{ padding: 16, paddingBottom: 36 }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={palette.accent} />
      }
    >
      {/* Date switcher */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {manifest.dates.slice(0, 14).map((d) => {
            const active = d.date === selectedDate;
            return (
              <Pressable
                key={d.date}
                onPress={() => setSelectedDate(d.date)}
                style={[
                  styles.datePill,
                  {
                    backgroundColor: active ? palette.accentBg : palette.bgCard,
                    borderColor: active ? palette.accent : palette.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active ? palette.accent : palette.textSecondary,
                    fontSize: 12,
                    fontWeight: active ? "700" : "500",
                  }}
                >
                  {d.date}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      {/* Daily Progress Card */}
      <View
        style={[
          styles.progressCard,
          { backgroundColor: palette.bgCard, borderColor: palette.border },
        ]}
      >
        <View style={styles.rowBetween}>
          <Text style={{ color: palette.text, fontSize: 14, fontWeight: "700" }}>
            {progressPct === 100 && visibleCards.length > 0 ? `🎉 ${s.allDone}` : s.todayProgress}
          </Text>
          <Text style={{ color: palette.accent, fontSize: 12, fontWeight: "700" }}>
            {readCount} / {visibleCards.length}
          </Text>
        </View>
        <View style={[styles.progressTrack, { backgroundColor: palette.bgCardAlt }]}>
          <View
            style={[
              styles.progressFill,
              {
                width: `${progressPct}%`,
                backgroundColor: progressPct === 100 ? palette.green : palette.accent,
              },
            ]}
          />
        </View>
        {fromCache ? (
          <Text style={{ color: palette.muted, fontSize: 11, marginTop: 6 }}>⚡ {s.offlineHint}</Text>
        ) : null}
      </View>

      {/* Overview Cards */}
      {loading && !overview ? (
        <ActivityIndicator color={palette.accent} style={{ marginTop: 32 }} />
      ) : error && !overview ? (
        <View style={[styles.card, { backgroundColor: palette.bgCard, borderColor: palette.border }]}>
          <Text style={{ color: palette.muted, fontSize: 13 }}>{error}</Text>
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          {visibleCards.map((card) => {
            const meta = REPORT_META[card.id];
            const read = isRead(selectedDate, card.id);
            const unit = card.kind === "repo" ? s.repos : s.items;

            return (
              <Pressable
                key={card.id}
                onPress={() => router.push(`/report/${selectedDate}/${card.id}`)}
                style={({ pressed }) => [
                  styles.card,
                  {
                    backgroundColor: palette.bgCard,
                    borderColor: read ? palette.border : palette.accentBorder,
                    opacity: pressed ? 0.88 : 1,
                  },
                ]}
              >
                <View style={styles.rowBetween}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
                    <Text style={{ fontSize: 18 }}>{meta?.icon ?? "📄"}</Text>
                    <Text
                      style={{ color: palette.text, fontSize: 16, fontWeight: "700", flexShrink: 1 }}
                      numberOfLines={1}
                    >
                      {pickText(card.title, lang)}
                    </Text>
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <View
                      style={[
                        styles.pill,
                        { backgroundColor: palette.bgCardAlt, borderColor: palette.border },
                      ]}
                    >
                      <Text style={{ color: palette.muted, fontSize: 11, fontWeight: "600" }}>
                        {card.itemCount} {unit}
                      </Text>
                    </View>
                    {read ? (
                      <View style={[styles.pill, { backgroundColor: palette.greenBg, borderColor: "transparent" }]}>
                        <Text style={{ color: palette.green, fontSize: 10, fontWeight: "700" }}>
                          ✓ {s.read}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>

                <Text style={{ color: palette.textSecondary, fontSize: 13.5, lineHeight: 20, marginTop: 8 }}>
                  {pickText(card.tldr, lang)}
                </Text>

                {card.highlights.length > 0 ? (
                  <View style={{ marginTop: 10, gap: 4 }}>
                    {card.highlights.slice(0, 4).map((hl, idx) => (
                      <Text
                        key={idx}
                        style={{ color: palette.muted, fontSize: 12.5, lineHeight: 18 }}
                        numberOfLines={2}
                      >
                        • {pickText(hl, lang)}
                      </Text>
                    ))}
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  retryBtn: { paddingHorizontal: 18, paddingVertical: 9, borderRadius: 8, borderWidth: 1 },
  datePill: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 99, borderWidth: 1 },
  progressCard: { padding: 14, borderRadius: 12, borderWidth: 1, marginBottom: 14 },
  progressTrack: { height: 6, borderRadius: 99, marginTop: 10, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 99 },
  card: { padding: 16, borderRadius: 14, borderWidth: 1 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99, borderWidth: 1 },
});
