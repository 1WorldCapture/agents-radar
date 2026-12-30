/**
 * agents-radar: structured JSON daily digest generator for the AI open-source ecosystem.
 *
 * Emits bilingual (`{ zh, en }`) JSON documents under `digests/YYYY-MM-DD/`:
 *   - overview.json      (daily highlights + quick summary across all reports)
 *   - highlights.json    (legacy-compatible highlights map for notifications)
 *   - ai-cli.json        (tracked CLI tools + cross-tool comparison)
 *   - ai-infra.json      (tracked AI infra repos + cross-project comparison)
 *   - ai-trending.json   (GitHub Trending + AI topic search)
 *   - ai-hn.json         (Hacker News top AI stories)
 *   - ai-ph.json         (Product Hunt AI products)
 *   - ai-arxiv.json      (ArXiv cs.AI / cs.CL / cs.LG papers)
 *   - ai-hf.json         (Hugging Face weekly trending models, Mondays)
 *   - ai-community.json  (Dev.to + Lobste.rs AI discussions)
 *   - ai-web.json        (Anthropic + OpenAI official updates)
 *
 * Env vars:
 *   LLM_PROVIDER        - "anthropic" | "openai" | "github-copilot" | "openrouter" | "deepseek" | "qwen"
 *   GITHUB_TOKEN        - GitHub token for API access
 */

import { type RepoFetch, fetchRecentItems, fetchRecentReleases, fetchRecentDiscussions } from "./github.ts";
import { buildRepoJsonPrompt, buildComparisonJsonPrompt } from "./json-prompts.ts";
import {
  buildRepoDigestJson,
  buildRepoGroupReportJson,
  buildDailyOverview,
  buildLegacyHighlights,
  type LlmRepoPayload,
  type LlmComparisonPayload,
} from "./json-builders.ts";
import {
  callLlmJson,
  saveTrendingJson,
  saveHnJson,
  savePhJson,
  saveArxivJson,
  saveHfJson,
  saveCommunityJson,
  saveWebJson,
} from "./json-savers.ts";
import {
  saveFile,
  LLM_TOKENS_DEFAULT,
  LLM_TOKENS_LISTING,
  assertLlmHealthy,
  reportLlmHealth,
  llmHealthLine,
} from "./report.ts";
import { loadWebState, fetchSiteContent, type WebFetchResult, type WebState } from "./web.ts";
import { fetchTrendingData, type TrendingData } from "./trending.ts";
import { fetchHnData, type HnData } from "./hn.ts";
import { fetchPhData, type PhData } from "./ph.ts";
import { fetchArxivData, type ArxivData } from "./arxiv.ts";
import { fetchHfData, type HfData } from "./hf.ts";
import { fetchDevtoData, type DevtoData } from "./devto.ts";
import { fetchLobstersData, type LobstersData } from "./lobsters.ts";
import { loadConfig } from "./config.ts";
import { toCstDateStr, weekdayOf } from "./date.ts";
import { CLI_REPORT, INFRA_REPORT } from "./i18n.ts";
import type { DigestReportJson, RepoDigestJson } from "./schema.ts";

// ---------------------------------------------------------------------------
// Repo config — loaded from config.yml, falls back to built-in defaults
// ---------------------------------------------------------------------------

const { cliRepos: CLI_REPOS, infraRepos: INFRA_REPOS } = loadConfig();

/** Hugging Face trending models report runs on Mondays (CST). */
const HF_REPORT_WEEKDAY = 1;

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

// ---------------------------------------------------------------------------
// Phase 1: Fetch all data sources in parallel
// ---------------------------------------------------------------------------

async function fetchAllData(
  since: Date,
  webState: WebState,
  fetchHf: boolean,
): Promise<{
  fetched: RepoFetch[];
  webResults: WebFetchResult[];
  trendingData: TrendingData;
  hnData: HnData;
  phData: PhData;
  arxivData: ArxivData;
  hfData: HfData;
  devtoData: DevtoData;
  lobstersData: LobstersData;
}> {
  const allConfigs = [...CLI_REPOS, ...INFRA_REPOS];
  console.log(
    `  Tracking: ${allConfigs.map((r) => r.id).join(", ")}, web, trending, hn, ph, arxiv, ` +
      `${fetchHf ? "hf, " : ""}devto, lobsters`,
  );

  const [fetched, webResults, trendingData, hnData, phData, arxivData, hfData, devtoData, lobstersData] =
    await Promise.all([
      Promise.all(
        allConfigs.map(async (cfg) => {
          try {
            const [issuesRaw, prs, releases, discussions] = await Promise.all([
              fetchRecentItems(cfg, "issues", since),
              fetchRecentItems(cfg, "pulls", since),
              fetchRecentReleases(cfg.repo, since),
              cfg.discussions ? fetchRecentDiscussions(cfg.repo, since) : Promise.resolve([]),
            ]);
            const issues = issuesRaw.filter((i) => !i.pull_request);
            console.log(
              `  [${cfg.id}] issues: ${issues.length}, prs: ${prs.length}, releases: ${releases.length}` +
                (cfg.discussions ? `, discussions: ${discussions.length}` : ""),
            );
            return { cfg, issues, prs, releases, discussions };
          } catch (err) {
            console.error(`  [${cfg.id}] fetch failed: ${err}`);
            return { cfg, issues: [], prs: [], releases: [], discussions: [] };
          }
        }),
      ),
      Promise.all([
        fetchSiteContent("anthropic", webState).catch((err): WebFetchResult => {
          console.error(`  [web/anthropic] fetch failed: ${err}`);
          return {
            site: "anthropic",
            siteName: "Anthropic (Claude)",
            isFirstRun: false,
            newItems: [],
            totalDiscovered: 0,
          };
        }),
        fetchSiteContent("openai", webState).catch((err): WebFetchResult => {
          console.error(`  [web/openai] fetch failed: ${err}`);
          return { site: "openai", siteName: "OpenAI", isFirstRun: false, newItems: [], totalDiscovered: 0 };
        }),
      ]),
      fetchTrendingData().catch(
        (): TrendingData => ({
          trendingRepos: [],
          searchRepos: [],
          trendingFetchSuccess: false,
        }),
      ),
      fetchHnData().catch((): HnData => ({ stories: [], fetchSuccess: false })),
      fetchPhData().catch((): PhData => ({ products: [], fetchSuccess: false })),
      fetchArxivData().catch((): ArxivData => ({ papers: [], fetchSuccess: false })),
      fetchHf
        ? fetchHfData().catch((): HfData => ({ models: [], fetchSuccess: false }))
        : Promise.resolve<HfData>({ models: [], fetchSuccess: false }),
      fetchDevtoData().catch((): DevtoData => ({ articles: [], fetchSuccess: false })),
      fetchLobstersData().catch((): LobstersData => ({ stories: [], fetchSuccess: false })),
    ]);

  return {
    fetched,
    webResults,
    trendingData,
    hnData,
    phData,
    arxivData,
    hfData,
    devtoData,
    lobstersData,
  };
}

// ---------------------------------------------------------------------------
// Phase 2: Per-repo structured bilingual JSON summaries
// ---------------------------------------------------------------------------

async function summarizeRepoJson(
  fetched: RepoFetch,
  dateStr: string,
  domain: "cli" | "infra",
): Promise<RepoDigestJson> {
  const { cfg, issues, prs, releases, discussions } = fetched;
  if (!issues.length && !prs.length && !releases.length && !discussions.length) {
    console.log(`  [${cfg.id}] No activity, skipping LLM call`);
    return buildRepoDigestJson(fetched, null, "no_activity");
  }

  console.log(`  [${cfg.id}] Calling LLM for bilingual JSON summary...`);
  const prompt = buildRepoJsonPrompt(cfg, issues, prs, releases, discussions, dateStr, domain);
  const payload = await callLlmJson<LlmRepoPayload>(cfg.id, prompt, LLM_TOKENS_DEFAULT);
  return buildRepoDigestJson(fetched, payload, payload ? "ok" : "failed");
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  requireEnv("GITHUB_TOKEN");

  const now = new Date();
  const since = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const dateStr = toCstDateStr(now);
  const generatedAt = now.toISOString();

  const providerName = process.env["LLM_PROVIDER"] ?? "anthropic";
  const isHfWeek = weekdayOf(dateStr) === HF_REPORT_WEEKDAY;
  console.log(
    `[${generatedAt}] Starting JSON-only digest | date: ${dateStr} | provider: ${providerName} | HF weekly: ${isHfWeek ? "yes" : "no"}`,
  );

  // 1. Fetch all raw data in parallel
  const webState = loadWebState();
  const { fetched, webResults, trendingData, hnData, phData, arxivData, hfData, devtoData, lobstersData } =
    await fetchAllData(since, webState, isHfWeek);

  const infraIds = new Set(INFRA_REPOS.map((r) => r.id));
  const fetchedCli = fetched.filter((f) => !infraIds.has(f.cfg.id));
  const fetchedInfra = fetched.filter((f) => infraIds.has(f.cfg.id));

  // 2. Per-repo structured summaries (rate-limited to LLM_CONCURRENCY = 3)
  console.log("  Generating per-repo bilingual JSON summaries...");
  const [cliRepos, infraRepos] = await Promise.all([
    Promise.all(fetchedCli.map((f) => summarizeRepoJson(f, dateStr, "cli"))),
    Promise.all(fetchedInfra.map((f) => summarizeRepoJson(f, dateStr, "infra"))),
  ]);

  assertLlmHealthy("summary");

  // 3. Cross-repo comparative analyses
  console.log("  Generating cross-project bilingual JSON comparisons...");
  const [cliComparison, infraComparison] = await Promise.all([
    callLlmJson<LlmComparisonPayload>(
      "cli-comparison",
      buildComparisonJsonPrompt(cliRepos, dateStr, "cli"),
      LLM_TOKENS_LISTING,
    ),
    callLlmJson<LlmComparisonPayload>(
      "infra-comparison",
      buildComparisonJsonPrompt(infraRepos, dateStr, "infra"),
      LLM_TOKENS_LISTING,
    ),
  ]);

  const cliReport = buildRepoGroupReportJson({
    id: "ai-cli",
    date: dateStr,
    generatedAt,
    title: CLI_REPORT.title,
    repos: cliRepos,
    llmComparison: cliComparison,
  });

  const infraReport = buildRepoGroupReportJson({
    id: "ai-infra",
    date: dateStr,
    generatedAt,
    title: INFRA_REPORT.title,
    repos: infraRepos,
    llmComparison: infraComparison,
  });

  console.log(`  Saved ${saveFile(JSON.stringify(cliReport, null, 2) + "\n", dateStr, "ai-cli.json")}`);
  console.log(`  Saved ${saveFile(JSON.stringify(infraReport, null, 2) + "\n", dateStr, "ai-infra.json")}`);

  // 4. Listing reports (JSON-only)
  if (!isHfWeek) {
    console.log("  [ai-hf] Weekly report — not scheduled today, skipping.");
  }

  const listingResults = await Promise.all([
    saveTrendingJson(trendingData, dateStr, generatedAt),
    saveHnJson(hnData, dateStr, generatedAt),
    savePhJson(phData, dateStr, generatedAt),
    saveArxivJson(arxivData, dateStr, generatedAt),
    isHfWeek ? saveHfJson(hfData, dateStr, generatedAt) : Promise.resolve(null),
    saveCommunityJson(devtoData, lobstersData, dateStr, generatedAt),
    saveWebJson(webResults, webState, dateStr, generatedAt),
  ]);

  assertLlmHealthy("report");

  // 5. Assemble overview.json + highlights.json deterministically (0 extra LLM calls)
  const allReports: DigestReportJson[] = [
    cliReport,
    infraReport,
    ...listingResults.filter((r): r is NonNullable<typeof r> => r !== null),
  ];

  const overview = buildDailyOverview(dateStr, generatedAt, allReports);
  const overviewPath = saveFile(JSON.stringify(overview, null, 2) + "\n", dateStr, "overview.json");
  console.log(`  Saved ${overviewPath} (${overview.reports.length} report cards)`);

  const legacyHighlights = buildLegacyHighlights(overview);
  const highlightsPath = saveFile(
    JSON.stringify(legacyHighlights, null, 2) + "\n",
    dateStr,
    "highlights.json",
  );
  console.log(`  Saved ${highlightsPath}`);

  reportLlmHealth();
  console.log("Done!");
}

main().catch((err) => {
  console.error(err);
  console.error(`  [llm] ${llmHealthLine()}`);
  process.exit(1);
});
