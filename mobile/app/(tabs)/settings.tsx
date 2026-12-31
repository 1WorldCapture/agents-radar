import React, { useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { clearOfflineCache, DATA_SOURCE_PRESETS } from "../../src/api";
import { useApp } from "../../src/context/AppContext";
import { ALL_REPORT_IDS, APP_NAME, REPORT_META, UI_STRINGS } from "../../src/i18n";

export default function SettingsScreen() {
  const {
    lang,
    setLang,
    theme,
    setTheme,
    palette,
    baseUrl,
    setBaseUrl,
    subscribedChannels,
    toggleChannel,
    refreshManifest,
  } = useApp();
  const s = UI_STRINGS[lang];

  const [urlInput, setUrlInput] = useState(baseUrl);
  const [cacheNotice, setCacheNotice] = useState(false);

  useEffect(() => {
    setUrlInput(baseUrl);
  }, [baseUrl]);

  const handleSaveUrl = () => {
    if (!urlInput.trim()) return;
    setBaseUrl(urlInput.trim());
  };

  const handleClearCache = async () => {
    await clearOfflineCache();
    setCacheNotice(true);
    setTimeout(() => setCacheNotice(false), 2500);
    try {
      Alert.alert(APP_NAME, s.cacheCleared);
    } catch {
      // Web fallback handled by inline notice
    }
    void refreshManifest(true);
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.bg }}
      contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: 44 }}
    >
      {/* Language */}
      <View style={[styles.section, { backgroundColor: palette.bgCard, borderColor: palette.border }]}>
        <Text style={[styles.label, { color: palette.text }]}>{s.settingsLang}</Text>
        <View style={styles.segmentRow}>
          {(["zh", "en"] as const).map((code) => {
            const active = lang === code;
            return (
              <Pressable
                key={code}
                onPress={() => setLang(code)}
                style={[
                  styles.segmentBtn,
                  {
                    backgroundColor: active ? palette.accentBg : palette.bgCardAlt,
                    borderColor: active ? palette.accent : palette.border,
                  },
                ]}
              >
                <Text style={{ color: active ? palette.accent : palette.textSecondary, fontWeight: "700" }}>
                  {code === "zh" ? "中文" : "English"}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Theme */}
      <View style={[styles.section, { backgroundColor: palette.bgCard, borderColor: palette.border }]}>
        <Text style={[styles.label, { color: palette.text }]}>{s.settingsTheme}</Text>
        <View style={styles.segmentRow}>
          {(["dark", "light"] as const).map((mode) => {
            const active = theme === mode;
            return (
              <Pressable
                key={mode}
                onPress={() => setTheme(mode)}
                style={[
                  styles.segmentBtn,
                  {
                    backgroundColor: active ? palette.accentBg : palette.bgCardAlt,
                    borderColor: active ? palette.accent : palette.border,
                  },
                ]}
              >
                <Text style={{ color: active ? palette.accent : palette.textSecondary, fontWeight: "700" }}>
                  {mode === "dark" ? `🌙 ${s.dark}` : `☀️ ${s.light}`}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Data Source URL */}
      <View style={[styles.section, { backgroundColor: palette.bgCard, borderColor: palette.border }]}>
        <Text style={[styles.label, { color: palette.text }]}>{s.settingsSource}</Text>
        <TextInput
          value={urlInput}
          onChangeText={setUrlInput}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="https://..."
          placeholderTextColor={palette.muted}
          style={[
            styles.input,
            { backgroundColor: palette.bg, borderColor: palette.border, color: palette.text },
          ]}
        />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
          {DATA_SOURCE_PRESETS.map((preset) => (
            <Pressable
              key={preset.url}
              onPress={() => {
                setUrlInput(preset.url);
                setBaseUrl(preset.url);
              }}
              style={[
                styles.presetBtn,
                {
                  backgroundColor: baseUrl === preset.url ? palette.accentBg : palette.bgCardAlt,
                  borderColor: baseUrl === preset.url ? palette.accent : palette.border,
                },
              ]}
            >
              <Text
                style={{
                  color: baseUrl === preset.url ? palette.accent : palette.textSecondary,
                  fontSize: 11.5,
                  fontWeight: "600",
                }}
              >
                {preset.label}
              </Text>
            </Pressable>
          ))}
        </View>
        <Pressable
          onPress={handleSaveUrl}
          style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
        >
          <Text style={{ color: "#090B10", fontWeight: "700", fontSize: 13.5 }}>{s.applyUrl}</Text>
        </Pressable>
      </View>

      {/* Channel subscriptions */}
      <View style={[styles.section, { backgroundColor: palette.bgCard, borderColor: palette.border }]}>
        <Text style={[styles.label, { color: palette.text, marginBottom: 6 }]}>{s.settingsChannels}</Text>
        {ALL_REPORT_IDS.map((id) => {
          const meta = REPORT_META[id];
          const enabled = subscribedChannels.includes(id);
          return (
            <View
              key={id}
              style={[styles.switchRow, { borderBottomColor: palette.border }]}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                <Text style={{ fontSize: 17 }}>{meta.icon}</Text>
                <Text style={{ color: palette.text, fontSize: 14, fontWeight: "600" }}>
                  {meta[lang]}
                </Text>
              </View>
              <Switch
                value={enabled}
                onValueChange={() => toggleChannel(id)}
                trackColor={{ false: palette.bgCardAlt, true: palette.accent }}
                thumbColor="#FFFFFF"
              />
            </View>
          );
        })}
      </View>

      {/* Cache */}
      <Pressable
        onPress={() => void handleClearCache()}
        style={[
          styles.section,
          { backgroundColor: palette.bgCard, borderColor: palette.border, alignItems: "center" },
        ]}
      >
        <Text style={{ color: palette.accent, fontWeight: "700", fontSize: 14 }}>
          {cacheNotice ? `✓ ${s.cacheCleared}` : s.clearCache}
        </Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  section: { padding: 16, borderRadius: 14, borderWidth: 1 },
  label: { fontSize: 14.5, fontWeight: "700", marginBottom: 10 },
  segmentRow: { flexDirection: "row", gap: 10 },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  presetBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1 },
  primaryBtn: {
    marginTop: 12,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: "center",
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
