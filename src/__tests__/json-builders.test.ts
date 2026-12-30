import { describe, it, expect } from "vitest";
import {
  toBilingual,
  toBilingualList,
  buildRepoDigestJson,
  buildRepoGroupReportJson,
  hydrateListingReport,
  buildDailyOverview,
  buildLegacyHighlights,
} from "../json-builders.ts";
import type { RepoFetch } from "../github.ts";
import type { RawListingCandidate } from "../json-prompts.ts";
import { SCHEMA_VERSION } from "../schema.ts";

describe("toBilingual", () => {
  it("normalizes bilingual objects", () => {
    expect(toBilingual({ zh: "中文", en: "English" })).toEqual({ zh: "中文", en: "English" });
  });

  it("backfills missing language from the present one", () => {
    expect(toBilingual({ en: "Only English" })).toEqual({ zh: "Only English", en: "Only English" });
    expect(toBilingual({ zh: "仅中文" })).toEqual({ zh: "仅中文", en: "仅中文" });
  });

  it("wraps plain strings", () => {
    expect(toBilingual("Plain")).toEqual({ zh: "Plain", en: "Plain" });
  });

  it("uses fallback for invalid inputs", () => {
    expect(toBilingual(null, { zh: "默认", en: "Default" })).toEqual({ zh: "默认", en: "Default" });
  });
});

describe("toBilingualList", () => {
  it("filters empty entries and respects max limit", () => {
    const list = toBilingualList(
      [
        { zh: "一", en: "One" },
        { zh: "", en: "" },
        { zh: "二", en: "Two" },
        { zh: "三", en: "Three" },
      ],
      2,
    );
    expect(list).toEqual([
      { zh: "一", en: "One" },
      { zh: "二", en: "Two" },
    ]);
  });
});

describe("buildRepoDigestJson & buildRepoGroupReportJson", () => {
  const sampleFetch: RepoFetch = {
    cfg: { id: "claude-code", repo: "anthropics/claude-code", name: "Claude Code" },
    issues: [
      {
        number: 101,
        title: "Fix crash",
        state: "open",
        user: { login: "alice" },
        labels: [{ name: "bug" }],
        created_at: "2026-12-30T00:00:00Z",
        updated_at: "2026-12-30T01:00:00Z",
        comments: 12,
        reactions: { "+1": 5 },
        html_url: "https://github.com/anthropics/claude-code/issues/101",
      },
    ],
    prs: [
      {
        number: 202,
        title: "Add MCP hooks",
        state: "open",
        user: { login: "bob" },
        labels: [],
        created_at: "2026-12-30T00:00:00Z",
        updated_at: "2026-12-30T02:00:00Z",
        comments: 4,
        html_url: "https://github.com/anthropics/claude-code/pull/202",
      },
    ],
    releases: [
      {
        tag_name: "v1.2.0",
        name: "Release v1.2.0",
        published_at: "2026-12-30T02:00:00Z",
      },
    ],
    discussions: [],
  };

  it("merges deterministic GitHub metadata with LLM bilingual summary", () => {
    const digest = buildRepoDigestJson(sampleFetch, {
      tldr: { zh: "发布 v1.2.0", en: "Released v1.2.0" },
      highlights: [{ zh: "新增 MCP 钩子", en: "Added MCP hooks" }],
      sections: [
        {
          title: { zh: "版本发布", en: "Releases" },
          body: { zh: "v1.2.0 修复崩溃并加入钩子。", en: "v1.2.0 fixes crash and adds hooks." },
        },
      ],
    });

    expect(digest.stats).toEqual({ issues: 1, prs: 1, releases: 1, discussions: 0 });
    expect(digest.hasActivity).toBe(true);
    expect(digest.hotIssues[0]!.url).toBe("https://github.com/anthropics/claude-code/issues/101");
    expect(digest.releases[0]!.url).toBe("https://github.com/anthropics/claude-code/releases/tag/v1.2.0");
    expect(digest.tldr).toEqual({ zh: "发布 v1.2.0", en: "Released v1.2.0" });
    expect(digest.sections).toHaveLength(1);
  });

  it("builds a complete RepoGroupReportJson with comparison", () => {
    const repo = buildRepoDigestJson(sampleFetch, {
      tldr: { zh: "活跃", en: "Active" },
      highlights: [{ zh: "亮点 A", en: "Highlight A" }],
    });

    const report = buildRepoGroupReportJson({
      id: "ai-cli",
      date: "2026-12-30",
      generatedAt: "2026-12-30T03:00:00Z",
      title: { zh: "AI CLI 日报", en: "AI CLI Digest" },
      repos: [repo],
      llmComparison: {
        tldr: { zh: "总览", en: "Overview" },
        overview: { zh: "生态平稳", en: "Steady ecosystem" },
        sharedThemes: [
          {
            topic: { zh: "MCP 扩展", en: "MCP Extensions" },
            repos: ["Claude Code"],
            detail: { zh: "持续加强", en: "Expanding rapidly" },
          },
        ],
        trendSignals: [{ title: { zh: "稳定性", en: "Stability" }, detail: { zh: "重点", en: "Key focus" } }],
        conclusion: { zh: "结论", en: "Conclusion" },
      },
    });

    expect(report.schemaVersion).toBe(SCHEMA_VERSION);
    expect(report.kind).toBe("repo");
    expect(report.comparison.sharedThemes).toHaveLength(1);
    expect(report.highlights).toEqual([{ zh: "亮点 A", en: "Highlight A" }]);
  });
});

describe("hydrateListingReport & buildDailyOverview", () => {
  const candidates: RawListingCandidate[] = [
    {
      key: "hn_1",
      source: "hn",
      originalTitle: "New open weights model",
      url: "https://example.com/model",
      discussionUrl: "https://news.ycombinator.com/item?id=1",
      author: "alice",
      tags: ["llm"],
      metrics: { points: 500, comments: 120 },
      contextLine: "New open weights model | points:500",
    },
    {
      key: "hn_2",
      source: "hn",
      originalTitle: "Fast inference engine",
      url: "https://example.com/engine",
      discussionUrl: "https://news.ycombinator.com/item?id=2",
      author: "bob",
      tags: ["infra"],
      metrics: { points: 240, comments: 45 },
      contextLine: "Fast inference engine | points:240",
    },
  ];

  it("hydrates exact URLs and metrics while ignoring unknown LLM keys", () => {
    const report = hydrateListingReport({
      id: "ai-hn",
      date: "2026-12-30",
      generatedAt: "2026-12-30T03:00:00Z",
      title: { zh: "HN 日报", en: "HN Digest" },
      sourceName: { zh: "Hacker News", en: "Hacker News" },
      sourceUrl: "https://news.ycombinator.com/",
      totalFetched: 2,
      candidates,
      llm: {
        tldr: { zh: "今日聚焦开源模型", en: "Focus on open weights today" },
        highlights: [{ zh: "开源模型突破", en: "Open weights breakthrough" }],
        insights: {
          title: { zh: "社区情绪", en: "Sentiment" },
          body: { zh: "积极", en: "Positive" },
        },
        items: [
          {
            key: "hn_1",
            title: { zh: "全新开源权重模型", en: "New Open Weights Model" },
            category: "models",
            summary: { zh: "表现优异。", en: "Strong benchmark results." },
            featured: true,
            featuredReason: { zh: "里程碑发布", en: "Milestone release" },
          },
          {
            key: "hn_999",
            title: { zh: "幻觉条目", en: "Hallucinated" },
            category: "models",
            summary: { zh: "应被忽略", en: "Should be ignored" },
          },
        ],
      },
      defaultInsightsTitle: { zh: "信号", en: "Signals" },
    });

    expect(report.items).toHaveLength(1);
    expect(report.items[0]!.url).toBe("https://example.com/model");
    expect(report.items[0]!.metrics).toEqual({ points: 500, comments: 120 });
    expect(report.items[0]!.categoryLabel).toEqual({ zh: "模型与研究", en: "Models & Research" });
    expect(report.items[0]!.featured).toBe(true);
    expect(report.categories).toEqual([
      { id: "models", label: { zh: "模型与研究", en: "Models & Research" }, count: 1 },
    ]);

    const overview = buildDailyOverview("2026-12-30", "2026-12-30T03:00:00Z", [report]);
    expect(overview.reports).toHaveLength(1);
    expect(overview.reports[0]!.itemCount).toBe(1);

    const legacy = buildLegacyHighlights(overview);
    expect(legacy.zh["ai-hn"]).toEqual(["开源模型突破"]);
    expect(legacy.en["ai-hn"]).toEqual(["Open weights breakthrough"]);
  });

  it("falls back to raw candidates when LLM output is null", () => {
    const report = hydrateListingReport({
      id: "ai-hn",
      date: "2026-12-30",
      generatedAt: "2026-12-30T03:00:00Z",
      title: { zh: "HN 日报", en: "HN Digest" },
      sourceName: { zh: "Hacker News", en: "Hacker News" },
      sourceUrl: "https://news.ycombinator.com/",
      totalFetched: 2,
      candidates,
      llm: null,
      defaultInsightsTitle: { zh: "信号", en: "Signals" },
    });

    expect(report.items).toHaveLength(2);
    expect(report.items[0]!.url).toBe("https://example.com/model");
  });
});
