// Real restaurants around Stuyvesant Town. Names, addresses and ratings come from Google Maps (via String);
// `status` comes from the Bilt Member MCP. The list is written to spots.json by scripts/sync-doorstep.ts in
// the backend project, and scripts/build-map.cjs fills in each one's place on the map.
import file from "./spots.json";

export type Status = "earns" | "bookable" | "missing";

export interface Spot {
  id: string;
  name: string;
  cuisine: string;
  address: string;
  status: Status;
  x: number; // metres east of Stuyvesant Oval, with the map turned so avenues run up and down
  y: number; // metres south
  lat: number; // real position, from Google Maps
  lng: number;
  rating?: number; // Google rating, 1-5
  reviews?: number;
  rank?: number; // place in the visit order; only restaurants not on Bilt have one
  reasons?: string[]; // why it ranks where it does
}

export const REP = { x: -310, y: 232 };
export const SPOTS = file.spots as Spot[];
export const BILT_CHECKED_AT = file.biltSnapshotAt;

export const STATUS: Record<Status, { label: string; short: string; color: string; on: string }> = {
  missing: { label: "Not on Bilt", short: "Not on Bilt", color: "var(--miss)", on: "#fff" },
  bookable: { label: "Bookable only", short: "Bookable", color: "var(--book)", on: "var(--ink)" },
  earns: { label: "Earns points", short: "Earns", color: "var(--earns)", on: "#fff" },
};

export const getSpot = (id: string) => SPOTS.find((s) => s.id === id);
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
export const minutesBetween = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.max(1, Math.round(dist(a, b) / 75));
export const walkMinutes = (s: Spot) => minutesBetween(REP, s);
export const neighbours = (s: Spot) =>
  SPOTS.filter((o) => o.id !== s.id && o.status !== "missing")
    .sort((a, b) => dist(a, s) - dist(b, s))
    .slice(0, 3);

/** Who to visit next: restaurants not on Bilt in ranked order, then bookable-only, then partners, nearest first. */
const ORDER: Record<Status, number> = { missing: 0, bookable: 1, earns: 2 };
export const RANKED = [...SPOTS].sort((a, b) => ORDER[a.status] - ORDER[b.status] || (a.rank ?? 0) - (b.rank ?? 0) || walkMinutes(a) - walkMinutes(b));
