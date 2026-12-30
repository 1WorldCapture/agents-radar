import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { useApp } from "../../src/context/AppContext";
import { pickText, REPORT_META, UI_STRINGS } from "../../src/i18n";

export default function BookmarksScreen() {
  const { lang, palette, bookmarks, toggleBookmark, clearBookmarks } = useApp();
  const s = UI_STRINGS[lang];

  if (bookmarks.length === 0) {
    return (
      <View style={[styles.center, { backgroundColor: palette.bg, padding: 28 }]}>
        <Text style={{ fontSize: 38, marginBottom: 12 }}>☆</Text>
        <Text style={{ color: palette.muted, fontSize: 14, textAlign: "center", lineHeight: 22 }}>
          {s.bookmarksEmpty}
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.bg }}
      contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 36 }}
    >
      <View style={styles.rowBetween}>
        <Text style={{ color: palette.muted, fontSize: 12.5, fontWeight: "700" }}>
          ★ {bookmarks.length} {s.items}
        </Text>
        <Pressable
          onPress={clearBookmarks}
          style={[styles.btn, { backgroundColor: palette.bgCard, borderColor: palette.border }]}
        >
          <Text style={{ color: palette.muted, fontSize: 12, fontWeight: "600" }}>
            {s.clearBookmarks}
          </Text>
        </Pressable>
      </View>

      {bookmarks.map((bm) => {
        const meta = REPORT_META[bm.source];
        return (
          <Pressable
            key={bm.url}
            onPress={() => void WebBrowser.openBrowserAsync(bm.url)}
            style={[styles.card, { backgroundColor: palette.bgCard, borderColor: palette.border }]}
          >
            <View style={styles.rowBetween}>
              <Text style={{ color: palette.muted, fontSize: 11.5, fontWeight: "600" }}>
                {meta?.icon ?? "📄"} {meta ? meta[lang] : bm.source} · {bm.date}
              </Text>
              <Pressable
                onPress={() => toggleBookmark(bm)}
                style={[styles.btn, { backgroundColor: palette.accentBg, borderColor: palette.accentBorder }]}
              >
                <Text style={{ color: palette.accent, fontSize: 11, fontWeight: "700" }}>
                  ★ {s.saved}
                </Text>
              </Pressable>
            </View>

            <Text style={{ color: palette.text, fontSize: 15.5, fontWeight: "700", marginTop: 8, lineHeight: 22 }}>
              {pickText(bm.title, lang)}
            </Text>

            {pickText(bm.summary, lang) ? (
              <Text style={{ color: palette.textSecondary, fontSize: 13.5, marginTop: 6, lineHeight: 20 }}>
                {pickText(bm.summary, lang)}
              </Text>
            ) : null}

            <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
              <Pressable
                onPress={() => void WebBrowser.openBrowserAsync(bm.url)}
                style={[styles.btn, { backgroundColor: palette.bgCardAlt, borderColor: palette.border }]}
              >
                <Text style={{ color: palette.link, fontSize: 12, fontWeight: "600" }}>{s.openLink} ↗</Text>
              </Pressable>
              {bm.discussionUrl ? (
                <Pressable
                  onPress={() => void WebBrowser.openBrowserAsync(bm.discussionUrl!)}
                  style={[styles.btn, { backgroundColor: palette.bgCardAlt, borderColor: palette.border }]}
                >
                  <Text style={{ color: palette.textSecondary, fontSize: 12, fontWeight: "600" }}>
                    {s.discuss} ↗
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  card: { padding: 15, borderRadius: 14, borderWidth: 1 },
  btn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, borderWidth: 1 },
});
