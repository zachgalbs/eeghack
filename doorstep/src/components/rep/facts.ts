// Member aggregates for one venue, shared by the prep screen and the pitch. Counts and shares only.
import { LOW_LOCAL_MEMBERS, WALK_M_PER_MIN } from "@/mock/config";
import { hourLabel, isOpen, isQuiet, membersAround, metresBetween, monthsSinceOpening, quietWindows, VENUES, type Venue } from "@/mock/data";

export interface Facts {
  rings: Record<number, number>;
  /** Members who love this cuisine within 5, 10 and 20 minutes. */
  lovers: Record<number, number>;
  /** Share within 10 minutes comfortable at each price tier. */
  priceShare: number[];
  /** Share within 10 minutes comfortable at this venue's tier or above. */
  atOrAbovePrice: number;
  /** Of the members within 10 minutes who love this cuisine: share most comfortable at each tier, and at this tier or above. */
  lovePriceShare: number[];
  loversAtOrAbovePrice: number;
  hourShare: number[];
  /** Share of nearby members' dining that falls in this venue's quiet hours. */
  diningInQuiet: number;
  quiet: Array<[number, number]>;
  buildings: Array<{ name: string; minutes: number }>;
  recent: boolean;
  months: number;
  /** Mock venues near this one that are already on Bilt. */
  neighbours: Array<Venue & { metres: number }>;
}

export function factsFor(v: Venue): Facts {
  const at = (m: number) => membersAround(v, v.cuisine, m);
  const a5 = at(5), a10 = at(10), a20 = at(20);
  const quiet = quietWindows(v);
  const diningInQuiet = a10.hourShare.reduce((s, x, h) => s + (isQuiet(v, h) ? x : 0), 0);
  const months = monthsSinceOpening(v);
  return {
    rings: a10.rings,
    lovers: { 5: a5.loveCuisine, 10: a10.loveCuisine, 20: a20.loveCuisine },
    priceShare: a10.priceShare,
    atOrAbovePrice: a10.priceShare.slice(v.price - 1).reduce((s, x) => s + x, 0),
    lovePriceShare: a10.lovePriceShare,
    loversAtOrAbovePrice: a10.lovePriceShare.slice(v.price - 1).reduce((s, x) => s + x, 0),
    hourShare: a10.hourShare,
    diningInQuiet,
    quiet,
    buildings: a20.buildings,
    recent: months < 12,
    months,
    neighbours: VENUES.filter((o) => o.id !== v.id && o.bilt !== "not-on-bilt")
      .map((o) => ({ ...o, metres: metresBetween(v, o) }))
      .filter((o) => o.metres <= 900)
      .sort((a, b) => a.metres - b.metres),
  };
}

export const windowLabel = ([a, b]: [number, number]) => `${hourLabel(a)}–${hourLabel(b)}`;
export const pct = (x: number) => `${Math.round(x * 100)}%`;
/** Open hours, for charts: [opens, …, closes − 1], wrapping past midnight. */
export const openHours = (v: Venue) => Array.from({ length: 24 }, (_, h) => h).filter((h) => isOpen(v, h)).sort((a, b) => ((a - v.opens + 24) % 24) - ((b - v.opens + 24) % 24));

const TEN_MIN_M = 10 * WALK_M_PER_MIN;
const tier = (p: number) => "$".repeat(p);
const word = (c: string) => (["Coffee & bakery", "Vegan", "Wine bar"].includes(c) ? c.toLowerCase() : c);

/**
 * The gap on Bilt this venue would fill, e.g. "They'd be the only $$ Indian spot on Bilt within 10 min". Among Bilt partners within 10 minutes, the first of cuisine and price,
 * then cuisine, then one of the venue's dietary tags, that none of them share. Null when every slice is taken.
 */
export function whiteSpace(v: Venue): string | null {
  const partners = VENUES.filter((o) => o.id !== v.id && o.bilt !== "not-on-bilt" && metresBetween(v, o) <= TEN_MIN_M);
  const sameCuisine = partners.filter((o) => o.cuisine === v.cuisine);
  if (!sameCuisine.some((o) => o.price === v.price)) return `They'd be the only ${tier(v.price)} ${word(v.cuisine)} spot on Bilt within 10 min`;
  if (!sameCuisine.length) return `They'd be the only ${word(v.cuisine)} spot on Bilt within 10 min`;
  const tag = v.dietary.find((d) => !partners.some((o) => o.dietary.includes(d)));
  return tag ? `They'd be the only ${tag} spot on Bilt within 10 min` : null;
}

/** Which angle to lead with, from public info: quiet hours with members nearby, a recent opening, an existing loyalty program. */
export function leadValue(v: Venue, f: Facts): Array<{ angle: string; why: string }> {
  const out: Array<{ angle: string; why: string }> = [];
  if (f.quiet.length && f.rings[10] >= LOW_LOCAL_MEMBERS) out.push({ angle: "Fill empty hours", why: `Quiet ${f.quiet.map(windowLabel).join(", ")}, with ${f.rings[10].toLocaleString()} members within 10 min.` });
  if (f.recent) out.push({ angle: "New-opening discovery", why: "Opened under a year ago: Bilt puts them in front of members who haven't found them yet." });
  const loyalty = v.programs.find((p) => p.kind === "loyalty");
  if (loyalty) out.push({ angle: "Bilt adds members, doesn't replace it", why: `They run ${loyalty.name}. Bilt brings new guests; their program keeps them.` });
  return out;
}
