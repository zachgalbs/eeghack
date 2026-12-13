// The rep tool's venues are real New York restaurants (Zach's lead list, from Google Maps via String,
// city records and Bilt). What no real source has yet (price, opening hours, busy hours, the manager,
// competing programs, past visits) and the Bilt members are made up here from config.ts, seeded per
// venue so every phone sees the same. The app tags all of that MOCK.
import {
  BUILDINGS, CUISINE_TASTE, DEMO_HOUR, DINING_HOURS, MEMBER_COUNT, MEMBER_SPREAD_M, PRICE_COMFORT,
  QUIET_BELOW, SEED, SHARE_MANAGER_FOUND, SHARE_PROGRAMS, SHARE_RECENTLY_OPENED, SHARE_VISITED, WALK_M_PER_MIN,
} from "./config";
import type { CityFacts, Lead, LeadStatus, Priority, Signal } from "@/lib/backend";

export type BiltState = "not-on-bilt" | "bookable" | "earns";
export interface Rep { id: string; name: string }
export type ProgramKind = keyof typeof SHARE_PROGRAMS;
/** A loyalty, reservation or card-offer program found on the venue's site or ordering links. */
export interface Program { kind: ProgramKind; name: string; where: string }
export interface PastVisit { rep: string; date: string; outcome: "Interested" | "Not now" | "Owner away" | "Said no"; note: string }
/** A real restaurant from the lead list, with mock fields filled in where nothing real exists yet. */
export interface Venue {
  id: string;
  name: string;
  /** Google's category, e.g. "Pizza restaurant". Real. */
  category: string;
  /** The taste group the mock members are kept in, worked out from the category. */
  cuisine: string;
  address: string;
  rating?: number;
  reviews?: number;
  website?: string;
  phone?: string;
  /** Zach's one-line reason it's a lead. Real. */
  line: string;
  /** Lead score out of 100 and the four signals behind it. Real. */
  priority: Priority;
  score: number;
  signals: Signal[];
  status: LeadStatus;
  /** Public records: homes nearby, health inspections, liquor licence. Real. */
  city?: CityFacts;
  /** MOCK. */
  price: 1 | 2 | 3 | 4;
  lat: number;
  lng: number;
  bilt: BiltState;
  /** ISO date it opened: the first health inspection on record when there is one (real), otherwise MOCK. */
  openedOn: string;
  openedIsReal: boolean;
  /** MOCK: opening hours as hours of the day; a close past 24 means after midnight. */
  opens: number;
  closes: number;
  /** MOCK: how busy, 0–100, for each hour 0–23. 0 when closed. */
  busy: number[];
  /** Real: chains are left out of the lead list. */
  independent: boolean;
  /** MOCK from here down. */
  dietary: string[];
  manager: { name: string; role: string } | null;
  programs: Program[];
  /** The team's visits, newest first. */
  visits: PastVisit[];
}

/** A restaurant already on Bilt, from Bilt's own listings. Real. */
export interface BiltSpot { id: string; name: string; category: string; cuisine: string; lat: number; lng: number; bilt: Exclude<BiltState, "not-on-bilt"> }

/** The last visit ended in a no: the venue stays on the map, greyed out. */
export const declined = (v: Venue) => v.visits[0]?.outcome === "Said no";

export const REPS: Rep[] = [
  { id: "sophie", name: "Sophie Liu" },
  { id: "kate", name: "Kate Yu" },
  { id: "zach", name: "Zach Galbraith" },
];

// ---- seeded randomness ----
function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());
const pick = <T,>(r: () => number, weights: Array<[T, number]>): T => {
  let x = r() * weights.reduce((s, [, w]) => s + w, 0);
  for (const [v, w] of weights) if ((x -= w) <= 0) return v;
  return weights[weights.length - 1][0];
};

// ---- geometry ----
const M_PER_DEG_LAT = 111_320;
const mPerDegLng = (lat: number) => 111_320 * Math.cos((lat * Math.PI) / 180);
export function metresBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const dy = (a.lat - b.lat) * M_PER_DEG_LAT;
  const dx = (a.lng - b.lng) * mPerDegLng((a.lat + b.lat) / 2);
  return Math.hypot(dx, dy);
}
export const walkMinutes = (m: number) => Math.max(1, Math.round(m / WALK_M_PER_MIN));
const offset = (p: { lat: number; lng: number }, east: number, north: number) => ({
  lat: p.lat + north / M_PER_DEG_LAT,
  lng: p.lng + east / mPerDegLng(p.lat),
});
// ---- real venues, with mock fields ----
/** Google categories into the taste groups the mock members use. */
const TASTE: Array<[RegExp, string]> = [
  [/coffee|cafe|caf\u00e9|bakery|bagel|donut|juice|\btea\b|dessert|breakfast|brunch|creperie/i, "Coffee & bakery"],
  [/pizza|italian/i, "Italian"], [/japan|sushi|ramen/i, "Japanese"], [/mexic|taco|burrito|latin/i, "Mexican"],
  [/thai|vietnam|filipino/i, "Thai"], [/korean/i, "Korean"], [/mediterr|middle eastern|lebanese|greek|falafel/i, "Mediterranean"],
  [/indian/i, "Indian"], [/chinese|dim sum|dumpling|noodle/i, "Chinese"], [/vegan|vegetarian|salad/i, "Vegan"],
  [/bar\b|pub|wine|cocktail/i, "Wine bar"],
];
export const tasteOf = (category: string) => TASTE.find(([re]) => re.test(category))?.[1] ?? "American";

const HOURS: Record<string, [number, number]> = {
  "Coffee & bakery": [7, 18], "Wine bar": [16, 26], American: [8, 23], Japanese: [12, 24], Korean: [11, 23],
};
const PRICE: Record<string, Venue["price"]> = { "Coffee & bakery": 1, "Wine bar": 3 };
const hash = (s: string) => [...s].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) >>> 0, 7);

export function toVenue(l: Lead): Venue {
  const r = prng(SEED * 7_919 + hash(l.id));
  const cuisine = tasteOf(l.category);
  const today = new Date();
  const first = l.city?.health?.firstInspectedOn;
  const recent = r() < SHARE_RECENTLY_OPENED;
  const openedOn = first ?? new Date(today.getTime() - (recent ? 30 + Math.floor(r() * 300) : 400 + Math.floor(r() * 4000)) * 86_400_000).toISOString().slice(0, 10);
  const [opens, closes] = HOURS[cuisine] ?? (r() < 0.5 ? [11, 23] : [17, 24]);
  const peakShift = Math.round(gauss(r));
  const busy = Array.from({ length: 24 }, (_, h) => {
    const open = h >= opens && h < closes || h + 24 < closes;
    if (!open) return 0;
    const base = cuisine === "Coffee & bakery" ? (h >= 7 && h <= 10 ? 85 : h <= 14 ? 55 : 25) : DINING_HOURS[(h - peakShift + 24) % 24] ?? 1;
    const v = cuisine === "Coffee & bakery" ? base : (base / 12) * 95;
    return Math.max(5, Math.min(100, Math.round(v + gauss(r) * 8)));
  });
  const price = /fine dining/i.test(l.category) ? 4 : PRICE[cuisine] ?? ((1 + Math.floor(r() * 2)) as 1 | 2);
  return {
    id: l.id, name: l.name, category: l.category, cuisine, address: l.address,
    ...(l.rating !== undefined ? { rating: l.rating, reviews: l.reviews } : {}),
    ...(l.website ? { website: l.website } : {}), ...(l.phone ? { phone: l.phone } : {}),
    line: l.reason, priority: l.priority, score: l.score, signals: l.signals, status: l.status, ...(l.city ? { city: l.city } : {}),
    price, lat: l.location.lat, lng: l.location.lng, bilt: "not-on-bilt", openedOn, openedIsReal: Boolean(first), opens, closes, busy,
    independent: true, ...extras(hash(l.id), cuisine, today),
  };
}

// Prep details, from their own seed so the venues above stay where they were.
const DIETARY: Record<string, string[]> = {
  Mediterranean: ["halal", "vegetarian-friendly"], Indian: ["halal", "vegetarian-friendly"], Vegan: ["vegan", "gluten-free"],
  "Coffee & bakery": ["gluten-free"], Thai: ["vegetarian-friendly"], Mexican: ["gluten-free"], Chinese: ["vegetarian-friendly"],
};
const FIRST = ["Ana", "Marco", "Yuki", "Sofia", "Daniel", "Grace", "Omar", "Chloe", "Ravi", "Hana", "Luis", "Ella"];
const LAST = ["Russo", "Tanaka", "Haddad", "Kim", "Moreno", "Patel", "Wong", "Baker", "Silva", "Novak"];
const ROLES = ["General manager", "Owner and manager", "Restaurant manager"];
const PROGRAM: Record<ProgramKind, Array<[string, string]>> = {
  loyalty: [["Toast Rewards", "ordering site"], ["Square Loyalty", "receipts and ordering link"], ["Own punch card", "website"]],
  reservation: [["Resy", "website"], ["OpenTable", "Google listing"], ["Tock", "website"]],
  "card-offer": [["Amex Offers", "Amex app"], ["Chase Offers", "Chase app"]],
};
// Mock notes, written the way the three of us would leave them for each other.
const NOTES: Array<[PastVisit["outcome"], string]> = [
  ["Owner away", "Manager liked the member numbers but the owner signs off. Owner's in Tue/Wed afternoons, ask for her by name."],
  ["Not now", "Mid menu change, kitchen was slammed. Said come back after the 1st. Don't go at lunch."],
  ["Interested", "Really into the partner list, asked if the place on the corner is on it. Wants the payoff with their own check size."],
  ["Said no", "Happy with their punch card. I didn't get to say Bilt brings new people, worth one more try with that up front."],
  ["Interested", "Owner was at the bar, super friendly. Took the QR and said he'd look tonight. Follow up Friday."],
  ["Owner away", "Front of house only. Left my card with Marco (host). Owner's usually in before 4."],
  ["Not now", "They're doing Resy and don't want another app right now. Lead with 'no new tablet' next time."],
  ["Interested", "Co-owner asked a lot about the fee. Showed the numbers scene, she wants to loop in her partner."],
];
function extras(seed: number, cuisine: string, today: Date) {
  const r = prng(SEED * 104_729 + seed);
  const dietary = (DIETARY[cuisine] ?? []).filter(() => r() < 0.6);
  const manager = r() < SHARE_MANAGER_FOUND
    ? { name: `${FIRST[Math.floor(r() * FIRST.length)]} ${LAST[Math.floor(r() * LAST.length)]}`, role: ROLES[Math.floor(r() * ROLES.length)] }
    : null;
  const programs = (Object.keys(SHARE_PROGRAMS) as ProgramKind[]).filter((k) => r() < SHARE_PROGRAMS[k]).map((kind) => {
    const [name, where] = PROGRAM[kind][Math.floor(r() * PROGRAM[kind].length)];
    return { kind, name, where };
  });
  let first = 0;
  const visits: PastVisit[] = r() < SHARE_VISITED
    ? Array.from({ length: 1 + Math.floor(r() * 2) }, (_, k) => {
      const drawn = Math.floor(r() * NOTES.length);
      if (k === 0) first = drawn;
      const [outcome, note] = NOTES[(first + k * 3) % NOTES.length]; // two visits never share a note
      const date = new Date(today.getTime() - (10 + k * 40 + Math.floor(r() * 30)) * 86_400_000).toISOString().slice(0, 10);
      return { rep: REPS[Math.floor(r() * REPS.length)].name, date, outcome, note };
    })
    : [];
  return { dietary, manager, programs, visits };
}
// ---- members (never shown one by one: only counts and shares) ----
interface Member { lat: number; lng: number; loves: string[]; price: number; hours: number[] }
const CUISINES = Object.entries(CUISINE_TASTE);
const HOUR_WEIGHTS = Object.entries(DINING_HOURS).map(([h, w]) => [Number(h), w] as [number, number]);

const MEMBERS: Member[] = (() => {
  const r = prng(SEED * 7919);
  return Array.from({ length: MEMBER_COUNT }, () => {
    const b = pick(r, BUILDINGS.map((x) => [x, x.weight] as [typeof x, number]));
    const p = offset(b, gauss(r) * MEMBER_SPREAD_M, gauss(r) * MEMBER_SPREAD_M);
    const loves = [pick(r, CUISINES)];
    const second = pick(r, CUISINES);
    if (second !== loves[0]) loves.push(second);
    return { ...p, loves, price: pick(r, PRICE_COMFORT.map((w, i) => [i + 1, w] as [number, number])), hours: [pick(r, HOUR_WEIGHTS), pick(r, HOUR_WEIGHTS)] };
  });
})();

export interface MemberAggregate {
  /** Members within each walking ring, e.g. { 5: 310, 10: 1240, 20: 3400 }. */
  rings: Record<number, number>;
  /** Of members within `ringMinutes`, how many love this cuisine. */
  loveCuisine: number;
  withinRing: number;
  /** Share at each price tier, $ to $$$$. */
  priceShare: number[];
  /** The same, among members who love this cuisine. */
  lovePriceShare: number[];
  /** Share of dining visits by hour, 0–23. */
  hourShare: number[];
  /** Bilt buildings within the ring and their walk time. */
  buildings: Array<{ name: string; minutes: number }>;
}

export function membersAround(p: { lat: number; lng: number }, cuisine: string, ringMinutes = 10): MemberAggregate {
  const rings: Record<number, number> = { 5: 0, 10: 0, 20: 0 };
  const price = [0, 0, 0, 0];
  const lovePrice = [0, 0, 0, 0];
  const hours = new Array(24).fill(0);
  let within = 0, love = 0;
  for (const m of MEMBERS) {
    const min = metresBetween(p, m) / WALK_M_PER_MIN;
    for (const k of [5, 10, 20]) if (min <= k) rings[k]++;
    if (min > ringMinutes) continue;
    within++;
    if (m.loves.includes(cuisine)) { love++; lovePrice[m.price - 1]++; }
    price[m.price - 1]++;
    for (const h of m.hours) hours[h]++;
  }
  const visits = hours.reduce((a, b) => a + b, 0) || 1;
  return {
    rings,
    loveCuisine: love,
    withinRing: within,
    priceShare: price.map((n) => n / (within || 1)),
    lovePriceShare: lovePrice.map((n) => n / (love || 1)),
    hourShare: hours.map((n) => n / visits),
    buildings: BUILDINGS.map((b) => ({ name: b.name, minutes: walkMinutes(metresBetween(p, b)) }))
      .filter((b) => b.minutes <= ringMinutes)
      .sort((a, b) => a.minutes - b.minutes),
  };
}

// ---- time ----
export function currentHour(): number {
  if (typeof window !== "undefined") {
    const q = Number(new URLSearchParams(window.location.search).get("hour"));
    if (new URLSearchParams(window.location.search).has("hour") && q >= 0 && q < 24) return Math.floor(q);
  }
  return DEMO_HOUR ?? new Date().getHours();
}

export const isOpen = (v: Venue, h: number) => (h >= v.opens && h < v.closes) || h + 24 < v.closes;
export const isQuiet = (v: Venue, h: number) => isOpen(v, h) && v.busy[h] <= QUIET_BELOW;
/** The next hour, from `h`, when the venue is open and quiet; null if none before close. */
export function nextQuietHour(v: Venue, h: number): number | null {
  for (let k = 1; k < 24; k++) {
    const hh = (h + k) % 24;
    if (!isOpen(v, hh)) return null;
    if (v.busy[hh] <= QUIET_BELOW) return hh;
  }
  return null;
}
/** Quiet stretches while open, e.g. [[14, 17], [21, 23]] (end exclusive). */
export function quietWindows(v: Venue): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let start: number | null = null;
  for (let h = 0; h <= 24; h++) {
    const q = h < 24 && isQuiet(v, h);
    if (q && start === null) start = h;
    if (!q && start !== null) { if (h - start >= 1) out.push([start, h]); start = null; }
  }
  return out;
}
export const monthsSinceOpening = (v: Venue) => (Date.now() - Date.parse(v.openedOn)) / (30.44 * 86_400_000);
export const hourLabel = (h: number) => { const x = ((h % 24) + 24) % 24; return `${x % 12 || 12} ${x < 12 ? "a.m." : "p.m."}`; };
