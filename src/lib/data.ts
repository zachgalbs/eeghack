// Real restaurants around StuyTown; see `briefs.ts` for what we found about each, with sources.
// Whether they are on Bilt has not been checked, so none of them claims to be. In production, `status`
// comes from the Bilt Member MCP lookup.
export type Status = "earns" | "bookable" | "missing" | "unchecked";

export interface Spot {
  id: string;
  name: string;
  cuisine: string;
  address: string;
  status: Status;
  x: number; // metres east of Stuyvesant Oval, with the map turned so avenues run up and down
  y: number; // metres south
  avgCheck: number; // our estimate of spend per person, from listed prices
  footfall: number; // 1-5, how much it is reviewed online
}

export const REP = { x: -310, y: 232 };

export const SPOTS: Spot[] = [
  { id: "dravida", name: "Dravida", cuisine: "South Asian", address: "211 1st Ave", status: "unchecked", x: -345, y: 349, avgCheck: 55, footfall: 4 },
  { id: "kati-thai", name: "Kati Thai", cuisine: "Thai", address: "347 E 14th St", status: "unchecked", x: -373, y: 202, avgCheck: 28, footfall: 4 },
  { id: "sao-mai", name: "Sao Mai", cuisine: "Vietnamese", address: "203 1st Ave", status: "unchecked", x: -348, y: 367, avgCheck: 22, footfall: 3 },
  { id: "kijitora", name: "Kijitora", cuisine: "Matcha cafe", address: "534 E 14th St", status: "unchecked", x: 49, y: 253, avgCheck: 12, footfall: 2 },
  { id: "five-stuy", name: "Five Stuy Cafe", cuisine: "Cafe", address: "5 Stuyvesant Oval", status: "unchecked", x: -88, y: 28, avgCheck: 22, footfall: 3 },
  { id: "tal-bagels", name: "Tal Bagels", cuisine: "Bagels", address: "357 1st Ave", status: "unchecked", x: -349, y: -292, avgCheck: 14, footfall: 4 },
  { id: "franks", name: "Frank's Trattoria", cuisine: "Italian and pizza", address: "371 1st Ave", status: "unchecked", x: -348, y: -353, avgCheck: 35, footfall: 3 },
  { id: "hearth", name: "Hearth", cuisine: "New American", address: "403 E 12th St", status: "unchecked", x: -296, y: 385, avgCheck: 65, footfall: 5 },
  { id: "motorino", name: "Motorino", cuisine: "Neapolitan pizza", address: "349 E 12th St", status: "unchecked", x: -362, y: 381, avgCheck: 30, footfall: 5 },
  { id: "langeletto", name: "L'Angeletto", cuisine: "Italian", address: "327 2nd Ave", status: "unchecked", x: -590, y: -136, avgCheck: 50, footfall: 3 },
  { id: "au-zaatar", name: "Au Za'atar", cuisine: "Lebanese", address: "188 Avenue A", status: "unchecked", x: -88, y: 413, avgCheck: 40, footfall: 5 },
  { id: "johns", name: "John's of 12th Street", cuisine: "Red-sauce Italian", address: "302 E 12th St", status: "unchecked", x: -501, y: 420, avgCheck: 40, footfall: 5 },
];

export const STATUS: Record<Status, { label: string; short: string; color: string; on: string }> = {
  missing: { label: "Not on Bilt", short: "Not on Bilt", color: "var(--miss)", on: "#fff" },
  bookable: { label: "Bookable only", short: "Bookable", color: "var(--book)", on: "var(--ink)" },
  earns: { label: "Earns points", short: "Earns", color: "var(--earns)", on: "#fff" },
  unchecked: { label: "Bilt status not checked", short: "Not checked", color: "var(--book)", on: "var(--ink)" },
};

export const getSpot = (id: string) => SPOTS.find((s) => s.id === id);
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
export const minutesBetween = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.max(1, Math.round(dist(a, b) / 75));
export const walkMinutes = (s: Spot) => minutesBetween(REP, s);
/** Who to visit next: opportunity first, then foot traffic, then walking time. */
export const score = (s: Spot) =>
  Math.round((s.status === "earns" ? 0 : s.status === "bookable" ? 30 : 55) + s.footfall * 9 - walkMinutes(s) * 2);
export const RANKED = [...SPOTS].sort((a, b) => score(b) - score(a));
