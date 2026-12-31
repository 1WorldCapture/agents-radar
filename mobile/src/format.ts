import { UI_STRINGS } from "./i18n";
import type { Lang, ListingMetrics } from "./types";

/** Metric chips for a listing item, most telling first. Zero and missing values are left out. */
export function formatMetricsList(m: ListingMetrics): string[] {
  const chips: string[] = [];
  if (m.starsToday) chips.push(`+${m.starsToday.toLocaleString()} ★ today`);
  if (m.stars) chips.push(`★ ${m.stars.toLocaleString()}`);
  if (m.points) chips.push(`▲ ${m.points.toLocaleString()}`);
  if (m.votes) chips.push(`▲ ${m.votes} votes`);
  if (m.likes) chips.push(`♥ ${m.likes.toLocaleString()}`);
  if (m.downloads) chips.push(`↓ ${m.downloads.toLocaleString()}`);
  if (m.reactions) chips.push(`♥ ${m.reactions}`);
  if (m.comments) chips.push(`💬 ${m.comments}`);
  if (m.readingTimeMinutes) chips.push(`${m.readingTimeMinutes} min`);
  return chips;
}

/** Digest dates are China Standard Time calendar days, like the pipeline's toCstDateStr. */
function cstDate(daysAgo: number): string {
  return new Date(Date.now() + 8 * 3_600_000 - daysAgo * 86_400_000).toISOString().slice(0, 10);
}

export function isToday(date: string): boolean {
  return date === cstDate(0);
}

/** "Today", "Yesterday", or MM-DD for older digests. */
export function dateLabel(date: string, lang: Lang): string {
  if (date === cstDate(0)) return UI_STRINGS[lang].today;
  if (date === cstDate(1)) return UI_STRINGS[lang].yesterday;
  return date.slice(5);
}
