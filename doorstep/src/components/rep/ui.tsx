"use client";
import type { ReactNode } from "react";
import { isQuiet, metresBetween, monthsSinceOpening, type BiltState, type Venue } from "@/mock/data";
import { useShowSources, type Claim } from "@/lib/rep";

export const EASE_OUT = [0.16, 1, 0.3, 1] as const;

/** Where a card's data came from: LIVE (and the Bilt tool) or MOCK. */
/** LIVE: fetched now from a tool. CITED: a published figure with its source. MOCK: made up, from src/mock. */
export type Source = { live: string } | { cited: string } | "mock";

export function Tag({ source }: { source: Source }) {
  const live = source !== "mock" && "live" in source;
  const label = source === "mock" ? "MOCK" : "live" in source ? `LIVE · ${source.live}` : `CITED · ${source.cited}`;
  return (
    <span className="rep-tag" data-mock={source === "mock" || undefined} data-live={live || undefined} data-cited={(source !== "mock" && "cited" in source) || undefined}>
      <span aria-hidden className="rep-tag__dot" />
      {label}
    </span>
  );
}

/** Marks one made-up value inline, e.g. a price or a busy hour. */
export const Mock = ({ className = "" }: { className?: string }) => <span className={`rep-mock ${className}`} title="Made up for the demo: no real source yet">MOCK</span>;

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

/** `mock`: drawn from made-up data, shown with a MOCK mark. */
export interface Reason { text: string; mock?: boolean }
export interface Ranked { venue: Venue; metres: number; minutes: number; score: number; reasons: Reason[]; quiet: boolean; recent: boolean; claim?: Claim }

/**
 * What the map shows: real leads (independent, not on Bilt) within the radius, best lead first by Zach's score out of 100.
 * Reasons are real (rating, a Bilt neighbour, a recent opening on city records) except "Quiet now", which comes from mock busy hours.
 */
export function rankByFit(venues: Venue[], here: { lat: number; lng: number }, radiusM: number, hour: number, claims: Map<string, Claim>, walkPerMin: number): Ranked[] {
  return venues
    .filter((v) => v.independent && v.bilt === "not-on-bilt")
    .map((v) => ({ v, metres: metresBetween(here, v) }))
    .filter((x) => x.metres <= radiusM)
    .map(({ v, metres }) => {
      const quiet = isQuiet(v, hour);
      const recent = v.openedIsReal && monthsSinceOpening(v) < 12;
      const near = v.signals.find((s) => s.key === "neighbor" && s.points > 0);
      const reasons: Reason[] = [];
      if (v.rating !== undefined) reasons.push({ text: `${v.rating}★ · ${(v.reviews ?? 0).toLocaleString()} reviews` });
      if (near) reasons.push({ text: near.fact.replace(/ is on Bilt, /, " on Bilt ") });
      if (recent) reasons.push({ text: "Opened this year" });
      if (quiet) reasons.push({ text: "Quiet now", mock: true });
      return { venue: v, metres, minutes: Math.max(1, Math.round(metres / walkPerMin)), score: v.score, reasons, quiet, recent, claim: claims.get(v.id) };
    })
    .sort((a, b) => b.score - a.score || a.metres - b.metres);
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
