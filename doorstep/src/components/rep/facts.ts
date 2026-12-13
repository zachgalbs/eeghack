// Member aggregates for one venue, shared by the prep screen and the pitch. Counts and shares only.
import { hourLabel, isOpen, isQuiet, membersAround, metresBetween, monthsSinceOpening, quietWindows, VENUES, type Venue } from "@/mock/data";

export interface Facts {
  rings: Record<number, number>;
  /** Members who love this cuisine within 5, 10 and 20 minutes. */
  lovers: Record<number, number>;
  /** Share within 10 minutes comfortable at each price tier. */
  priceShare: number[];
  /** Share within 10 minutes comfortable at this venue's tier or above. */
  atOrAbovePrice: number;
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
