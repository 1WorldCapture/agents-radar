import type {
  BilingualText,
  DigestReportJson,
  ListingItemJson,
  ListingMetrics,
  OverviewReportCard,
  ReportId,
} from "./types";

/** Channels in the order their picks take turns, so no single source fills the home screen. */
const TURN_ORDER: ReportId[] = [
  "ai-hn",
  "ai-trending",
  "ai-infra",
  "ai-cli",
  "ai-arxiv",
  "ai-community",
  "ai-ph",
  "ai-hf",
  "ai-web",
];

export interface DeckItem {
  /** `${date}/${reportId}/${itemId}`, the key AppContext uses to remember seen items. */
  key: string;
  reportId: ReportId;
  item: ListingItemJson;
}

export type Signal =
  | { kind: "item"; key: string; reportId: ReportId; deck: DeckItem }
  | { kind: "repo"; key: string; reportId: ReportId; text: BilingualText };

export type DayReports = Partial<Record<ReportId, DigestReportJson>>;

/** Popularity within one source; sources use different metrics, so only compare within a source. */
function heat(m: ListingMetrics): number {
  return (
    m.points ??
    m.starsToday ??
    m.votes ??
    m.likes ??
    m.downloads ??
    m.stars ??
    (m.reactions ?? 0) + (m.comments ?? 0)
  );
}

/** Takes the first item of each queue, then the second of each, and so on. */
function takeTurns<T>(queues: T[][], limit = Infinity): T[] {
  const out: T[] = [];
  for (let round = 0; out.length < limit && queues.some((q) => q.length > round); round++) {
    for (const q of queues) {
      const next = q[round];
      if (next !== undefined && out.length < limit) out.push(next);
    }
  }
  return out;
}

function featuredQueue(date: string, id: ReportId, report: DigestReportJson | undefined): DeckItem[] {
  if (report?.kind !== "listing") return [];
  return report.items
    .filter((item) => item.featured)
    .sort((a, b) => heat(b.metrics) - heat(a.metrics))
    .map((item) => ({ key: `${date}/${id}/${item.id}`, reportId: id, item }));
}

/** Every featured item of the day's subscribed listing channels, hottest first within each source. */
export function buildDeck(date: string, reports: DayReports, channels: ReportId[]): DeckItem[] {
  const ids = TURN_ORDER.filter((id) => channels.includes(id));
  return takeTurns(ids.map((id) => featuredQueue(date, id, reports[id])));
}

/**
 * The home screen's top picks: featured items from listing channels and the
 * lead highlight of each repo channel, taking turns across sources.
 */
export function buildSignals(
  date: string,
  cards: OverviewReportCard[],
  reports: DayReports,
  channels: ReportId[],
  limit = 5,
): Signal[] {
  const ids = TURN_ORDER.filter((id) => channels.includes(id));
  const queues = ids.map((id): Signal[] => {
    const card = cards.find((c) => c.id === id);
    if (card?.kind === "repo") {
      const lead = card.highlights[0];
      return lead ? [{ kind: "repo", key: `${date}/${id}/highlight`, reportId: id, text: lead }] : [];
    }
    return featuredQueue(date, id, reports[id]).map((deck) => ({
      kind: "item",
      key: deck.key,
      reportId: id,
      deck,
    }));
  });
  return takeTurns(queues, limit);
}

/** One line per channel, skipping a highlight already shown as a signal. */
export function channelLine(card: OverviewReportCard, signals: Signal[]): BilingualText {
  const shown = new Set(signals.flatMap((s) => (s.kind === "repo" ? [s.text.zh] : [])));
  return card.highlights.find((h) => !shown.has(h.zh)) ?? card.tldr;
}
