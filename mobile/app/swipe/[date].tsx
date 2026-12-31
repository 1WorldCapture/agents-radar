import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useApp } from "../../src/context/AppContext";
import { formatMetricsList } from "../../src/format";
import { pickText, REPORT_META, UI_STRINGS } from "../../src/i18n";
import { buildDeck, type DeckItem } from "../../src/signals";
import { useDay } from "../../src/useDay";

const SWIPE_DISTANCE = 110;

export default function SwipeScreen() {
  const params = useLocalSearchParams<{ date: string; start?: string }>();
  const date = Array.isArray(params.date) ? params.date[0]! : params.date;
  const start = Array.isArray(params.start) ? params.start[0] : params.start;
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { lang, palette, subscribedChannels, seenItems, markSeen, isBookmarked, toggleBookmark } = useApp();
  const s = UI_STRINGS[lang];

  const { reports, reportsLoading } = useDay(date);
  const deck = useMemo(
    () => buildDeck(date, reports, subscribedChannels),
    [date, reports, subscribedChannels],
  );

  // Position in the deck; null until the deck has loaded and a start card is chosen.
  const [index, setIndex] = useState<number | null>(null);
  useEffect(() => {
    if (index !== null || reportsLoading || deck.length === 0) return;
    const fromParam = start ? deck.findIndex((d) => d.key === start) : -1;
    const firstUnseen = deck.findIndex((d) => !seenItems.includes(d.key));
    setIndex(fromParam >= 0 ? fromParam : firstUnseen >= 0 ? firstUnseen : deck.length);
  }, [deck, index, reportsLoading, seenItems, start]);

  const current: DeckItem | undefined = index !== null ? deck[index] : undefined;
  const seenCount = deck.filter((d) => seenItems.includes(d.key)).length;
  const savedCount = deck.filter((d) => isBookmarked(d.item.url)).length;

  const save = (d: DeckItem) => {
    if (!isBookmarked(d.item.url)) {
      toggleBookmark({
        url: d.item.url,
        discussionUrl: d.item.discussionUrl,
        title: d.item.title,
        summary: d.item.summary,
        source: d.reportId,
        date,
      });
    }
  };

  // Swipe gesture: left skips, right saves. Buttons run the same actions.
  const dx = useRef(new Animated.Value(0)).current;
  const act = useRef<(kind: "skip" | "save") => void>(() => {});
  act.current = (kind) => {
    if (!current || index === null) return;
    markSeen(current.key);
    if (kind === "save") save(current);
    Animated.timing(dx, {
      toValue: kind === "save" ? width : -width,
      duration: 180,
      useNativeDriver: true,
    }).start(() => {
      dx.setValue(0);
      setIndex(index + 1);
    });
  };
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderMove: (_, g) => dx.setValue(g.dx),
      onPanResponderRelease: (_, g) => {
        if (g.dx > SWIPE_DISTANCE) act.current("save");
        else if (g.dx < -SWIPE_DISTANCE) act.current("skip");
        else Animated.spring(dx, { toValue: 0, useNativeDriver: true }).start();
      },
      onPanResponderTerminate: () => Animated.spring(dx, { toValue: 0, useNativeDriver: true }).start(),
    }),
  ).current;

  const open = (d: DeckItem) => {
    markSeen(d.key);
    void WebBrowser.openBrowserAsync(d.item.url);
  };

  const header = <Stack.Screen options={{ title: `⚡ ${s.swipeTitle}` }} />;

  if (index === null) {
    return (
      <View style={[styles.center, { backgroundColor: palette.bg, padding: 24 }]}>
        {header}
        {reportsLoading ? (
          <ActivityIndicator color={palette.accent} size="large" />
        ) : (
          <Text style={{ color: palette.muted, fontSize: 14 }}>{s.noPicks}</Text>
        )}
      </View>
    );
  }

  if (!current) {
    return (
      <View style={[styles.center, { backgroundColor: palette.bg, padding: 24, gap: 8 }]}>
        {header}
        <Text style={{ fontSize: 44 }}>🎉</Text>
        <Text style={{ color: palette.text, fontSize: 18, fontWeight: "800" }}>
          {s.swipeDone.replace("{n}", String(deck.length))}
        </Text>
        <Text style={{ color: palette.muted, fontSize: 13 }}>
          {s.savedCount.replace("{n}", String(savedCount))}
        </Text>
        <View style={{ flexDirection: "row", gap: 10, marginTop: 16 }}>
          <Pressable
            onPress={() => setIndex(0)}
            style={[
              styles.btn,
              { backgroundColor: palette.bgCard, borderColor: palette.border, paddingHorizontal: 20 },
            ]}
          >
            <Text style={{ color: palette.text, fontWeight: "700" }}>{s.again}</Text>
          </Pressable>
          <Pressable
            onPress={() => router.back()}
            style={[
              styles.btn,
              { backgroundColor: palette.accentBg, borderColor: palette.accentBorder, paddingHorizontal: 20 },
            ]}
          >
            <Text style={{ color: palette.accent, fontWeight: "700" }}>{s.backHome}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const { item } = current;
  const meta = REPORT_META[current.reportId];
  const saved = isBookmarked(item.url);
  const rotate = dx.interpolate({ inputRange: [-width, 0, width], outputRange: ["-8deg", "0deg", "8deg"] });

  return (
    <View style={{ flex: 1, backgroundColor: palette.bg, padding: 16, gap: 12 }}>
      {header}

      {/* Progress */}
      <View>
        <View style={styles.rowBetween}>
          <Pressable onPress={() => setIndex(Math.max(0, index - 1))} disabled={index === 0} hitSlop={10}>
            <Text
              style={{
                color: index === 0 ? "transparent" : palette.muted,
                fontSize: 12.5,
                fontWeight: "600",
              }}
            >
              ‹ {s.prev}
            </Text>
          </Pressable>
          <Text style={{ color: palette.muted, fontSize: 12.5, fontVariant: ["tabular-nums"] }}>
            {index + 1} / {deck.length} · {s.seen} {seenCount}
          </Text>
        </View>
        <View style={[styles.track, { backgroundColor: palette.bgCardAlt }]}>
          <View
            style={[
              styles.fill,
              { width: `${((index + 1) / deck.length) * 100}%`, backgroundColor: palette.accent },
            ]}
          />
        </View>
      </View>

      {/* Card, sized to its text; the space below it pushes the actions to the bottom */}
      <View style={{ flex: 1 }}>
        <Animated.View
          {...pan.panHandlers}
          style={[
            styles.card,
            {
              backgroundColor: palette.bgCard,
              borderColor: palette.accentBorder,
              transform: [{ translateX: dx }, { rotate }],
            },
          ]}
        >
          <Text style={{ color: palette.muted, fontSize: 12.5 }} numberOfLines={1}>
            {meta?.icon} {meta ? meta[lang] : current.reportId} · {pickText(item.categoryLabel, lang)}
          </Text>
          <Pressable onPress={() => open(current)}>
            <Text
              style={{ color: palette.text, fontSize: 22, fontWeight: "800", lineHeight: 30 }}
              numberOfLines={4}
            >
              {pickText(item.title, lang)}
            </Text>
          </Pressable>
          {formatMetricsList(item.metrics).length > 0 ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {formatMetricsList(item.metrics).map((m) => (
                <View key={m} style={[styles.pill, { backgroundColor: palette.accentBg }]}>
                  <Text style={{ color: palette.accent, fontSize: 11.5, fontWeight: "700" }}>{m}</Text>
                </View>
              ))}
            </View>
          ) : null}
          {pickText(item.featuredReason, lang) ? (
            <View style={{ backgroundColor: palette.accentBg, borderRadius: 10, padding: 10 }}>
              <Text style={{ color: palette.accent, fontSize: 13.5, lineHeight: 20 }}>
                {s.why}
                {lang === "zh" ? "：" : ": "}
                {pickText(item.featuredReason, lang)}
              </Text>
            </View>
          ) : null}
          <Text style={{ color: palette.textSecondary, fontSize: 14.5, lineHeight: 22 }} numberOfLines={9}>
            {pickText(item.summary, lang)}
          </Text>
        </Animated.View>
      </View>

      <Text style={{ color: palette.muted, fontSize: 11.5, textAlign: "center" }}>{s.swipeHint}</Text>

      {/* Actions */}
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Pressable
          onPress={() => act.current("skip")}
          style={({ pressed }) => [
            styles.action,
            {
              backgroundColor: palette.bgCard,
              borderColor: palette.border,
              transform: [{ scale: pressed ? 0.97 : 1 }],
            },
          ]}
        >
          <Text style={{ color: palette.text, fontSize: 15, fontWeight: "700" }}>✕ {s.skip}</Text>
        </Pressable>
        <Pressable
          onPress={() => act.current("save")}
          style={({ pressed }) => [
            styles.action,
            {
              backgroundColor: palette.accentBg,
              borderColor: palette.accentBorder,
              transform: [{ scale: pressed ? 0.97 : 1 }],
            },
          ]}
        >
          <Text style={{ color: palette.accent, fontSize: 15, fontWeight: "700" }}>
            {saved ? `★ ${s.saved}` : `☆ ${s.save}`}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => open(current)}
          style={({ pressed }) => [
            styles.action,
            {
              backgroundColor: palette.bgCard,
              borderColor: palette.border,
              transform: [{ scale: pressed ? 0.97 : 1 }],
            },
          ]}
        >
          <Text style={{ color: palette.link, fontSize: 15, fontWeight: "700" }}>↗ {s.openLink}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  track: { height: 5, borderRadius: 99, marginTop: 8, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 99 },
  card: { borderRadius: 18, borderWidth: 1, padding: 18, gap: 12 },
  pill: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 99 },
  btn: { paddingVertical: 10, borderRadius: 10, borderWidth: 1 },
  action: {
    flex: 1,
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
