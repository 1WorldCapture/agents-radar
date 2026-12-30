/**
 * JSON-only report savers — calls LLM with JSON parsing + 1 retry, hydrates
 * deterministic raw fields, and writes `digests/YYYY-MM-DD/<id>.json`.
 */

import {
  callLlm,
  parseLlmJson,
  saveFile,
  LLM_TOKENS_LISTING,
  LLM_TOKENS_WEB,
  isConnectionError,
} from "./report.ts";
import { sleep } from "./date.ts";
import {
  extractTrendingCandidates,
  buildTrendingJsonPrompt,
  extractHnCandidates,
  buildHnJsonPrompt,
  extractPhCandidates,
  buildPhJsonPrompt,
  extractArxivCandidates,
  buildArxivJsonPrompt,
  extractHfCandidates,
  buildHfJsonPrompt,
  extractCommunityCandidates,
  buildCommunityJsonPrompt,
  extractWebCandidates,
  buildWebJsonPrompt,
  type RawListingCandidate,
} from "./json-prompts.ts";
import { hydrateListingReport, type LlmListingPayload } from "./json-builders.ts";
import type { BilingualText, ListingReportId, ListingReportJson } from "./schema.ts";
import {
  TRENDING_REPORT,
  HN_REPORT,
  PH_REPORT,
  ARXIV_REPORT,
  HF_REPORT,
  COMMUNITY_REPORT,
  WEB_REPORT,
} from "./i18n.ts";
import { saveWebState, type WebFetchResult, type WebState } from "./web.ts";
import type { TrendingData } from "./trending.ts";
import type { HnData } from "./hn.ts";
import type { PhData } from "./ph.ts";
import type { ArxivData } from "./arxiv.ts";
import type { HfData } from "./hf.ts";
import type { DevtoData } from "./devto.ts";
import type { LobstersData } from "./lobsters.ts";

const JSON_RETRY_COOLDOWN_MS = 10_000;

/**
 * Call LLM expecting a JSON payload, retrying once if JSON parsing fails.
 * Returns null if all attempts fail so callers can degrade gracefully.
 */
export async function callLlmJson<T>(label: string, prompt: string, maxTokens: number): Promise<T | null> {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const raw = await callLlm(prompt, maxTokens);
      return parseLlmJson<T>(raw);
    } catch (err) {
      const tag = attempt < 2 ? "retrying" : "giving up";
      console.error(`  [${label}] JSON attempt ${attempt} failed (${tag}): ${err}`);
      if (attempt < 2 && isConnectionError(err)) {
        await sleep(JSON_RETRY_COOLDOWN_MS);
      }
    }
  }
  return null;
}

async function generateAndSaveListing(opts: {
  id: ListingReportId;
  dateStr: string;
  generatedAt: string;
  title: BilingualText;
  sourceName: BilingualText;
  sourceUrl: string;
  totalFetched: number;
  candidates: RawListingCandidate[];
  prompt: string;
  maxTokens: number;
  defaultInsightsTitle: BilingualText;
}): Promise<ListingReportJson> {
  console.log(`  [${opts.id}] Calling LLM for structured JSON (${opts.candidates.length} candidates)...`);
  const llm = await callLlmJson<LlmListingPayload>(opts.id, opts.prompt, opts.maxTokens);
  const report = hydrateListingReport({
    id: opts.id,
    date: opts.dateStr,
    generatedAt: opts.generatedAt,
    title: opts.title,
    sourceName: opts.sourceName,
    sourceUrl: opts.sourceUrl,
    totalFetched: opts.totalFetched,
    candidates: opts.candidates,
    llm,
    defaultInsightsTitle: opts.defaultInsightsTitle,
  });
  const savedPath = saveFile(JSON.stringify(report, null, 2) + "\n", opts.dateStr, `${opts.id}.json`);
  console.log(`  Saved ${savedPath} (${report.items.length} items)`);
  return report;
}

// ---------------------------------------------------------------------------
// Per-source savers
// ---------------------------------------------------------------------------

export async function saveTrendingJson(
  trendingData: TrendingData,
  dateStr: string,
  generatedAt: string,
): Promise<ListingReportJson | null> {
  const candidates = extractTrendingCandidates(trendingData);
  if (candidates.length === 0) {
    console.log("  [ai-trending] No data available, skipping.");
    return null;
  }
  return generateAndSaveListing({
    id: "ai-trending",
    dateStr,
    generatedAt,
    title: TRENDING_REPORT.title,
    sourceName: { zh: "GitHub Trending & Search", en: "GitHub Trending & Search" },
    sourceUrl: "https://github.com/trending",
    totalFetched: trendingData.trendingRepos.length + trendingData.searchRepos.length,
    candidates,
    prompt: buildTrendingJsonPrompt(candidates, dateStr),
    maxTokens: LLM_TOKENS_LISTING,
    defaultInsightsTitle: { zh: "今日开源趋势信号", en: "Open Source Trend Signals" },
  });
}

export async function saveHnJson(
  hnData: HnData,
  dateStr: string,
  generatedAt: string,
): Promise<ListingReportJson | null> {
  if (!hnData.fetchSuccess || hnData.stories.length === 0) {
    console.log("  [ai-hn] No data available, skipping.");
    return null;
  }
  const candidates = extractHnCandidates(hnData);
  return generateAndSaveListing({
    id: "ai-hn",
    dateStr,
    generatedAt,
    title: HN_REPORT.title,
    sourceName: { zh: "Hacker News", en: "Hacker News" },
    sourceUrl: "https://news.ycombinator.com/",
    totalFetched: hnData.stories.length,
    candidates,
    prompt: buildHnJsonPrompt(candidates, dateStr),
    maxTokens: LLM_TOKENS_LISTING,
    defaultInsightsTitle: { zh: "社区情绪信号", en: "Community Sentiment Signals" },
  });
}

export async function savePhJson(
  phData: PhData,
  dateStr: string,
  generatedAt: string,
): Promise<ListingReportJson | null> {
  if (!phData.fetchSuccess || phData.products.length === 0) {
    console.log("  [ai-ph] No data available, skipping.");
    return null;
  }
  const candidates = extractPhCandidates(phData);
  return generateAndSaveListing({
    id: "ai-ph",
    dateStr,
    generatedAt,
    title: PH_REPORT.title,
    sourceName: { zh: "Product Hunt", en: "Product Hunt" },
    sourceUrl: "https://www.producthunt.com/",
    totalFetched: phData.products.length,
    candidates,
    prompt: buildPhJsonPrompt(candidates, dateStr),
    maxTokens: LLM_TOKENS_LISTING,
    defaultInsightsTitle: { zh: "AI 产品风向", en: "AI Product Trends" },
  });
}

export async function saveArxivJson(
  arxivData: ArxivData,
  dateStr: string,
  generatedAt: string,
): Promise<ListingReportJson | null> {
  if (!arxivData.fetchSuccess || arxivData.papers.length === 0) {
    console.log("  [ai-arxiv] No data available, skipping.");
    return null;
  }
  const candidates = extractArxivCandidates(arxivData);
  return generateAndSaveListing({
    id: "ai-arxiv",
    dateStr,
    generatedAt,
    title: ARXIV_REPORT.title,
    sourceName: { zh: "ArXiv (cs.AI / cs.CL / cs.LG)", en: "ArXiv (cs.AI / cs.CL / cs.LG)" },
    sourceUrl: "https://arxiv.org/",
    totalFetched: arxivData.papers.length,
    candidates,
    prompt: buildArxivJsonPrompt(candidates, dateStr),
    maxTokens: LLM_TOKENS_LISTING,
    defaultInsightsTitle: { zh: "前沿研究方向", en: "Research Direction Signals" },
  });
}

export async function saveHfJson(
  hfData: HfData,
  dateStr: string,
  generatedAt: string,
): Promise<ListingReportJson | null> {
  if (!hfData.fetchSuccess || hfData.models.length === 0) {
    console.log("  [ai-hf] No data available, skipping.");
    return null;
  }
  const candidates = extractHfCandidates(hfData);
  return generateAndSaveListing({
    id: "ai-hf",
    dateStr,
    generatedAt,
    title: HF_REPORT.title,
    sourceName: { zh: "Hugging Face Hub", en: "Hugging Face Hub" },
    sourceUrl: "https://huggingface.co/models",
    totalFetched: hfData.models.length,
    candidates,
    prompt: buildHfJsonPrompt(candidates, dateStr),
    maxTokens: LLM_TOKENS_LISTING,
    defaultInsightsTitle: { zh: "开源模型趋势", en: "Open-Weights Ecosystem Signals" },
  });
}

export async function saveCommunityJson(
  devtoData: DevtoData,
  lobstersData: LobstersData,
  dateStr: string,
  generatedAt: string,
): Promise<ListingReportJson | null> {
  const candidates = extractCommunityCandidates(devtoData, lobstersData);
  if (candidates.length === 0) {
    console.log("  [ai-community] No data available, skipping.");
    return null;
  }
  return generateAndSaveListing({
    id: "ai-community",
    dateStr,
    generatedAt,
    title: COMMUNITY_REPORT.title,
    sourceName: { zh: "Dev.to & Lobste.rs", en: "Dev.to & Lobste.rs" },
    sourceUrl: "https://dev.to/t/ai",
    totalFetched: devtoData.articles.length + lobstersData.stories.length,
    candidates,
    prompt: buildCommunityJsonPrompt(candidates, dateStr),
    maxTokens: LLM_TOKENS_LISTING,
    defaultInsightsTitle: { zh: "开发者社区观察", en: "Developer Community Pulse" },
  });
}

export async function saveWebJson(
  webResults: WebFetchResult[],
  webState: WebState,
  dateStr: string,
  generatedAt: string,
): Promise<ListingReportJson | null> {
  const candidates = extractWebCandidates(webResults);
  let report: ListingReportJson | null = null;
  if (candidates.length > 0) {
    report = await generateAndSaveListing({
      id: "ai-web",
      dateStr,
      generatedAt,
      title: WEB_REPORT.title,
      sourceName: { zh: "Anthropic & OpenAI 官网", en: "Anthropic & OpenAI Official" },
      sourceUrl: "https://www.anthropic.com/news",
      totalFetched: candidates.length,
      candidates,
      prompt: buildWebJsonPrompt(candidates, dateStr),
      maxTokens: LLM_TOKENS_WEB,
      defaultInsightsTitle: { zh: "大厂官方动向", en: "Lab Announcements & Signals" },
    });
  } else {
    console.log("  [ai-web] No new content detected, skipping.");
  }
  saveWebState(webState);
  console.log("  [ai-web] State saved.");
  return report;
}
