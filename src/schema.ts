/**
 * Structured JSON schema (v1) shared across the pipeline, Web UI, and Expo app.
 *
 * Every report is emitted as a single bilingual JSON document (`{ zh, en }`).
 * Deterministic metadata (URLs, star counts, points, PR/issue numbers, releases)
 * comes directly from the fetchers; LLM output supplies summaries, categories,
 * highlights, and cross-project insights.
 */

export const SCHEMA_VERSION = 1 as const;

export interface BilingualText {
  zh: string;
  en: string;
}

export type RepoReportId = "ai-cli" | "ai-infra";

export type ListingReportId =
  | "ai-trending"
  | "ai-hn"
  | "ai-ph"
  | "ai-arxiv"
  | "ai-hf"
  | "ai-community"
  | "ai-web";

export type ReportId = RepoReportId | ListingReportId;

export const REPORT_ORDER: readonly ReportId[] = [
  "ai-cli",
  "ai-infra",
  "ai-trending",
  "ai-hn",
  "ai-ph",
  "ai-arxiv",
  "ai-hf",
  "ai-community",
  "ai-web",
] as const;

// ---------------------------------------------------------------------------
// Manifest (root manifest.json)
// ---------------------------------------------------------------------------

export interface ManifestDateEntry {
  date: string;
  reports: ReportId[];
  hasOverview: boolean;
}

export interface Manifest {
  schemaVersion: typeof SCHEMA_VERSION;
  generated: string;
  dates: ManifestDateEntry[];
}

// ---------------------------------------------------------------------------
// Daily Overview (digests/YYYY-MM-DD/overview.json)
// ---------------------------------------------------------------------------

export interface OverviewReportCard {
  id: ReportId;
  kind: "repo" | "listing";
  title: BilingualText;
  tldr: BilingualText;
  itemCount: number;
  highlights: BilingualText[];
}

export interface DailyOverview {
  schemaVersion: typeof SCHEMA_VERSION;
  date: string;
  generatedAt: string;
  reports: OverviewReportCard[];
}

// ---------------------------------------------------------------------------
// Repo-group report (ai-cli.json, ai-infra.json)
// ---------------------------------------------------------------------------

export interface RepoActivityItem {
  number: number;
  title: string;
  url: string;
  state: string;
  author: string;
  comments: number;
  reactions?: number;
  labels: string[];
}

export interface RepoReleaseItem {
  tag: string;
  name: string;
  url: string;
  publishedAt: string;
}

export interface RepoDiscussionItem {
  number: number;
  title: string;
  url: string;
  category: string;
  author: string;
  comments: number;
  upvotes: number;
  answered: boolean;
}

export interface RepoDigestSection {
  title: BilingualText;
  body: BilingualText;
}

export interface RepoDigestJson {
  id: string;
  name: string;
  repo: string;
  url: string;
  stats: {
    issues: number;
    prs: number;
    releases: number;
    discussions: number;
  };
  hasActivity: boolean;
  tldr: BilingualText;
  highlights: BilingualText[];
  sections: RepoDigestSection[];
  releases: RepoReleaseItem[];
  hotIssues: RepoActivityItem[];
  keyPrs: RepoActivityItem[];
  discussions: RepoDiscussionItem[];
}

export interface ComparisonTheme {
  topic: BilingualText;
  repos: string[];
  detail: BilingualText;
}

export interface ComparisonDiff {
  aspect: BilingualText;
  analysis: BilingualText;
}

export interface ComparisonSignal {
  title: BilingualText;
  detail: BilingualText;
}

export interface RepoComparisonJson {
  overview: BilingualText;
  sharedThemes: ComparisonTheme[];
  differentiation: ComparisonDiff[];
  trendSignals: ComparisonSignal[];
  conclusion: BilingualText;
}

export interface RepoGroupReportJson {
  schemaVersion: typeof SCHEMA_VERSION;
  kind: "repo";
  id: RepoReportId;
  date: string;
  generatedAt: string;
  title: BilingualText;
  tldr: BilingualText;
  highlights: BilingualText[];
  comparison: RepoComparisonJson;
  repos: RepoDigestJson[];
}

// ---------------------------------------------------------------------------
// Listing report (ai-trending, ai-hn, ai-ph, ai-arxiv, ai-hf, ai-community, ai-web)
// ---------------------------------------------------------------------------

export interface ListingMetrics {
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
}

export interface ListingItemJson {
  id: string;
  source: string;
  title: BilingualText;
  originalTitle: string;
  url: string;
  discussionUrl?: string;
  pdfUrl?: string;
  author?: string;
  publishedAt?: string;
  language?: string;
  category: string;
  categoryLabel: BilingualText;
  tags: string[];
  metrics: ListingMetrics;
  summary: BilingualText;
  featured?: boolean;
  featuredReason?: BilingualText;
}

export interface ListingCategoryCount {
  id: string;
  label: BilingualText;
  count: number;
}

export interface ListingReportJson {
  schemaVersion: typeof SCHEMA_VERSION;
  kind: "listing";
  id: ListingReportId;
  date: string;
  generatedAt: string;
  title: BilingualText;
  sourceName: BilingualText;
  sourceUrl: string;
  totalFetched: number;
  tldr: BilingualText;
  highlights: BilingualText[];
  insights: {
    title: BilingualText;
    body: BilingualText;
  };
  categories: ListingCategoryCount[];
  items: ListingItemJson[];
}

export type DigestReportJson = RepoGroupReportJson | ListingReportJson;

// ---------------------------------------------------------------------------
// Category labels catalog
// ---------------------------------------------------------------------------

export const CATEGORY_LABELS: Record<string, BilingualText> = {
  models: { zh: "模型与研究", en: "Models & Research" },
  agents: { zh: "智能体与工作流", en: "Agents & Workflows" },
  tools: { zh: "工具与工程", en: "Tools & Engineering" },
  infra: { zh: "基础设施", en: "Infrastructure" },
  rag: { zh: "RAG 与数据", en: "RAG & Data" },
  apps: { zh: "应用与产品", en: "Apps & Products" },
  industry: { zh: "行业动态", en: "Industry & Policy" },
  opinion: { zh: "观点与争论", en: "Opinion & Debate" },
  safety: { zh: "安全与对齐", en: "Safety & Alignment" },
  dev: { zh: "开发与生产力", en: "Dev & Productivity" },
  creative: { zh: "创意与媒体", en: "Creative & Media" },
  research: { zh: "前沿论文", en: "Research Papers" },
  release: { zh: "官方发布", en: "Official Releases" },
  engineering: { zh: "工程实践", en: "Engineering" },
  general: { zh: "其他", en: "General" },
};

export function getCategoryLabel(slug: string): BilingualText {
  const key = slug.trim().toLowerCase();
  return CATEGORY_LABELS[key] ?? { zh: slug || "其他", en: slug || "General" };
}
