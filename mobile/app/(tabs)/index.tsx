import React, { useCallback, useMemo, useState } from "react";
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
import { useApp } from "../../src/context/AppContext";
import { dateLabel, formatMetricsList, isToday } from "../../src/format";
import { pickText, REPORT_META, UI_STRINGS } from "../../src/i18n";
import { buildDeck, buildSignals, channelLine, type Signal } from "../../src/signals";
import { useDay } from "../../src/useDay";

export default function TodayScreen() {
  const router = useRouter();
  const {
    lang,
    palette,
    manifest,
    selectedDate,
    setSelectedDate,
    subscribedChannels,
    loadingManifest,
    manifestError,
    refreshManifest,
    isRead,
    seenItems,
  } = useApp();
  const s = UI_STRINGS[lang];
  const { overview, reports, loading, reportsLoading, error, offline, reload } = useDay(selectedDate);
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refreshManifest(true);
    await reload(true);
    setRefreshing(false);
  }, [refreshManifest, reload]);

  const cards = useMemo(
    () => (overview?.reports ?? []).filter((r) => subscribedChannels.includes(r.id)),
    [overview, subscribedChannels],
  );
  const signals = useMemo(
    () => (selectedDate ? buildSignals(selectedDate, cards, reports, subscribedChannels) : []),
    [selectedDate, cards, reports, subscribedChannels],
  );
  const deck = useMemo(
    () => (selectedDate ? buildDeck(selectedDate, reports, subscribedChannels) : []),
    [selectedDate, reports, subscribedChannels],
  );
  const seenCount = deck.filter((d) => seenItems.includes(d.key)).length;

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
        <Text style={{ color: palette.muted, fontSize: 14, textAlign: "center" }}>{s.emptyManifest}</Text>
      </View>
    );
  }

  const openSignal = (sig: Signal) => {
    if (sig.kind === "item") {
      router.push({ pathname: "/swipe/[date]", params: { date: selectedDate, start: sig.key } });
    } else {
      router.push(`/report/${selectedDate}/${sig.reportId}`);
    }
  };

  const signalsTitle = (isToday(selectedDate) ? s.signalsTitleToday : s.signalsTitle).replace(
    "{n}",
    String(signals.length),
  );
  const allSeen = deck.length > 0 && seenCount === deck.length;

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
                  {dateLabel(d.date, lang)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      {offline ? (
        <Text style={{ color: palette.muted, fontSize: 11.5, marginBottom: 10 }}>⚡ {s.offlineHint}</Text>
      ) : null}

      {loading && !overview ? (
        <ActivityIndicator color={palette.accent} style={{ marginTop: 32 }} />
      ) : error && !overview ? (
        <View style={[styles.card, { backgroundColor: palette.bgCard, borderColor: palette.border }]}>
          <Text style={{ color: palette.muted, fontSize: 13 }}>{error}</Text>
        </View>
      ) : (
        <>
          {/* Top signals */}
          <Text style={{ color: palette.text, fontSize: 17, fontWeight: "800", marginBottom: 10 }}>
            {signalsTitle}
          </Text>
          <View
            style={[
              styles.card,
              styles.signalCard,
              { backgroundColor: palette.bgCard, borderColor: palette.accentBorder },
            ]}
          >
            {signals.map((sig, idx) => {
              const meta = REPORT_META[sig.reportId];
              const title =
                sig.kind === "item" ? pickText(sig.deck.item.title, lang) : pickText(sig.text, lang);
              const metric = sig.kind === "item" ? formatMetricsList(sig.deck.item.metrics)[0] : undefined;
              const seen =
                sig.kind === "item" ? seenItems.includes(sig.key) : isRead(selectedDate, sig.reportId);
              return (
                <Pressable
                  key={sig.key}
                  onPress={() => openSignal(sig)}
                  style={({ pressed }) => [
                    styles.signalRow,
                    {
                      borderTopColor: palette.border,
                      borderTopWidth: idx === 0 ? 0 : 1,
                      opacity: pressed ? 0.7 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.signalNum, { color: seen ? palette.muted : palette.accent }]}>
                    {idx + 1}
                  </Text>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={styles.rowBetween}>
                      <Text style={{ color: palette.muted, fontSize: 11.5, flexShrink: 1 }} numberOfLines={1}>
                        {meta?.icon} {meta ? meta[lang] : sig.reportId}
                      </Text>
                      {metric ? (
                        <View
                          style={[
                            styles.pill,
                            { backgroundColor: palette.accentBg, borderColor: "transparent" },
                          ]}
                        >
                          <Text style={{ color: palette.accent, fontSize: 10.5, fontWeight: "700" }}>
                            {metric}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text
                      style={{
                        color: seen ? palette.textSecondary : palette.text,
                        fontSize: 15,
                        fontWeight: "700",
                        lineHeight: 21,
                        marginTop: 2,
                      }}
                      numberOfLines={2}
                    >
                      {title}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
            {reportsLoading && signals.length < 5 ? (
              <ActivityIndicator color={palette.accent} style={{ marginVertical: 12 }} />
            ) : null}
          </View>

          {/* Swipe feed entry */}
          {deck.length > 0 ? (
            <Pressable
              onPress={() => router.push({ pathname: "/swipe/[date]", params: { date: selectedDate } })}
              style={({ pressed }) => [
                styles.card,
                {
                  backgroundColor: palette.bgCard,
                  borderColor: palette.border,
                  marginTop: 12,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text
                  style={{ color: allSeen ? palette.green : palette.text, fontSize: 14.5, fontWeight: "700" }}
                >
                  {allSeen
                    ? `🎉 ${s.swipeEntryDone}`
                    : `▶ ${s.swipeEntry.replace("{n}", String(deck.length))}`}
                </Text>
                <Text
                  style={{ color: allSeen ? palette.green : palette.accent, fontSize: 12, fontWeight: "700" }}
                >
                  {s.seen} {seenCount} / {deck.length}
                </Text>
              </View>
              <View style={[styles.progressTrack, { backgroundColor: palette.bgCardAlt }]}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${Math.round((seenCount / deck.length) * 100)}%`,
                      backgroundColor: allSeen ? palette.green : palette.accent,
                    },
                  ]}
                />
              </View>
            </Pressable>
          ) : null}

          {/* One line per channel */}
          <Text
            style={{ color: palette.muted, fontSize: 12, fontWeight: "700", marginTop: 20, marginBottom: 4 }}
          >
            {s.channelsAtGlance.replace("{n}", String(cards.length))}
          </Text>
          {cards.map((card) => {
            const meta = REPORT_META[card.id];
            const read = isRead(selectedDate, card.id);
            return (
              <Pressable
                key={card.id}
                onPress={() => router.push(`/report/${selectedDate}/${card.id}`)}
                style={({ pressed }) => [
                  styles.channelRow,
                  { borderTopColor: palette.border, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <Text style={{ fontSize: 18 }}>{meta?.icon ?? "📄"}</Text>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ color: palette.muted, fontSize: 11.5 }}>
                    {meta ? meta[lang] : card.id} · {card.itemCount}{" "}
                    {card.kind === "repo" ? s.repos : s.items}
                  </Text>
                  <Text
                    style={{ color: palette.textSecondary, fontSize: 14, lineHeight: 20, marginTop: 1 }}
                    numberOfLines={2}
                  >
                    {pickText(channelLine(card, signals), lang)}
                  </Text>
                </View>
                <View style={[styles.dot, { backgroundColor: read ? "transparent" : palette.accent }]} />
              </Pressable>
            );
          })}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  retryBtn: { paddingHorizontal: 18, paddingVertical: 9, borderRadius: 8, borderWidth: 1 },
  datePill: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 99, borderWidth: 1 },
  card: { padding: 16, borderRadius: 14, borderWidth: 1 },
  signalCard: { paddingVertical: 4, paddingHorizontal: 14 },
  signalRow: { flexDirection: "row", gap: 10, paddingVertical: 11 },
  signalNum: { width: 18, fontSize: 17, fontWeight: "800", fontVariant: ["tabular-nums"] },
  channelRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11, borderTopWidth: 1 },
  progressTrack: { height: 6, borderRadius: 99, marginTop: 10, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 99 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  pill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 99, borderWidth: 1 },
  dot: { width: 8, height: 8, borderRadius: 99 },
});
