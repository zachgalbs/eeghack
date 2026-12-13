"use client";
import type { ReactNode } from "react";
import { QUIET_BELOW } from "@/mock/config";
import { isOpen, isQuiet, membersAround, metresBetween, monthsSinceOpening, type BiltState, type Venue } from "@/mock/data";
import { useShowSources, type Claim } from "@/lib/rep";

export const EASE_OUT = [0.16, 1, 0.3, 1] as const;

/** Where a card's data came from: LIVE (and the Bilt tool) or MOCK. */
/** LIVE: fetched now from a tool. CITED: a published figure with its source. MOCK: made up, from src/mock. */
export type Source = { live: string } | { cited: string } | "mock";

export function Tag({ source }: { source: Source }) {
  const live = source !== "mock" && "live" in source;
  const label = source === "mock" ? "MOCK" : "live" in source ? `LIVE · ${source.live}` : `CITED · ${source.cited}`;
  return (
    <span className="rep-tag" data-live={live || undefined} data-cited={(source !== "mock" && "cited" in source) || undefined}>
      <span aria-hidden className="rep-tag__dot" />
      {label}
    </span>
  );
}

/** A card with its data source tagged in the bottom-left corner (shown when Sources is on). `plain` is a section with a rule above it, `tint` a soft teal block. */
export function Card({ source, children, className = "", as: As = "section", variant = "card" }: { source: Source | Source[]; children: ReactNode; className?: string; as?: "section" | "div" | "li"; variant?: "card" | "plain" | "tint" }) {
  const sources = Array.isArray(source) ? source : [source];
  return (
    <As className={`rep-card ${variant === "card" ? "" : `rep-card--${variant}`} ${className}`}>
      {children}
      <div className="rep-card__tags">{sources.map((s, i) => <Tag key={i} source={s} />)}</div>
    </As>
  );
}

export const BILT_LABEL: Record<BiltState, string> = { "not-on-bilt": "Not on Bilt", bookable: "Bookable only", earns: "Earns points" };
export const price = (n: number) => "$".repeat(n);

export interface Ranked { venue: Venue; metres: number; minutes: number; score: number; reasons: string[]; quiet: boolean; recent: boolean; members: number; claim?: Claim }

/** What the map shows: independent, not on Bilt yet, open now, within the radius. Best fit first: quiet now, recently opened, many members nearby. */
export function rankByFit(venues: Venue[], here: { lat: number; lng: number }, radiusM: number, hour: number, claims: Map<string, Claim>, walkPerMin: number): Ranked[] {
  const rows = venues
    .filter((v) => v.independent && v.bilt === "not-on-bilt" && isOpen(v, hour))
    .map((v) => ({ v, metres: metresBetween(here, v) }))
    .filter((x) => x.metres <= radiusM)
    .map(({ v, metres }) => ({ venue: v, metres, members: membersAround(v, v.cuisine, 10).rings[10] }));
  const most = Math.max(1, ...rows.map((r) => r.members));
  return rows
    .map(({ venue: v, metres, members }) => {
      const quiet = isQuiet(v, hour);
      const recent = monthsSinceOpening(v) < 12;
      const reasons: string[] = [];
      let score = 0;
      if (quiet) { score += 2; reasons.push("Quiet now"); } else if (v.busy[hour] > QUIET_BELOW + 30) score -= 1;
      if (recent) { score += 1.5; reasons.push("Opened recently"); }
      score += 2 * (members / most);
      if (members / most > 0.66) reasons.push(`${members.toLocaleString()} members nearby`);
      return { venue: v, metres, minutes: Math.max(1, Math.round(metres / walkPerMin)), score, reasons, quiet, recent, members, claim: claims.get(v.id) };
    })
    .sort((a, b) => b.score - a.score);
}

export const mapsLinks = (v: Venue) => ({
  google: `https://www.google.com/maps/dir/?api=1&destination=${v.lat},${v.lng}&travelmode=walking`,
  apple: `https://maps.apple.com/?daddr=${v.lat},${v.lng}&dirflg=w`,
});

export const PILL = "inline-flex h-12 items-center justify-center gap-2 rounded-full px-5 text-[15px] font-medium transition-[transform,opacity] active:scale-[0.97] disabled:opacity-40";

/** A cuisine for use mid-sentence: "Italian" stays capitalised, "Wine bar" becomes "wine bar". */
export const cuisineWord = (c: string) => (["Coffee & bakery", "Vegan", "Wine bar"].includes(c) ? c.toLowerCase() : c);

/** Shows or hides the LIVE, MOCK and CITED tags everywhere. */
export function SourcesToggle({ className = "" }: { className?: string }) {
  const [on, setOn] = useShowSources();
  return (
    <button onClick={() => setOn(!on)} aria-pressed={on} className={`text-sm text-[var(--muted-ink)] underline-offset-4 hover:underline ${className}`}>
      {on ? "Hide sources" : "Show sources"}
    </button>
  );
}
