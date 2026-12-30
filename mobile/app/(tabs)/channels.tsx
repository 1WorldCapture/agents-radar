import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useApp } from "../../src/context/AppContext";
import { pickText, REPORT_META, UI_STRINGS } from "../../src/i18n";

export default function ChannelsScreen() {
  const router = useRouter();
  const { lang, palette, manifest, selectedDate, isRead } = useApp();
  const s = UI_STRINGS[lang];

  const entry = manifest?.dates.find((d) => d.date === selectedDate) ?? manifest?.dates[0];

  if (!entry) {
    return (
      <View style={[styles.center, { backgroundColor: palette.bg, padding: 24 }]}>
        <Text style={{ color: palette.muted, fontSize: 14, textAlign: "center" }}>
          {s.emptyManifest}
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.bg }}
      contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 36 }}
    >
      <Text style={{ color: palette.muted, fontSize: 12, fontWeight: "700", marginBottom: 4 }}>
        📅 {entry.date} · {entry.reports.length} {lang === "zh" ? "个可用频道" : "channels"}
      </Text>

      {entry.reports.map((id) => {
        const meta = REPORT_META[id];
        const read = isRead(entry.date, id);
        return (
          <Pressable
            key={id}
            onPress={() => router.push(`/report/${entry.date}/${id}`)}
            style={({ pressed }) => [
              styles.row,
              {
                backgroundColor: palette.bgCard,
                borderColor: palette.border,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <Text style={{ fontSize: 24 }}>{meta?.icon ?? "📄"}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: palette.text, fontSize: 15.5, fontWeight: "700" }}>
                {meta ? meta[lang] : id}
              </Text>
              {meta ? (
                <Text style={{ color: palette.muted, fontSize: 12.5, marginTop: 2 }} numberOfLines={2}>
                  {pickText(meta.desc, lang)}
                </Text>
              ) : null}
            </View>
            <View
              style={[
                styles.dot,
                { backgroundColor: read ? palette.green : palette.accent },
              ]}
            />
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 15,
    borderRadius: 14,
    borderWidth: 1,
  },
  dot: { width: 8, height: 8, borderRadius: 99 },
});
