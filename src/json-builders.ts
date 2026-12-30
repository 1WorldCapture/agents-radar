/**
 * Deterministic JSON builders & hydrators.
 *
 * Combines raw fetched data (exact URLs, metrics, PR/issue numbers, releases)
 * with LLM-generated bilingual summaries, categories, and insights.
 */

import type { RepoFetch } from "./github.ts";
import type { RawListingCandidate } from "./json-prompts.ts";
import {
  SCHEMA_VERSION,
  getCategoryLabel,
  type BilingualText,
  type ComparisonDiff,
  type ComparisonSignal,
  type ComparisonTheme,
  type DailyOverview,
  type DigestReportJson,
  type ListingCategoryCount,
  type ListingItemJson,
  type ListingReportId,
  type ListingReportJson,
  type OverviewReportCard,
  type RepoComparisonJson,
  type RepoDigestJson,
  type RepoDigestSection,
  type RepoGroupReportJson,
  type RepoReportId,
} from "./schema.ts";
import type { Lang } from "./i18n.ts";
import type { ReportHighlights } from "./prompts-data.ts";

// ---------------------------------------------------------------------------
// Defensive normalizers for LLM JSON output
// ---------------------------------------------------------------------------

export function toBilingual(raw: unknown, fallback: BilingualText = { zh: "", en: "" }): BilingualText {
  if (typeof raw === "string") {
    const s = raw.trim();
    return s ? { zh: s, en: s } : fallback;
  }
  if (raw && typeof raw === "object") {
    const rec = raw as Record<string, unknown>;
    const zh = typeof rec["zh"] === "string" ? rec["zh"].trim() : "";
    const en = typeof rec["en"] === "string" ? rec["en"].trim() : "";
    if (zh || en) {
      return { zh: zh || en, en: en || zh };
    }
  }
  return fallback;
}

export function toBilingualList(raw: unknown, max = 8): BilingualText[] {
  if (!Array.isArray(raw)) return [];
  const out: BilingualText[] = [];
  for (const item of raw) {
    const b = toBilingual(item);
    if (b.zh || b.en) out.push(b);
    if (out.length >= max) break;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Raw LLM payload shapes (partially trusted)
// ---------------------------------------------------------------------------

export interface LlmRepoPayload {
  tldr?: unknown;
  highlights?: unknown;
  sections?: Array<{ title?: unknown; body?: unknown }>;
}

export interface LlmComparisonPayload {
  tldr?: unknown;
  highlights?: unknown;
  overview?: unknown;
  sharedThemes?: Array<{ topic?: unknown; repos?: unknown; detail?: unknown }>;
  differentiation?: Array<{ aspect?: unknown; analysis?: unknown }>;
  trendSignals?: Array<{ title?: unknown; detail?: unknown }>;
  conclusion?: unknown;
}

export interface LlmListingItemPayload {
  key?: unknown;
  title?: unknown;
  category?: unknown;
  summary?: unknown;
  featured?: unknown;
  featuredReason?: unknown;
}

export interface LlmListingPayload {
  tldr?: unknown;
  highlights?: unknown;
  insights?: { title?: unknown; body?: unknown };
  items?: LlmListingItemPayload[];
}

// ---------------------------------------------------------------------------
// Repo digest & Repo group builders
// ---------------------------------------------------------------------------

const NO_ACTIVITY_TLDR: BilingualText = {
  zh: "过去 24 小时无公开活跃动态。",
  en: "No public activity in the last 24 hours.",
};

const FAILED_TLDR: BilingualText = {
  zh: "今日摘要生成失败，以下为原始活跃数据。",
  en: "Summary generation failed; raw activity metrics are preserved below.",
};

export function buildRepoDigestJson(
  fetched: RepoFetch,
  llm: LlmRepoPayload | null,
  status: "ok" | "no_activity" | "failed" = "ok",
): RepoDigestJson {
  const { cfg, issues, prs, releases, discussions } = fetched;
  const hasActivity = issues.length > 0 || prs.length > 0 || releases.length > 0 || discussions.length > 0;

  const hotIssues = [...issues]
    .sort(
      (a, b) =>
        (b.comments ?? 0) + (b.reactions?.["+1"] ?? 0) - ((a.comments ?? 0) + (a.reactions?.["+1"] ?? 0)),
    )
    .slice(0, 10)
    .map((i) => ({
      number: i.number,
      title: i.title,
      url: i.html_url,
      state: i.state,
      author: i.user?.login ?? "unknown",
      comments: i.comments ?? 0,
      ...(i.reactions?.["+1"] ? { reactions: i.reactions["+1"] } : {}),
      labels: i.labels.map((l) => l.name),
    }));

  const keyPrs = [...prs]
    .sort((a, b) => (b.comments ?? 0) - (a.comments ?? 0))
    .slice(0, 10)
    .map((p) => ({
      number: p.number,
      title: p.title,
      url: p.html_url,
      state: p.state,
      author: p.user?.login ?? "unknown",
      comments: p.comments ?? 0,
      labels: p.labels.map((l) => l.name),
    }));

  const mappedReleases = releases.slice(0, 5).map((r) => ({
    tag: r.tag_name,
    name: r.name || r.tag_name,
    url: `https://github.com/${cfg.repo}/releases/tag/${encodeURIComponent(r.tag_name)}`,
    publishedAt: r.published_at,
  }));

  const mappedDiscussions = [...discussions]
    .sort((a, b) => b.comments + b.upvotes - (a.comments + a.upvotes))
    .slice(0, 8)
    .map((d) => ({
      number: d.number,
      title: d.title,
      url: d.html_url,
      category: d.category,
      author: d.author,
      comments: d.comments,
      upvotes: d.upvotes,
      answered: d.answered,
    }));

  const fallbackTldr = status === "no_activity" ? NO_ACTIVITY_TLDR : FAILED_TLDR;
  const tldr = status === "ok" && llm ? toBilingual(llm.tldr, fallbackTldr) : fallbackTldr;
  const highlights = status === "ok" && llm ? toBilingualList(llm.highlights, 6) : [];

  const sections: RepoDigestSection[] = [];
  if (status === "ok" && Array.isArray(llm?.sections)) {
    for (const sec of llm.sections) {
      const title = toBilingual(sec?.title);
      const body = toBilingual(sec?.body);
      if ((title.zh || title.en) && (body.zh || body.en)) {
        sections.push({ title, body });
      }
    }
  }

  return {
    id: cfg.id,
    name: cfg.name,
    repo: cfg.repo,
    url: `https://github.com/${cfg.repo}`,
    stats: {
      issues: issues.length,
      prs: prs.length,
      releases: releases.length,
      discussions: discussions.length,
    },
    hasActivity,
    tldr,
    highlights,
    sections,
    releases: mappedReleases,
    hotIssues,
    keyPrs,
    discussions: mappedDiscussions,
  };
}

export function buildRepoGroupReportJson(opts: {
  id: RepoReportId;
  date: string;
  generatedAt: string;
  title: BilingualText;
  repos: RepoDigestJson[];
  llmComparison: LlmComparisonPayload | null;
}): RepoGroupReportJson {
  const c = opts.llmComparison;

  const sharedThemes: ComparisonTheme[] = [];
  if (Array.isArray(c?.sharedThemes)) {
    for (const th of c.sharedThemes) {
      const topic = toBilingual(th?.topic);
      const detail = toBilingual(th?.detail);
      const repos = Array.isArray(th?.repos)
        ? th.repos.filter((x): x is string => typeof x === "string" && x.trim().length > 0)
        : [];
      if (topic.en && detail.en) sharedThemes.push({ topic, repos, detail });
    }
  }

  const differentiation: ComparisonDiff[] = [];
  if (Array.isArray(c?.differentiation)) {
    for (const d of c.differentiation) {
      const aspect = toBilingual(d?.aspect);
      const analysis = toBilingual(d?.analysis);
      if (aspect.en && analysis.en) differentiation.push({ aspect, analysis });
    }
  }

  const trendSignals: ComparisonSignal[] = [];
  if (Array.isArray(c?.trendSignals)) {
    for (const s of c.trendSignals) {
      const title = toBilingual(s?.title);
      const detail = toBilingual(s?.detail);
      if (title.en && detail.en) trendSignals.push({ title, detail });
    }
  }

  const fallbackTldr: BilingualText = {
    zh: `覆盖 ${opts.repos.length} 个开源项目过去 24 小时的核心开发与社区动态。`,
    en: `24-hour engineering and community digest across ${opts.repos.length} tracked repositories.`,
  };

  const comparison: RepoComparisonJson = {
    overview: toBilingual(c?.overview, fallbackTldr),
    sharedThemes,
    differentiation,
    trendSignals,
    conclusion: toBilingual(c?.conclusion),
  };

  const llmHighlights = toBilingualList(c?.highlights, 6);
  const fallbackHighlights = opts.repos.flatMap((r) => r.highlights.slice(0, 1)).slice(0, 6);

  return {
    schemaVersion: SCHEMA_VERSION,
    kind: "repo",
    id: opts.id,
    date: opts.date,
    generatedAt: opts.generatedAt,
    title: opts.title,
    tldr: toBilingual(c?.tldr, comparison.overview),
    highlights: llmHighlights.length > 0 ? llmHighlights : fallbackHighlights,
    comparison,
    repos: opts.repos,
  };
}

// ---------------------------------------------------------------------------
// Listing report hydrator
// ---------------------------------------------------------------------------

export function hydrateListingReport(opts: {
  id: ListingReportId;
  date: string;
  generatedAt: string;
  title: BilingualText;
  sourceName: BilingualText;
  sourceUrl: string;
  totalFetched: number;
  candidates: RawListingCandidate[];
  llm: LlmListingPayload | null;
  defaultInsightsTitle: BilingualText;
}): ListingReportJson {
  const byKey = new Map(opts.candidates.map((c) => [c.key, c]));
  const usedKeys = new Set<string>();
  const items: ListingItemJson[] = [];

  if (Array.isArray(opts.llm?.items)) {
    for (const rawItem of opts.llm.items) {
      const key = typeof rawItem?.key === "string" ? rawItem.key.trim() : "";
      const candidate = byKey.get(key);
      if (!candidate || usedKeys.has(key)) continue;
      usedKeys.add(key);

      const category =
        typeof rawItem.category === "string" && rawItem.category.trim()
          ? rawItem.category.trim().toLowerCase()
          : "general";
      const titleFallback: BilingualText = { zh: candidate.originalTitle, en: candidate.originalTitle };
      const featured = Boolean(rawItem.featured);
      const featuredReason = featured ? toBilingual(rawItem.featuredReason) : undefined;

      items.push({
        id: candidate.key,
        source: candidate.source,
        title: toBilingual(rawItem.title, titleFallback),
        originalTitle: candidate.originalTitle,
        url: candidate.url,
        ...(candidate.discussionUrl ? { discussionUrl: candidate.discussionUrl } : {}),
        ...(candidate.pdfUrl ? { pdfUrl: candidate.pdfUrl } : {}),
        ...(candidate.author ? { author: candidate.author } : {}),
        ...(candidate.publishedAt ? { publishedAt: candidate.publishedAt } : {}),
        ...(candidate.language ? { language: candidate.language } : {}),
        category,
        categoryLabel: getCategoryLabel(category),
        tags: candidate.tags,
        metrics: candidate.metrics,
        summary: toBilingual(rawItem.summary),
        ...(featured ? { featured: true } : {}),
        ...(featuredReason && (featuredReason.zh || featuredReason.en) ? { featuredReason } : {}),
      });
    }
  }

  // Fallback if LLM returned nothing usable: preserve top raw candidates without losing links/metrics
  if (items.length === 0) {
    for (const c of opts.candidates.slice(0, 12)) {
      items.push({
        id: c.key,
        source: c.source,
        title: { zh: c.originalTitle, en: c.originalTitle },
        originalTitle: c.originalTitle,
        url: c.url,
        ...(c.discussionUrl ? { discussionUrl: c.discussionUrl } : {}),
        ...(c.pdfUrl ? { pdfUrl: c.pdfUrl } : {}),
        ...(c.author ? { author: c.author } : {}),
        ...(c.publishedAt ? { publishedAt: c.publishedAt } : {}),
        ...(c.language ? { language: c.language } : {}),
        category: "general",
        categoryLabel: getCategoryLabel("general"),
        tags: c.tags,
        metrics: c.metrics,
        summary: { zh: "", en: "" },
      });
    }
  }

  // Compute deterministic category counts
  const catCounts = new Map<string, number>();
  for (const item of items) {
    catCounts.set(item.category, (catCounts.get(item.category) ?? 0) + 1);
  }
  const categories: ListingCategoryCount[] = [...catCounts.entries()].map(([id, count]) => ({
    id,
    label: getCategoryLabel(id),
    count,
  }));

  const fallbackTldr: BilingualText = {
    zh: `今日从 ${opts.sourceName.zh} 精选 ${items.length} 条 AI 生态动态。`,
    en: `Curated ${items.length} AI ecosystem items from ${opts.sourceName.en}.`,
  };

  const highlights = toBilingualList(opts.llm?.highlights, 6);
  const fallbackHighlights = items.slice(0, 5).map((i) => i.title);

  return {
    schemaVersion: SCHEMA_VERSION,
    kind: "listing",
    id: opts.id,
    date: opts.date,
    generatedAt: opts.generatedAt,
    title: opts.title,
    sourceName: opts.sourceName,
    sourceUrl: opts.sourceUrl,
    totalFetched: opts.totalFetched,
    tldr: toBilingual(opts.llm?.tldr, fallbackTldr),
    highlights: highlights.length > 0 ? highlights : fallbackHighlights,
    insights: {
      title: toBilingual(opts.llm?.insights?.title, opts.defaultInsightsTitle),
      body: toBilingual(opts.llm?.insights?.body),
    },
    categories,
    items,
  };
}

// ---------------------------------------------------------------------------
// Daily overview & notification highlights builders (zero LLM calls)
// ---------------------------------------------------------------------------

export function buildDailyOverview(
  date: string,
  generatedAt: string,
  reports: DigestReportJson[],
): DailyOverview {
  const cards: OverviewReportCard[] = reports.map((r) => ({
    id: r.id,
    kind: r.kind,
    title: r.title,
    tldr: r.tldr,
    itemCount: r.kind === "repo" ? r.repos.length : r.items.length,
    highlights: r.highlights.slice(0, 6),
  }));

  return {
    schemaVersion: SCHEMA_VERSION,
    date,
    generatedAt,
    reports: cards,
  };
}

export function buildLegacyHighlights(overview: DailyOverview): Record<Lang, ReportHighlights> {
  const zh: ReportHighlights = {};
  const en: ReportHighlights = {};
  for (const r of overview.reports) {
    zh[r.id] = r.highlights.map((h) => h.zh);
    en[r.id] = r.highlights.map((h) => h.en);
  }
  return { zh, en };
}
