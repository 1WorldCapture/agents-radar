import React from "react";
import { Pressable, Text } from "react-native";
import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useApp } from "../../src/context/AppContext";
import { APP_NAME, UI_STRINGS } from "../../src/i18n";

export default function TabsLayout() {
  const { lang, setLang, palette, bookmarks } = useApp();
  const s = UI_STRINGS[lang];

  const headerRight = () => (
    <Pressable
      onPress={() => setLang(lang === "zh" ? "en" : "zh")}
      style={{
        marginRight: 14,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 99,
        backgroundColor: palette.accentBg,
        borderWidth: 1,
        borderColor: palette.accentBorder,
      }}
    >
      <Text style={{ color: palette.accent, fontSize: 12, fontWeight: "700" }}>
        {lang === "zh" ? "中文" : "EN"}
      </Text>
    </Pressable>
  );

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: palette.bgSurface },
        headerTintColor: palette.text,
        headerShadowVisible: false,
        headerRight,
        tabBarStyle: {
          backgroundColor: palette.bgSurface,
          borderTopColor: palette.border,
          borderTopWidth: 1,
        },
        tabBarActiveTintColor: palette.accent,
        tabBarInactiveTintColor: palette.muted,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: s.tabToday,
          headerTitle: APP_NAME,
          tabBarIcon: ({ color, size }) => <Ionicons name="compass-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="channels"
        options={{
          title: s.tabChannels,
          tabBarIcon: ({ color, size }) => <Ionicons name="grid-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="bookmarks"
        options={{
          title: s.tabBookmarks,
          tabBarBadge: bookmarks.length > 0 ? bookmarks.length : undefined,
          tabBarIcon: ({ color, size }) => <Ionicons name="bookmark-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: s.tabSettings,
          tabBarIcon: ({ color, size }) => <Ionicons name="settings-outline" size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}
