import fs from "node:fs";
import path from "node:path";
import { REPORT_LABELS } from "./i18n.ts";
import {
  REPORT_ORDER,
  SCHEMA_VERSION,
  type DigestReportJson,
  type Manifest,
  type ManifestDateEntry,
  type ReportId,
} from "./schema.ts";

const DIGESTS_DIR = "digests";
const MANIFEST_PATH = "manifest.json";
const FEED_PATH = "feed.xml";
const SITE_URL = (process.env["PAGES_URL"] || "https://1worldcapture.github.io/agents-radar").replace(
  /\/$/,
  "",
);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_FEED_ITEMS = 30;

interface ReportContent {
  summary: string;
  fullHtml: string;
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function toRfc822(date: Date): string {
  return (
    `${DAYS[date.getUTCDay()]}, ${String(date.getUTCDate()).padStart(2, "0")} ` +
    `${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()} ` +
    `${String(date.getUTCHours()).padStart(2, "0")}:${String(date.getUTCMinutes()).padStart(2, "0")}:${String(date.getUTCSeconds()).padStart(2, "0")} +0000`
  );
}

export function escapeXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function getJsonReportContent(date: string, reportId: ReportId): ReportContent {
  const filePath = path.join(DIGESTS_DIR, date, `${reportId}.json`);
  try {
    const data = JSON.parse(fs.readFileSync(filePath, "utf-8")) as DigestReportJson;
    const tldr = data.tldr?.zh || data.tldr?.en || "";
    const bullets = (data.highlights ?? []).map((h) => `<li>${escapeXml(h.zh || h.en)}</li>`).join("");

    let bodyHtml = `<p>${escapeXml(tldr)}</p>`;
    if (bullets) bodyHtml += `<ul>${bullets}</ul>`;

    if (data.kind === "listing" && data.items?.length) {
      const itemsHtml = data.items
        .slice(0, 10)
        .map(
          (i) =>
            `<li><a href="${escapeXml(i.url)}"><strong>${escapeXml(i.title.zh || i.title.en)}</strong></a> — ${escapeXml(i.summary.zh || i.summary.en)}</li>`,
        )
        .join("");
      bodyHtml += `<ol>${itemsHtml}</ol>`;
    } else if (data.kind === "repo" && data.repos?.length) {
      const reposHtml = data.repos
        .map(
          (r) =>
            `<li><a href="${escapeXml(r.url)}"><strong>${escapeXml(r.name)}</strong></a> (${r.stats.issues} issues, ${r.stats.prs} PRs, ${r.stats.releases} releases) — ${escapeXml(r.tldr.zh || r.tldr.en)}</li>`,
        )
        .join("");
      bodyHtml += `<ul>${reposHtml}</ul>`;
    }

    const summary = tldr.length > 500 ? tldr.slice(0, 500) + "..." : tldr;
    const safeHtml = bodyHtml.replace(/]]>/g, "]]]]><![CDATA[");
    return {
      summary: escapeXml(summary),
      fullHtml: `<![CDATA[${safeHtml}]]>`,
    };
  } catch {
    const label = REPORT_LABELS[reportId] ?? reportId;
    const title = `${label} ${date}`;
    return {
      summary: escapeXml(title),
      fullHtml: `<![CDATA[${escapeXml(title)}]]>`,
    };
  }
}

async function main(): Promise<void> {
  const entries: ManifestDateEntry[] = fs
    .readdirSync(DIGESTS_DIR)
    .filter((name) => DATE_RE.test(name) && fs.statSync(path.join(DIGESTS_DIR, name)).isDirectory())
    .sort()
    .reverse()
    .map((date) => {
      const reports = REPORT_ORDER.filter((r) => fs.existsSync(path.join(DIGESTS_DIR, date, `${r}.json`)));
      const hasOverview = fs.existsSync(path.join(DIGESTS_DIR, date, "overview.json"));
      return { date, reports, hasOverview };
    })
    .filter((e) => e.reports.length > 0);

  const manifest: Manifest = {
    schemaVersion: SCHEMA_VERSION,
    generated: new Date().toISOString(),
    dates: entries,
  };

  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + "\n");
  console.log(`manifest.json updated: ${entries.length} dates`);

  // ── RSS Feed (generated from structured JSON reports) ───────────────────────

  const feedItems: Array<{ date: string; report: ReportId }> = [];
  outer: for (const entry of entries) {
    for (const report of entry.reports) {
      feedItems.push({ date: entry.date, report });
      if (feedItems.length >= MAX_FEED_ITEMS) break outer;
    }
  }

  const buildDate = toRfc822(new Date());
  const itemXmlChunks: string[] = [];
  for (const { date, report } of feedItems) {
    const label = REPORT_LABELS[report] ?? report;
    const title = `${label} ${date}`;
    const link = `${SITE_URL}/#${date}/${report}`;
    const parts = date.split("-").map(Number);
    const pubDate = toRfc822(new Date(Date.UTC(parts[0]!, parts[1]! - 1, parts[2]!)));
    const content = getJsonReportContent(date, report);
    itemXmlChunks.push(
      [
        "    <item>",
        `      <title>${escapeXml(title)}</title>`,
        `      <link>${escapeXml(link)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
        `      <pubDate>${pubDate}</pubDate>`,
        `      <description>${content.summary}</description>`,
        `      <content:encoded>${content.fullHtml}</content:encoded>`,
        "    </item>",
      ].join("\n"),
    );
  }
  const itemsXml = itemXmlChunks.join("\n");

  const feedXml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">\n` +
    `  <channel>\n` +
    `    <title>agents-radar</title>\n` +
    `    <link>${SITE_URL}</link>\n` +
    `    <description>AI 开源生态每日简报 · Daily AI ecosystem digest</description>\n` +
    `    <language>zh-CN</language>\n` +
    `    <atom:link href="${SITE_URL}/feed.xml" rel="self" type="application/rss+xml"/>\n` +
    `    <lastBuildDate>${buildDate}</lastBuildDate>\n` +
    (itemsXml ? itemsXml + "\n" : "") +
    `  </channel>\n` +
    `</rss>\n`;

  fs.writeFileSync(FEED_PATH, feedXml);
  console.log(`feed.xml updated: ${feedItems.length} items`);
}

// Run only when executed directly (not imported for testing)
const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith("generate-manifest.ts") || process.argv[1].endsWith("generate-manifest.js"));
if (isDirectRun) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
