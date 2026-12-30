/**
 * Shared JSON schema types matching `../src/schema.ts` (schemaVersion: 1).
 */

export type Lang = "zh" | "en";
export type ThemeMode = "dark" | "light";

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

export interface ManifestDateEntry {
  date: string;
  reports: ReportId[];
  hasOverview: boolean;
}

export interface Manifest {
  schemaVersion: number;
  generated: string;
  dates: ManifestDateEntry[];
}

export interface OverviewReportCard {
  id: ReportId;
  kind: "repo" | "listing";
  title: BilingualText;
  tldr: BilingualText;
  itemCount: number;
  highlights: BilingualText[];
}

export interface DailyOverview {
  schemaVersion: number;
  date: string;
  generatedAt: string;
  reports: OverviewReportCard[];
}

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

export interface RepoComparisonJson {
  overview: BilingualText;
  sharedThemes: Array<{
    topic: BilingualText;
    repos: string[];
    detail: BilingualText;
  }>;
  differentiation: Array<{
    aspect: BilingualText;
    analysis: BilingualText;
  }>;
  trendSignals: Array<{
    title: BilingualText;
    detail: BilingualText;
  }>;
  conclusion: BilingualText;
}

export interface RepoGroupReportJson {
  schemaVersion: number;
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

export interface ListingReportJson {
  schemaVersion: number;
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
  categories: Array<{
    id: string;
    label: BilingualText;
    count: number;
  }>;
  items: ListingItemJson[];
}

export type DigestReportJson = RepoGroupReportJson | ListingReportJson;

export interface BookmarkItem {
  url: string;
  discussionUrl?: string;
  title: BilingualText;
  summary: BilingualText;
  source: ReportId;
  date: string;
  savedAt: string;
}
