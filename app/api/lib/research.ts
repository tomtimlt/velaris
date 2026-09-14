/**
 * Groups the news feed into trading sessions.
 *
 * A recap answers "what happened while I was asleep", so the unit is the
 * session rather than the calendar day: an Asian session and the New York
 * session that follows it are different stories even though they share a
 * date. Built from the same headlines the feed already carries — nothing
 * here writes prose the sources did not publish.
 */
import type { FeedItem } from "./rss";
import { tagsFor, type Tag } from "./assetTags";

export type Session = "asia" | "europe" | "us";

export const SESSION_LABEL: Record<Session, string> = {
  asia: "Asia",
  europe: "London",
  us: "NYC",
};

/**
 * Session a timestamp belongs to, with the date that session is filed under.
 *
 * The FX week opens with Sydney and Wellington at roughly 21:00 UTC, so the
 * late-evening hours belong to the *next* day's Asian session rather than
 * closing out the day that is ending — which is how a desk reads them.
 */
export function sessionOf(iso: string): { date: string; session: Session } {
  const d = new Date(iso);
  const hour = d.getUTCHours();

  if (hour >= 21) {
    const next = new Date(d.getTime() + 86400_000);
    return { date: next.toISOString().slice(0, 10), session: "asia" };
  }

  const date = d.toISOString().slice(0, 10);
  if (hour < 7) return { date, session: "asia" };
  if (hour < 13) return { date, session: "europe" };
  return { date, session: "us" };
}

export type RecapItem = {
  title: string;
  url: string;
  ts: string;
  source: string;
  urgent: boolean;
};

export type Recap = {
  /** Stable key, e.g. "2026-08-26-us". */
  id: string;
  date: string;
  session: Session;
  label: string;
  /** The session's lead story. */
  headline: string;
  url: string;
  /** Newest timestamp in the session — when the recap effectively closes. */
  ts: string;
  items: RecapItem[];
  tags: Tag[];
  count: number;
  /** Extractive brief of the session's lead headlines. */
  brief: string;
};

/** Session ordering within a day, newest-first for display. */
const ORDER: Record<Session, number> = { asia: 0, europe: 1, us: 2 };

const MAX_TAGS = 5;
const MAX_ITEMS = 12;

/** Two-to-four sentence brief from the session's lead headlines. */
export function sessionBrief(items: { title: string }[]): string {
  const titles = items
    .slice(0, 4)
    .map((i) => i.title.replace(/\s+/g, " ").replace(/[.…]+$/g, "").trim())
    .filter(Boolean);
  if (titles.length === 0) return "";
  return `${titles.map((t) => t.replace(/[.!?]$/, "")).join(". ")}.`;
}


/**
 * One recap per session present in the feed, newest first.
 *
 * The lead story is the newest urgent headline of the session, falling back
 * to the newest of any kind: urgency is the only signal the feed carries
 * about which of two hundred headlines actually mattered.
 */
export function buildRecaps(
  items: FeedItem[],
  /**
   * Sessions carrying fewer stories than this are dropped. A session with
   * one headline is not a recap of anything, and the feeds retain roughly
   * two days so the oldest sessions arrive as fragments. Defaults to no
   * filtering; the router sets the display threshold.
   */
  minItems = 1,
): Recap[] {
  const groups = new Map<string, { date: string; session: Session; items: FeedItem[] }>();

  for (const item of items) {
    if (!item.ts || Number.isNaN(Date.parse(item.ts))) continue;
    const { date, session } = sessionOf(item.ts);
    const id = `${date}-${session}`;
    const g = groups.get(id) ?? { date, session, items: [] };
    g.items.push(item);
    groups.set(id, g);
  }

  const recaps: Recap[] = [];
  for (const [id, g] of groups) {
    const sorted = [...g.items].sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts));
    if (sorted.length < minItems) continue;
    const lead = sorted.find((i) => i.urgent) ?? sorted[0];
    if (!lead) continue;

    const tags = new Map<string, Tag>();
    for (const i of sorted) {
      for (const t of tagsFor(i.title)) {
        if (!tags.has(t.id)) tags.set(t.id, t);
      }
    }

    recaps.push({
      id,
      date: g.date,
      session: g.session,
      label: SESSION_LABEL[g.session],
      headline: lead.title,
      url: lead.url,
      ts: sorted[0].ts,
      items: sorted.slice(0, MAX_ITEMS).map((i) => ({
        title: i.title,
        url: i.url,
        ts: i.ts,
        source: i.source,
        urgent: i.urgent,
      })),
      tags: [...tags.values()].slice(0, MAX_TAGS),
      count: sorted.length,
      brief: sessionBrief(sorted),
    });
  }

  // Newest day first, and within a day the latest session first.
  recaps.sort((a, b) =>
    a.date === b.date ? ORDER[b.session] - ORDER[a.session] : b.date.localeCompare(a.date),
  );
  return recaps;
}
