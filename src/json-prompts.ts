/**
 * Structured bilingual JSON prompt builders.
 *
 * Each prompt asks the LLM to output strict JSON with `{ "zh": "...", "en": "..." }`
 * bilingual fields. Deterministic metadata (URLs, counts, star numbers, PR numbers)
 * is never requested from the LLM — it is merged directly from raw fetched data in
 * `src/json-builders.ts`.
 */

import type { RepoConfig, GitHubItem, GitHubRelease, GitHubDiscussion } from "./github.ts";
import type { RepoDigestJson } from "./schema.ts";
import type { TrendingData } from "./trending.ts";
import type { HnData } from "./hn.ts";
import type { PhData } from "./ph.ts";
import type { ArxivData } from "./arxiv.ts";
import type { HfData } from "./hf.ts";
import type { DevtoData } from "./devto.ts";
import type { LobstersData } from "./lobsters.ts";
import type { WebFetchResult } from "./web.ts";

const JSON_RULES = `CRITICAL OUTPUT RULES:
- Return ONLY a single valid JSON object. No markdown fences, no commentary, no trailing commas.
- Every bilingual field MUST be an object with both "zh" (natural, idiomatic Simplified Chinese) and "en" (concise English).
- Never escape newlines awkwardly; use plain single-paragraph strings inside JSON string values.
- Never invent URLs, PR numbers, release tags, or metrics not present in the input.`;

// ---------------------------------------------------------------------------
// Repo digest JSON prompt (CLI & Infra)
// ---------------------------------------------------------------------------

function formatCompactItem(item: GitHubItem): string {
  const labels = item.labels.map((l) => l.name).join(", ");
  const reactions = item.reactions?.["+1"] ?? 0;
  const snippet = (item.body ?? "").replace(/\s+/g, " ").trim().slice(0, 180);
  return `#${item.number} [${item.state}] ${item.title} (comments:${item.comments}, +1:${reactions}${labels ? `, labels:${labels}` : ""})${snippet ? ` — ${snippet}` : ""}`;
}

export function buildRepoJsonPrompt(
  cfg: RepoConfig,
  issues: GitHubItem[],
  prs: GitHubItem[],
  releases: GitHubRelease[],
  discussions: GitHubDiscussion[],
  dateStr: string,
  domain: "cli" | "infra",
): string {
  const topIssues = [...issues]
    .sort((a, b) => b.comments + (b.reactions?.["+1"] ?? 0) - (a.comments + (a.reactions?.["+1"] ?? 0)))
    .slice(0, 15);
  const topPrs = [...prs].sort((a, b) => b.comments - a.comments).slice(0, 15);
  const topDiscussions = [...discussions]
    .sort((a, b) => b.comments + b.upvotes - (a.comments + a.upvotes))
    .slice(0, 10);

  const releaseText = releases.length
    ? releases
        .slice(0, 5)
        .map(
          (r) =>
            `${r.tag_name} (${r.name || r.tag_name}): ${(r.body ?? "").replace(/\s+/g, " ").trim().slice(0, 300)}`,
        )
        .join("\n")
    : "None";

  const focusHint =
    domain === "infra"
      ? "Focus on new model/hardware support (CUDA/ROCm/Metal/NPU), throughput/latency optimizations, quantization, breaking changes, and operator impact."
      : "Focus on agent capabilities, UX/TUI improvements, MCP/skills/tooling, reliability/bugs, and community pain points.";

  return `You are a senior AI developer ecosystem analyst summarizing the last 24h GitHub activity for ${cfg.name} (${cfg.repo}) on ${dateStr}.
${focusHint}

DATA (${issues.length} issues, ${prs.length} PRs, ${releases.length} releases, ${discussions.length} discussions):

RELEASES:
${releaseText}

TOP ISSUES:
${topIssues.length ? topIssues.map(formatCompactItem).join("\n") : "None"}

TOP PRS:
${topPrs.length ? topPrs.map(formatCompactItem).join("\n") : "None"}

${topDiscussions.length ? `TOP DISCUSSIONS:\n${topDiscussions.map((d) => `#${d.number} [${d.category}] ${d.title} (comments:${d.comments}, upvotes:${d.upvotes})`).join("\n")}\n` : ""}
${JSON_RULES}

Output schema:
{
  "tldr": { "zh": "2-3句总结今日最关键动态", "en": "2-3 sentence summary of key activity today" },
  "highlights": [
    { "zh": "简短要点（25字以内，含具体版本或特性）", "en": "Short bullet (under 14 words)" }
  ],
  "sections": [
    {
      "title": { "zh": "版本发布 / 核心进展 / 热点问题 / 工程趋势", "en": "Releases / Key Progress / Hot Issues / Engineering Trends" },
      "body": { "zh": "3-5句深度中文分析，引用具体 #编号 或版本号", "en": "3-5 sentence concise analysis referencing specific #numbers or tags" }
    }
  ]
}
Include 3-5 items in "highlights" and 2-4 focused entries in "sections".`;
}

// ---------------------------------------------------------------------------
// Cross-repo comparison JSON prompt (CLI & Infra)
// ---------------------------------------------------------------------------

export function buildComparisonJsonPrompt(
  repos: RepoDigestJson[],
  dateStr: string,
  domain: "cli" | "infra",
): string {
  const domainDesc =
    domain === "infra"
      ? "AI inference engines, gateways, and fine-tuning infrastructure projects"
      : "AI coding CLI tools";

  const digestsInput = repos
    .map(
      (r) =>
        `[${r.name} (${r.repo})] issues:${r.stats.issues}, prs:${r.stats.prs}, releases:${r.stats.releases}, discussions:${r.stats.discussions}\n` +
        `TLDR: ${r.tldr.en}\n` +
        `Highlights: ${r.highlights.map((h) => h.en).join("; ")}`,
    )
    .join("\n\n");

  return `You are a principal AI infrastructure & developer tools analyst writing a cross-project comparison of ${domainDesc} for ${dateStr}.

PER-PROJECT SUMMARIES:
${digestsInput}

${JSON_RULES}

Output schema:
{
  "tldr": { "zh": "2-3句跨项目总览", "en": "2-3 sentence executive summary across all tracked projects" },
  "highlights": [
    { "zh": "跨项目核心信号（25字以内）", "en": "Key cross-project signal (under 14 words)" }
  ],
  "overview": { "zh": "3-4句生态整体态势", "en": "3-4 sentence ecosystem overview" },
  "sharedThemes": [
    {
      "topic": { "zh": "共同方向名称", "en": "Shared theme title" },
      "repos": ["Repo Display Name 1", "Repo Display Name 2"],
      "detail": { "zh": "2句具体说明", "en": "2 sentence explanation" }
    }
  ],
  "differentiation": [
    {
      "aspect": { "zh": "对比维度（如架构路线/发布节奏/社区重心）", "en": "Comparison dimension" },
      "analysis": { "zh": "2-3句差异分析", "en": "2-3 sentence differentiation analysis" }
    }
  ],
  "trendSignals": [
    {
      "title": { "zh": "趋势标题", "en": "Trend title" },
      "detail": { "zh": "2句开发者参考意义", "en": "2 sentence takeaway for developers" }
    }
  ],
  "conclusion": { "zh": "2句总结结论", "en": "2 sentence closing conclusion" }
}
Provide 4-6 highlights, 3-4 sharedThemes, 3 differentiation entries, and 3-4 trendSignals.`;
}

// ---------------------------------------------------------------------------
// Generic listing prompt builder
// ---------------------------------------------------------------------------

export interface RawListingCandidate {
  key: string;
  source: string;
  originalTitle: string;
  url: string;
  discussionUrl?: string;
  pdfUrl?: string;
  author?: string;
  publishedAt?: string;
  language?: string;
  tags: string[];
  metrics: {
    points?: number;
    comments?: number;
    stars?: number;
    starsToday?: number;
    forks?: number;
    votes?: number;
    likes?: number;
    downloads?: number;
    reactions?: number;
    readingTimeMinutes?: number;
  };
  contextLine: string;
}

function buildListingJsonPrompt(opts: {
  role: string;
  dateStr: string;
  instruction: string;
  allowedCategories: string[];
  candidates: RawListingCandidate[];
  maxPick: number;
  insightsTitleHint: { zh: string; en: string };
}): string {
  const listText = opts.candidates.map((c) => `[${c.key}] ${c.contextLine}`).join("\n");

  return `${opts.role}
Date: ${opts.dateStr}
${opts.instruction}

CANDIDATE ITEMS (select up to ${opts.maxPick} highest-signal AI/tech items; use the EXACT "key" from brackets):
${listText}

Allowed "category" values: ${opts.allowedCategories.join(", ")}

${JSON_RULES}

Output schema:
{
  "tldr": { "zh": "2-3句概括今日核心看点", "en": "2-3 sentence overview of today's top takeaways" },
  "highlights": [
    { "zh": "精炼亮点（25字以内）", "en": "Concise highlight (under 14 words)" }
  ],
  "insights": {
    "title": { "zh": "${opts.insightsTitleHint.zh}", "en": "${opts.insightsTitleHint.en}" },
    "body": { "zh": "3-5句趋势或社区情绪分析", "en": "3-5 sentence trend or sentiment analysis" }
  },
  "items": [
    {
      "key": "EXACT_KEY_FROM_INPUT",
      "title": { "zh": "自然流畅的中文标题（保留专有名词）", "en": "Clean English title" },
      "category": "one_of_allowed_categories",
      "summary": { "zh": "2句中文摘要，说明核心价值与看点", "en": "2 sentence summary explaining value and significance" },
      "featured": false,
      "featuredReason": { "zh": "仅当 featured 为 true 时填写1句推荐理由", "en": "Only when featured is true: 1 sentence why it's worth reading" }
    }
  ]
}
Mark 2-3 of the strongest items with "featured": true and a non-empty "featuredReason". Include 4-6 items in "highlights".`;
}

// ---------------------------------------------------------------------------
// Candidate builders + prompts per listing data source
// ---------------------------------------------------------------------------

export function extractTrendingCandidates(data: TrendingData): RawListingCandidate[] {
  const seen = new Set<string>();
  const out: RawListingCandidate[] = [];

  for (const r of data.trendingRepos) {
    if (seen.has(r.fullName)) continue;
    seen.add(r.fullName);
    out.push({
      key: `tr_${out.length + 1}`,
      source: "github-trending",
      originalTitle: r.fullName,
      url: r.url,
      language: r.language || undefined,
      tags: r.language ? [r.language] : [],
      metrics: { stars: r.totalStars, starsToday: r.todayStars, forks: r.forks },
      contextLine: `(Trending) ${r.fullName} | lang:${r.language || "N/A"} | +${r.todayStars} today / ${r.totalStars} stars | ${r.description || "No description"}`,
    });
  }

  for (const r of data.searchRepos) {
    if (seen.has(r.fullName)) continue;
    seen.add(r.fullName);
    out.push({
      key: `sr_${out.length + 1}`,
      source: "github-search",
      originalTitle: r.fullName,
      url: r.url,
      language: r.language || undefined,
      tags: [r.searchQuery, ...(r.language ? [r.language] : [])],
      metrics: { stars: r.stargazersCount },
      contextLine: `(Search:${r.searchQuery}) ${r.fullName} | lang:${r.language || "N/A"} | ${r.stargazersCount} stars | ${r.description || "No description"}`,
    });
  }

  return out.slice(0, 40);
}

export function buildTrendingJsonPrompt(candidates: RawListingCandidate[], dateStr: string): string {
  return buildListingJsonPrompt({
    role: "You are an AI open-source analyst curating today's GitHub AI Trending digest.",
    dateStr,
    instruction:
      "Filter out non-AI repositories from the trending list. Prioritize genuinely interesting AI repos (agents, infra, models, RAG, developer tools, apps). Keep original repo names (owner/repo) recognizable in titles.",
    allowedCategories: ["agents", "infra", "models", "rag", "tools", "apps"],
    candidates,
    maxPick: 16,
    insightsTitleHint: { zh: "今日开源趋势信号", en: "Open Source Trend Signals" },
  });
}

export function extractHnCandidates(data: HnData): RawListingCandidate[] {
  return data.stories.slice(0, 30).map((s, idx) => ({
    key: `hn_${idx + 1}`,
    source: "hn",
    originalTitle: s.title,
    url: s.url,
    discussionUrl: s.hnUrl,
    author: s.author,
    publishedAt: s.createdAt,
    tags: [],
    metrics: { points: s.points, comments: s.comments },
    contextLine: `${s.title} | points:${s.points} | comments:${s.comments} | by:${s.author}`,
  }));
}

export function buildHnJsonPrompt(candidates: RawListingCandidate[], dateStr: string): string {
  return buildListingJsonPrompt({
    role: "You are a tech community analyst curating today's Hacker News AI digest.",
    dateStr,
    instruction:
      "Select the most impactful AI stories and discussions. Capture both technical breakthroughs and community sentiment/debates.",
    allowedCategories: ["models", "tools", "agents", "industry", "opinion", "safety"],
    candidates,
    maxPick: 15,
    insightsTitleHint: { zh: "社区情绪信号", en: "Community Sentiment Signals" },
  });
}

export function extractPhCandidates(data: PhData): RawListingCandidate[] {
  return data.products.slice(0, 25).map((p, idx) => ({
    key: `ph_${idx + 1}`,
    source: "ph",
    originalTitle: p.name,
    url: p.website || p.url,
    discussionUrl: p.url,
    publishedAt: p.createdAt,
    tags: p.topics,
    metrics: { votes: p.votesCount, comments: p.commentsCount },
    contextLine: `${p.name} — ${p.tagline} | votes:${p.votesCount} | comments:${p.commentsCount} | topics:${p.topics.join(",")}`,
  }));
}

export function buildPhJsonPrompt(candidates: RawListingCandidate[], dateStr: string): string {
  return buildListingJsonPrompt({
    role: "You are an AI product analyst curating today's Product Hunt AI products digest.",
    dateStr,
    instruction:
      "Select the top AI products launched on Product Hunt, explaining what problem each solves and its target audience.",
    allowedCategories: ["dev", "agents", "apps", "creative", "tools"],
    candidates,
    maxPick: 14,
    insightsTitleHint: { zh: "AI 产品风向", en: "AI Product Trends" },
  });
}

export function extractArxivCandidates(data: ArxivData): RawListingCandidate[] {
  return data.papers.slice(0, 30).map((p, idx) => ({
    key: `ax_${idx + 1}`,
    source: "arxiv",
    originalTitle: p.title,
    url: p.url,
    pdfUrl: p.pdfUrl,
    author: p.authors.slice(0, 3).join(", ") + (p.authors.length > 3 ? " et al." : ""),
    publishedAt: p.published,
    tags: p.categories,
    metrics: {},
    contextLine: `${p.title} | cats:${p.categories.join(",")} | abstract: ${p.summary.replace(/\s+/g, " ").trim().slice(0, 260)}`,
  }));
}

export function buildArxivJsonPrompt(candidates: RawListingCandidate[], dateStr: string): string {
  return buildListingJsonPrompt({
    role: "You are an AI research analyst curating today's ArXiv AI papers digest.",
    dateStr,
    instruction:
      "Select the highest-impact research papers across LLMs, agents, reasoning, systems/efficiency, and safety. Summarize the core method and practical significance in plain, accessible language.",
    allowedCategories: ["models", "agents", "infra", "safety", "research"],
    candidates,
    maxPick: 14,
    insightsTitleHint: { zh: "前沿研究方向", en: "Research Direction Signals" },
  });
}

export function extractHfCandidates(data: HfData): RawListingCandidate[] {
  return data.models.slice(0, 25).map((m, idx) => ({
    key: `hf_${idx + 1}`,
    source: "hf",
    originalTitle: m.id,
    url: m.url,
    author: m.author,
    publishedAt: m.lastModified,
    tags: [m.pipelineTag, ...m.tags.slice(0, 4)].filter(Boolean),
    metrics: { likes: m.likes, downloads: m.downloads },
    contextLine: `${m.id} | task:${m.pipelineTag || "N/A"} | likes:${m.likes} | downloads:${m.downloads} | tags:${m.tags.slice(0, 6).join(",")}`,
  }));
}

export function buildHfJsonPrompt(candidates: RawListingCandidate[], dateStr: string): string {
  return buildListingJsonPrompt({
    role: "You are an open-weights model analyst curating this week's Hugging Face trending models digest.",
    dateStr,
    instruction:
      "Select the most notable open-weight models, highlighting architecture, parameter scale/use case, and why developers care.",
    allowedCategories: ["models", "agents", "creative", "tools", "infra"],
    candidates,
    maxPick: 15,
    insightsTitleHint: { zh: "开源模型趋势", en: "Open-Weights Ecosystem Signals" },
  });
}

export function extractCommunityCandidates(devto: DevtoData, lobsters: LobstersData): RawListingCandidate[] {
  const out: RawListingCandidate[] = [];

  for (const a of devto.articles.slice(0, 15)) {
    out.push({
      key: `dt_${out.length + 1}`,
      source: "devto",
      originalTitle: a.title,
      url: a.url,
      author: a.user,
      publishedAt: a.publishedAt,
      tags: a.tags.slice(0, 4),
      metrics: {
        reactions: a.positiveReactionsCount,
        comments: a.commentsCount,
        readingTimeMinutes: a.readingTimeMinutes,
      },
      contextLine: `(Dev.to) ${a.title} | reactions:${a.positiveReactionsCount} | comments:${a.commentsCount} | ${a.description.slice(0, 160)}`,
    });
  }

  for (const s of lobsters.stories.slice(0, 15)) {
    out.push({
      key: `lb_${out.length + 1}`,
      source: "lobsters",
      originalTitle: s.title,
      url: s.url || s.commentsUrl,
      discussionUrl: s.commentsUrl,
      author: s.author,
      publishedAt: s.publishedAt,
      tags: s.tags.slice(0, 4),
      metrics: { points: s.score, comments: s.commentCount },
      contextLine: `(Lobste.rs) ${s.title} | score:${s.score} | comments:${s.commentCount} | tags:${s.tags.join(",")}`,
    });
  }

  return out;
}

export function buildCommunityJsonPrompt(candidates: RawListingCandidate[], dateStr: string): string {
  return buildListingJsonPrompt({
    role: "You are a developer community analyst curating today's AI engineering articles from Dev.to and Lobste.rs.",
    dateStr,
    instruction:
      "Select the most substantive engineering tutorials, postmortems, and critical discussions. Filter out fluff.",
    allowedCategories: ["engineering", "agents", "tools", "opinion", "models"],
    candidates,
    maxPick: 14,
    insightsTitleHint: { zh: "开发者社区观察", en: "Developer Community Pulse" },
  });
}

export function extractWebCandidates(webResults: WebFetchResult[]): RawListingCandidate[] {
  const out: RawListingCandidate[] = [];
  for (const r of webResults) {
    for (const item of r.newItems.slice(0, 15)) {
      out.push({
        key: `wb_${out.length + 1}`,
        source: item.site,
        originalTitle: item.title,
        url: item.url,
        publishedAt: item.lastmod || undefined,
        tags: [item.site, item.category].filter(Boolean),
        metrics: {},
        contextLine: `(${r.siteName} / ${item.category}) ${item.title} | date:${item.lastmod || "N/A"} | ${item.content.replace(/\s+/g, " ").trim().slice(0, 260)}`,
      });
    }
  }
  return out;
}

export function buildWebJsonPrompt(candidates: RawListingCandidate[], dateStr: string): string {
  return buildListingJsonPrompt({
    role: "You are an AI industry analyst tracking official blog, research, and engineering releases from Anthropic and OpenAI.",
    dateStr,
    instruction:
      "Summarize each newly published official article, highlighting concrete product announcements, research findings, or safety/engineering updates.",
    allowedCategories: ["release", "research", "engineering", "safety", "industry"],
    candidates,
    maxPick: 20,
    insightsTitleHint: { zh: "大厂官方动向", en: "Lab Announcements & Signals" },
  });
}
