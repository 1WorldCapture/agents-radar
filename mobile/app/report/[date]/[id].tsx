import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { fetchReport } from "../../../src/api";
import { useApp } from "../../../src/context/AppContext";
import { pickText, REPORT_META, UI_STRINGS } from "../../../src/i18n";
import type {
  DigestReportJson,
  ListingMetrics,
  ListingReportJson,
  RepoGroupReportJson,
  ReportId,
} from "../../../src/types";

export default function ReportDetailScreen() {
  const params = useLocalSearchParams<{ date: string; id: string }>();
  const date = Array.isArray(params.date) ? params.date[0] : params.date;
  const reportId = (Array.isArray(params.id) ? params.id[0] : params.id) as ReportId;

  const { lang, setLang, palette, baseUrl, markRead, isBookmarked, toggleBookmark } = useApp();
  const s = UI_STRINGS[lang];
  const meta = REPORT_META[reportId];

  const [report, setReport] = useState<DigestReportJson | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Interactive view filters
  const [activeRepoTab, setActiveRepoTab] = useState<string>("comparison");
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [onlyFeatured, setOnlyFeatured] = useState<boolean>(false);
  const [query, setQuery] = useState<string>("");

  const load = useCallback(
    async (force = false) => {
      if (!date || !reportId) return;
      if (!force) setLoading(true);
      setError(null);
      try {
        const res = await fetchReport(baseUrl, date, reportId, force);
        setReport(res.data);
        markRead(date, reportId);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setLoading(false);
      }
    },
    [baseUrl, date, reportId, markRead],
  );

  useEffect(() => {
    setActiveRepoTab("comparison");
    setActiveCategory("all");
    setOnlyFeatured(false);
    setQuery("");
    void load(false);
  }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  }, [load]);

  const openUrl = (url: string) => {
    void WebBrowser.openBrowserAsync(url);
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: meta ? `${meta.icon} ${meta[lang]}` : reportId,
          headerRight: () => (
            <Pressable
              onPress={() => setLang(lang === "zh" ? "en" : "zh")}
              style={{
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
          ),
        }}
      />

      {loading && !report ? (
        <View style={[styles.center, { backgroundColor: palette.bg }]}>
          <ActivityIndicator color={palette.accent} size="large" />
        </View>
      ) : error && !report ? (
        <View style={[styles.center, { backgroundColor: palette.bg, padding: 24 }]}>
          <Text style={{ fontSize: 34, marginBottom: 8 }}>⚠️</Text>
          <Text style={{ color: palette.text, fontSize: 15, fontWeight: "700" }}>{s.loadError}</Text>
          <Text style={{ color: palette.muted, fontSize: 13, marginTop: 4, textAlign: "center" }}>
            {error}
          </Text>
          <Pressable
            onPress={() => void load(true)}
            style={[styles.chip, { marginTop: 14, backgroundColor: palette.accentBg, borderColor: palette.accent }]}
          >
            <Text style={{ color: palette.accent, fontWeight: "700" }}>{s.retry}</Text>
          </Pressable>
        </View>
      ) : report ? (
        <ScrollView
          style={{ flex: 1, backgroundColor: palette.bg }}
          contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={palette.accent} />
          }
        >
          {/* Header & TL;DR */}
          <Text style={{ color: palette.muted, fontSize: 12, fontWeight: "600" }}>
            📅 {report.date}
          </Text>
          <Text style={{ color: palette.text, fontSize: 22, fontWeight: "800", marginTop: 4, lineHeight: 30 }}>
            {pickText(report.title, lang)}
          </Text>

          <View
            style={[
              styles.tldrBox,
              {
                backgroundColor: palette.bgCard,
                borderColor: palette.border,
                borderLeftColor: palette.accent,
              },
            ]}
          >
            <Text style={{ color: palette.text, fontSize: 14.5, lineHeight: 22 }}>
              {pickText(report.tldr, lang)}
            </Text>
          </View>

          {report.highlights.length > 0 ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
              {report.highlights.map((hl, idx) => (
                <View
                  key={idx}
                  style={[styles.hlChip, { backgroundColor: palette.bgCardAlt, borderColor: palette.border }]}
                >
                  <Text style={{ color: palette.textSecondary, fontSize: 12 }}>
                    ⚡ {pickText(hl, lang)}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          {report.kind === "repo" ? (
            <RepoReportView
              report={report}
              activeTab={activeRepoTab}
              setActiveTab={setActiveRepoTab}
              openUrl={openUrl}
            />
          ) : (
            <ListingReportView
              report={report}
              activeCategory={activeCategory}
              setActiveCategory={setActiveCategory}
              onlyFeatured={onlyFeatured}
              setOnlyFeatured={setOnlyFeatured}
              query={query}
              setQuery={setQuery}
              openUrl={openUrl}
              isBookmarked={isBookmarked}
              toggleBookmark={toggleBookmark}
            />
          )}
        </ScrollView>
      ) : null}
    </>
  );
}

function RepoReportView({
  report,
  activeTab,
  setActiveTab,
  openUrl,
}: {
  report: RepoGroupReportJson;
  activeTab: string;
  setActiveTab: (id: string) => void;
  openUrl: (url: string) => void;
}) {
  const { lang, palette } = useApp();
  const s = UI_STRINGS[lang];
  const selectedRepo = report.repos.find((r) => r.id === activeTab);

  return (
    <View style={{ marginTop: 18 }}>
      {/* Segmented Repo Tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 16 }}>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Pressable
            onPress={() => setActiveTab("comparison")}
            style={[
              styles.chip,
              {
                backgroundColor: activeTab === "comparison" ? palette.accentBg : palette.bgCard,
                borderColor: activeTab === "comparison" ? palette.accent : palette.border,
              },
            ]}
          >
            <Text
              style={{
                color: activeTab === "comparison" ? palette.accent : palette.textSecondary,
                fontWeight: "700",
                fontSize: 13,
              }}
            >
              🔍 {s.comparison}
            </Text>
          </Pressable>
          {report.repos.map((r) => {
            const active = activeTab === r.id;
            const total = r.stats.issues + r.stats.prs + r.stats.releases + r.stats.discussions;
            return (
              <Pressable
                key={r.id}
                onPress={() => setActiveTab(r.id)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? palette.accentBg : palette.bgCard,
                    borderColor: active ? palette.accent : palette.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active ? palette.accent : palette.textSecondary,
                    fontWeight: active ? "700" : "600",
                    fontSize: 13,
                  }}
                >
                  {r.name} · {total}
                  {r.stats.releases > 0 ? " ●" : ""}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      {activeTab === "comparison" ? (
        <View style={{ gap: 12 }}>
          <View style={[styles.card, { backgroundColor: palette.bgCardAlt, borderColor: palette.border }]}>
            <Text style={[styles.secHead, { color: palette.accent }]}>{s.overview}</Text>
            <Text style={{ color: palette.textSecondary, fontSize: 14, lineHeight: 22 }}>
              {pickText(report.comparison.overview, lang)}
            </Text>
          </View>

          {report.comparison.sharedThemes.length > 0 ? (
            <>
              <Text style={[styles.groupTitle, { color: palette.text }]}>🧭 {s.sharedThemes}</Text>
              {report.comparison.sharedThemes.map((th, idx) => (
                <View key={idx} style={[styles.card, { backgroundColor: palette.bgCard, borderColor: palette.border }]}>
                  <Text style={{ color: palette.text, fontSize: 15, fontWeight: "700" }}>
                    {pickText(th.topic, lang)}
                  </Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginVertical: 6 }}>
                    {th.repos.map((rn) => (
                      <View
                        key={rn}
                        style={[styles.badge, { backgroundColor: palette.accentBg, borderColor: palette.accentBorder }]}
                      >
                        <Text style={{ color: palette.accent, fontSize: 11, fontWeight: "600" }}>{rn}</Text>
                      </View>
                    ))}
                  </View>
                  <Text style={{ color: palette.textSecondary, fontSize: 13.5, lineHeight: 20 }}>
                    {pickText(th.detail, lang)}
                  </Text>
                </View>
              ))}
            </>
          ) : null}

          {report.comparison.differentiation.length > 0 ? (
            <>
              <Text style={[styles.groupTitle, { color: palette.text }]}>⚖️ {s.differentiation}</Text>
              {report.comparison.differentiation.map((d, idx) => (
                <View key={idx} style={[styles.card, { backgroundColor: palette.bgCard, borderColor: palette.border }]}>
                  <Text style={{ color: palette.text, fontSize: 14.5, fontWeight: "700", marginBottom: 4 }}>
                    {pickText(d.aspect, lang)}
                  </Text>
                  <Text style={{ color: palette.textSecondary, fontSize: 13.5, lineHeight: 20 }}>
                    {pickText(d.analysis, lang)}
                  </Text>
                </View>
              ))}
            </>
          ) : null}

          {report.comparison.trendSignals.length > 0 ? (
            <>
              <Text style={[styles.groupTitle, { color: palette.text }]}>📈 {s.trendSignals}</Text>
              {report.comparison.trendSignals.map((sig, idx) => (
                <View key={idx} style={[styles.card, { backgroundColor: palette.bgCard, borderColor: palette.border }]}>
                  <Text style={{ color: palette.accent, fontSize: 14.5, fontWeight: "700", marginBottom: 4 }}>
                    {pickText(sig.title, lang)}
                  </Text>
                  <Text style={{ color: palette.textSecondary, fontSize: 13.5, lineHeight: 20 }}>
                    {pickText(sig.detail, lang)}
                  </Text>
                </View>
              ))}
            </>
          ) : null}

          {pickText(report.comparison.conclusion, lang) ? (
            <View style={[styles.card, { backgroundColor: palette.bgCardAlt, borderColor: palette.border }]}>
              <Text style={[styles.secHead, { color: palette.accent }]}>💡 {s.conclusion}</Text>
              <Text style={{ color: palette.textSecondary, fontSize: 14, lineHeight: 22 }}>
                {pickText(report.comparison.conclusion, lang)}
              </Text>
            </View>
          ) : null}
        </View>
      ) : selectedRepo ? (
        <View style={{ gap: 12 }}>
          <View style={[styles.card, { backgroundColor: palette.bgCard, borderColor: palette.border }]}>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: palette.text, fontSize: 17, fontWeight: "800" }}>
                  {selectedRepo.name}
                </Text>
                <Text style={{ color: palette.muted, fontSize: 12, marginTop: 2 }}>
                  {selectedRepo.repo}
                </Text>
              </View>
              <Pressable
                onPress={() => openUrl(selectedRepo.url)}
                style={[styles.badge, { backgroundColor: palette.bgCardAlt, borderColor: palette.border }]}
              >
                <Text style={{ color: palette.link, fontSize: 12, fontWeight: "700" }}>GitHub ↗</Text>
              </Pressable>
            </View>

            <Text style={{ color: palette.textSecondary, fontSize: 14, lineHeight: 21, marginTop: 10 }}>
              {pickText(selectedRepo.tldr, lang)}
            </Text>

            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
              <StatTile label="Issues" value={selectedRepo.stats.issues} />
              <StatTile label="PRs" value={selectedRepo.stats.prs} />
              <StatTile
                label="Releases"
                value={selectedRepo.stats.releases}
                accent={selectedRepo.stats.releases > 0}
              />
              {selectedRepo.stats.discussions > 0 ? (
                <StatTile label="Discussions" value={selectedRepo.stats.discussions} />
              ) : null}
            </View>
          </View>

          {selectedRepo.sections.map((sec, idx) => (
            <View key={idx} style={[styles.card, { backgroundColor: palette.bgCard, borderColor: palette.border }]}>
              <Text style={[styles.secHead, { color: palette.accent }]}>{pickText(sec.title, lang)}</Text>
              <Text style={{ color: palette.textSecondary, fontSize: 14, lineHeight: 22 }}>
                {pickText(sec.body, lang)}
              </Text>
            </View>
          ))}

          {selectedRepo.releases.length > 0 ? (
            <>
              <Text style={[styles.groupTitle, { color: palette.text }]}>🚀 {s.releases}</Text>
              {selectedRepo.releases.map((rel) => (
                <Pressable
                  key={rel.tag}
                  onPress={() => openUrl(rel.url)}
                  style={[styles.card, { backgroundColor: palette.bgCard, borderColor: palette.border }]}
                >
                  <Text style={{ color: palette.green, fontSize: 14, fontWeight: "700" }}>
                    {rel.tag} · {rel.name}
                  </Text>
                  <Text style={{ color: palette.muted, fontSize: 11.5, marginTop: 3 }}>
                    {rel.publishedAt}
                  </Text>
                </Pressable>
              ))}
            </>
          ) : null}

          {selectedRepo.hotIssues.length > 0 ? (
            <>
              <Text style={[styles.groupTitle, { color: palette.text }]}>
                🔥 {s.hotIssues} ({selectedRepo.hotIssues.length})
              </Text>
              {selectedRepo.hotIssues.map((issue) => (
                <Pressable
                  key={issue.number}
                  onPress={() => openUrl(issue.url)}
                  style={[styles.card, { backgroundColor: palette.bgCard, borderColor: palette.border }]}
                >
                  <Text style={{ color: palette.text, fontSize: 14, fontWeight: "600", lineHeight: 20 }}>
                    #{issue.number} {issue.title}
                  </Text>
                  <Text style={{ color: palette.muted, fontSize: 11.5, marginTop: 4 }}>
                    @{issue.author} · 💬 {issue.comments}
                    {issue.reactions ? ` · 👍 ${issue.reactions}` : ""} · {issue.state}
                  </Text>
                </Pressable>
              ))}
            </>
          ) : null}

          {selectedRepo.keyPrs.length > 0 ? (
            <>
              <Text style={[styles.groupTitle, { color: palette.text }]}>
                🔀 {s.keyPrs} ({selectedRepo.keyPrs.length})
              </Text>
              {selectedRepo.keyPrs.map((pr) => (
                <Pressable
                  key={pr.number}
                  onPress={() => openUrl(pr.url)}
                  style={[styles.card, { backgroundColor: palette.bgCard, borderColor: palette.border }]}
                >
                  <Text style={{ color: palette.text, fontSize: 14, fontWeight: "600", lineHeight: 20 }}>
                    #{pr.number} {pr.title}
                  </Text>
                  <Text style={{ color: palette.muted, fontSize: 11.5, marginTop: 4 }}>
                    @{pr.author}
                    {typeof pr.comments === "number" ? ` · 💬 ${pr.comments}` : ""} · {pr.state}
                  </Text>
                </Pressable>
              ))}
            </>
          ) : null}

          {selectedRepo.discussions.length > 0 ? (
            <>
              <Text style={[styles.groupTitle, { color: palette.text }]}>
                💬 {s.discussions} ({selectedRepo.discussions.length})
              </Text>
              {selectedRepo.discussions.map((d) => (
                <Pressable
                  key={d.number}
                  onPress={() => openUrl(d.url)}
                  style={[styles.card, { backgroundColor: palette.bgCard, borderColor: palette.border }]}
                >
                  <Text style={{ color: palette.text, fontSize: 14, fontWeight: "600", lineHeight: 20 }}>
                    #{d.number} {d.title}
                  </Text>
                  <Text style={{ color: palette.muted, fontSize: 11.5, marginTop: 4 }}>
                    [{d.category}] @{d.author} · ▲ {d.upvotes} · 💬 {d.comments}
                  </Text>
                </Pressable>
              ))}
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function StatTile({ label, value, accent = false }: { label: string; value: number; accent?: boolean }) {
  const { palette } = useApp();
  return (
    <View
      style={{
        backgroundColor: palette.bgCardAlt,
        borderColor: palette.border,
        borderWidth: 1,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 8,
        minWidth: 74,
      }}
    >
      <Text style={{ color: accent ? palette.green : palette.text, fontSize: 16, fontWeight: "800" }}>
        {value}
      </Text>
      <Text style={{ color: palette.muted, fontSize: 11 }}>{label}</Text>
    </View>
  );
}

function formatMetricsList(m: ListingMetrics): string[] {
  const chips: string[] = [];
  if (m.starsToday != null && m.starsToday > 0) chips.push(`+${m.starsToday.toLocaleString()} ★ today`);
  if (m.stars != null) chips.push(`★ ${m.stars.toLocaleString()}`);
  if (m.points != null) chips.push(`▲ ${m.points}`);
  if (m.votes != null) chips.push(`▲ ${m.votes} votes`);
  if (m.likes != null) chips.push(`♥ ${m.likes.toLocaleString()}`);
  if (m.downloads != null) chips.push(`↓ ${m.downloads.toLocaleString()}`);
  if (m.reactions != null) chips.push(`♥ ${m.reactions}`);
  if (m.comments != null) chips.push(`💬 ${m.comments}`);
  if (m.readingTimeMinutes != null) chips.push(`${m.readingTimeMinutes} min`);
  return chips;
}

function ListingReportView({
  report,
  activeCategory,
  setActiveCategory,
  onlyFeatured,
  setOnlyFeatured,
  query,
  setQuery,
  openUrl,
  isBookmarked,
  toggleBookmark,
}: {
  report: ListingReportJson;
  activeCategory: string;
  setActiveCategory: (c: string) => void;
  onlyFeatured: boolean;
  setOnlyFeatured: (v: boolean) => void;
  query: string;
  setQuery: (q: string) => void;
  openUrl: (url: string) => void;
  isBookmarked: (url: string) => boolean;
  toggleBookmark: (item: {
    url: string;
    discussionUrl?: string;
    title: { zh: string; en: string };
    summary: { zh: string; en: string };
    source: ReportId;
    date: string;
  }) => void;
}) {
  const { lang, palette } = useApp();
  const s = UI_STRINGS[lang];
  const featuredCount = report.items.filter((i) => i.featured).length;
  const q = query.trim().toLowerCase();

  const filtered = report.items.filter((item) => {
    if (onlyFeatured && !item.featured) return false;
    if (!onlyFeatured && activeCategory !== "all" && item.category !== activeCategory) return false;
    if (q) {
      const hay = [
        pickText(item.title, lang),
        item.originalTitle,
        pickText(item.summary, lang),
        ...item.tags,
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return (
    <View style={{ marginTop: 16 }}>
      {pickText(report.insights.body, lang) ? (
        <View style={[styles.card, { backgroundColor: palette.bgCardAlt, borderColor: palette.border, marginBottom: 14 }]}>
          <Text style={[styles.secHead, { color: palette.accent }]}>
            ✨ {pickText(report.insights.title, lang)}
          </Text>
          <Text style={{ color: palette.textSecondary, fontSize: 13.5, lineHeight: 21 }}>
            {pickText(report.insights.body, lang)}
          </Text>
        </View>
      ) : null}

      {/* In-report Search */}
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder={s.searchHint}
        placeholderTextColor={palette.muted}
        style={[
          styles.searchInput,
          { backgroundColor: palette.bgCard, borderColor: palette.border, color: palette.text },
        ]}
      />

      {/* Category Filter Pills */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 12 }}>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Pressable
            onPress={() => {
              setActiveCategory("all");
              setOnlyFeatured(false);
            }}
            style={[
              styles.chip,
              {
                backgroundColor: activeCategory === "all" && !onlyFeatured ? palette.accentBg : palette.bgCard,
                borderColor: activeCategory === "all" && !onlyFeatured ? palette.accent : palette.border,
              },
            ]}
          >
            <Text
              style={{
                color: activeCategory === "all" && !onlyFeatured ? palette.accent : palette.textSecondary,
                fontSize: 12.5,
                fontWeight: "700",
              }}
            >
              {s.all} ({report.items.length})
            </Text>
          </Pressable>

          {featuredCount > 0 ? (
            <Pressable
              onPress={() => {
                setOnlyFeatured(!onlyFeatured);
                setActiveCategory("all");
              }}
              style={[
                styles.chip,
                {
                  backgroundColor: onlyFeatured ? palette.accentBg : palette.bgCard,
                  borderColor: onlyFeatured ? palette.accent : palette.border,
                },
              ]}
            >
              <Text
                style={{
                  color: onlyFeatured ? palette.accent : palette.textSecondary,
                  fontSize: 12.5,
                  fontWeight: "700",
                }}
              >
                ⭐ {s.featured} ({featuredCount})
              </Text>
            </Pressable>
          ) : null}

          {report.categories.map((cat) => {
            const active = !onlyFeatured && activeCategory === cat.id;
            return (
              <Pressable
                key={cat.id}
                onPress={() => {
                  setActiveCategory(cat.id);
                  setOnlyFeatured(false);
                }}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? palette.accentBg : palette.bgCard,
                    borderColor: active ? palette.accent : palette.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active ? palette.accent : palette.textSecondary,
                    fontSize: 12.5,
                    fontWeight: active ? "700" : "600",
                  }}
                >
                  {pickText(cat.label, lang)} ({cat.count})
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      {/* Cards */}
      <View style={{ gap: 12 }}>
        {filtered.map((item) => {
          const saved = isBookmarked(item.url);
          const metrics = formatMetricsList(item.metrics);
          return (
            <View
              key={item.id}
              style={[
                styles.card,
                {
                  backgroundColor: palette.bgCard,
                  borderColor: item.featured ? palette.accentBorder : palette.border,
                },
              ]}
            >
              <View style={styles.rowBetween}>
                <View style={[styles.badge, { backgroundColor: palette.purpleBg, borderColor: "transparent" }]}>
                  <Text style={{ color: palette.purple, fontSize: 11, fontWeight: "700" }}>
                    {pickText(item.categoryLabel, lang)}
                  </Text>
                </View>
                <Pressable
                  onPress={() =>
                    toggleBookmark({
                      url: item.url,
                      discussionUrl: item.discussionUrl,
                      title: item.title,
                      summary: item.summary,
                      source: report.id,
                      date: report.date,
                    })
                  }
                  style={[
                    styles.badge,
                    {
                      backgroundColor: saved ? palette.accentBg : palette.bgCardAlt,
                      borderColor: saved ? palette.accent : palette.border,
                    },
                  ]}
                >
                  <Text style={{ color: saved ? palette.accent : palette.muted, fontSize: 11, fontWeight: "700" }}>
                    {saved ? `★ ${s.saved}` : `☆ ${s.save}`}
                  </Text>
                </Pressable>
              </View>

              <Pressable onPress={() => openUrl(item.url)} style={{ marginTop: 8 }}>
                <Text style={{ color: palette.text, fontSize: 16, fontWeight: "700", lineHeight: 23 }}>
                  {pickText(item.title, lang)}
                </Text>
                {item.originalTitle && item.originalTitle !== pickText(item.title, lang) ? (
                  <Text style={{ color: palette.muted, fontSize: 11.5, marginTop: 2 }}>
                    {item.originalTitle}
                  </Text>
                ) : null}
              </Pressable>

              {item.featured && pickText(item.featuredReason, lang) ? (
                <View
                  style={{
                    marginTop: 8,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 8,
                    backgroundColor: palette.accentBg,
                  }}
                >
                  <Text style={{ color: palette.accent, fontSize: 12.5, lineHeight: 18 }}>
                    ⭐ {pickText(item.featuredReason, lang)}
                  </Text>
                </View>
              ) : null}

              {pickText(item.summary, lang) ? (
                <Text style={{ color: palette.textSecondary, fontSize: 14, lineHeight: 21, marginTop: 8 }}>
                  {pickText(item.summary, lang)}
                </Text>
              ) : null}

              {/* Metrics & Tags */}
              {metrics.length > 0 || item.language ? (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
                  {metrics.map((m) => (
                    <View
                      key={m}
                      style={[styles.badge, { backgroundColor: palette.bgCardAlt, borderColor: palette.border }]}
                    >
                      <Text style={{ color: palette.muted, fontSize: 11, fontWeight: "600" }}>{m}</Text>
                    </View>
                  ))}
                  {item.language ? (
                    <View
                      style={[styles.badge, { backgroundColor: palette.bgCardAlt, borderColor: palette.border }]}
                    >
                      <Text style={{ color: palette.muted, fontSize: 11 }}>{item.language}</Text>
                    </View>
                  ) : null}
                </View>
              ) : null}

              {/* Actions */}
              <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                <Pressable
                  onPress={() => openUrl(item.url)}
                  style={[styles.badge, { backgroundColor: palette.bgCardAlt, borderColor: palette.border }]}
                >
                  <Text style={{ color: palette.link, fontSize: 12, fontWeight: "700" }}>{s.openLink} ↗</Text>
                </Pressable>
                {item.discussionUrl ? (
                  <Pressable
                    onPress={() => openUrl(item.discussionUrl!)}
                    style={[styles.badge, { backgroundColor: palette.bgCardAlt, borderColor: palette.border }]}
                  >
                    <Text style={{ color: palette.textSecondary, fontSize: 12, fontWeight: "600" }}>
                      {s.discuss} ↗
                    </Text>
                  </Pressable>
                ) : null}
                {item.pdfUrl ? (
                  <Pressable
                    onPress={() => openUrl(item.pdfUrl!)}
                    style={[styles.badge, { backgroundColor: palette.bgCardAlt, borderColor: palette.border }]}
                  >
                    <Text style={{ color: palette.textSecondary, fontSize: 12, fontWeight: "600" }}>
                      {s.pdf} ↗
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  tldrBox: {
    marginTop: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderLeftWidth: 3,
  },
  hlChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, borderWidth: 1 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 99, borderWidth: 1 },
  card: { padding: 15, borderRadius: 14, borderWidth: 1 },
  secHead: { fontSize: 14, fontWeight: "800", marginBottom: 6 },
  groupTitle: { fontSize: 15, fontWeight: "800", marginTop: 6 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  badge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8, borderWidth: 1 },
  searchInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
  },
});
