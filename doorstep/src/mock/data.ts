// Mock reps, venues and Bilt members near StuyTown, made from the constants in config.ts.
// Seeded, so every phone in the demo sees the same city.
import {
  BUILDINGS, CUISINE_TASTE, DEFAULT_REP_LOCATION, DEMO_HOUR, DINING_HOURS, MEMBER_COUNT, MEMBER_SPREAD_M, PRICE_COMFORT,
  QUIET_BELOW, SEED, SHARE_BOOKABLE, SHARE_CHAIN, SHARE_EARNS, SHARE_MANAGER_FOUND, SHARE_PROGRAMS, SHARE_RECENTLY_OPENED, SHARE_VISITED,
  VENUE_COUNT, WALK_M_PER_MIN,
} from "./config";

export type BiltState = "not-on-bilt" | "bookable" | "earns";
export interface Rep { id: string; name: string }
export type ProgramKind = keyof typeof SHARE_PROGRAMS;
/** A loyalty, reservation or card-offer program found on the venue's site or ordering links. */
export interface Program { kind: ProgramKind; name: string; where: string }
export interface PastVisit { rep: string; date: string; outcome: "Interested" | "Not now" | "Owner away" | "Said no"; note: string }
export interface Venue {
  id: string;
  name: string;
  cuisine: string;
  vibe: string;
  line: string;
  price: 1 | 2 | 3 | 4;
  lat: number;
  lng: number;
  bilt: BiltState;
  /** ISO date the venue opened. */
  openedOn: string;
  /** Opening hours as hours of the day; a close past 24 means after midnight. */
  opens: number;
  closes: number;
  /** How busy, 0–100, for each hour 0–23. 0 when closed. */
  busy: number[];
  /** False for chains. */
  independent: boolean;
  /** Dietary tags from the menu, e.g. halal, vegan. */
  dietary: string[];
  /** The manager, as the scraper found them; null when it found none. */
  manager: { name: string; role: string } | null;
  programs: Program[];
  /** Other reps' visits, newest first. */
  visits: PastVisit[];
}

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
/** StuyTown, Peter Cooper Village and the East River have no restaurants. */
const onLand = (p: { lat: number; lng: number }) => p.lng < -73.9755 && !(p.lat > 40.7295 && p.lat < 40.7398 && p.lng > -73.9806);

// ---- venues ----
const NAMES: Array<[string, string, string, string, 1 | 2 | 3 | 4]> = [
  ["Fennel & Ash", "Mediterranean", "Candlelit, small plates", "Wood-fired vegetables and mezze for sharing.", 3],
  ["Little Okan", "Japanese", "Counter seats, quiet", "Handrolls and highballs at a twelve-seat bar.", 2],
  ["Corte Verde", "Italian", "Neighbourhood trattoria", "Fresh pasta, a short natural wine list.", 2],
  ["Masa Roja", "Mexican", "Loud, colourful", "Heirloom corn tortillas pressed to order.", 1],
  ["Brindle Coffee", "Coffee & bakery", "Laptop-friendly", "Single-origin pour-overs and morning buns.", 1],
  ["Thong Lor", "Thai", "Street-food energy", "Bangkok night-market dishes, very spicy on request.", 2],
  ["Hanok House", "Korean", "Grill tables, groups", "Charcoal barbecue with a banchan spread.", 3],
  ["Juniper Room", "Wine bar", "Date night", "Low lights, grower Champagne, cheese.", 3],
  ["Saffron Lane", "Indian", "Family-run", "Home-style Punjabi curries and tandoor breads.", 2],
  ["Pearl River Noodle", "Chinese", "Fast, bright", "Hand-pulled noodles in under ten minutes.", 1],
  ["Green Fork", "Vegan", "Airy, plants everywhere", "Seasonal plant-based bowls and bakes.", 2],
  ["Ruby's Diner", "American", "Retro booths", "All-day breakfast and thick shakes.", 1],
  ["Osteria Nove", "Italian", "White tablecloth", "Northern Italian tasting menus.", 4],
  ["Kumo Ramen", "Japanese", "Steamy, communal", "Tonkotsu broth simmered for eighteen hours.", 2],
  ["Taqueria Lupe", "Mexican", "Counter service", "Al pastor off the trompo until late.", 1],
  ["Early Bird Bakery", "Coffee & bakery", "Morning rush", "Croissants laminated in-house daily.", 1],
  ["Bodhi Thai", "Thai", "Calm, wood-panelled", "Northern Thai curries and khao soi.", 2],
  ["Seoul Spoon", "Korean", "Casual, quick", "Bibimbap and fried chicken for the lunch crowd.", 1],
  ["Olive & Thyme", "Mediterranean", "Sunny café", "Greek breakfasts and grilled fish.", 2],
  ["Cellar Nine", "Wine bar", "Cosy basement", "Forty wines by the glass and small plates.", 3],
  ["Tandoor Twelve", "Indian", "Modern, buzzy", "Regional Indian small plates and cocktails.", 3],
  ["Dumpling Theory", "Chinese", "Tiny, takeaway", "Soup dumplings folded in the window.", 1],
  ["Root Kitchen", "Vegan", "Grab-and-go", "Grain bowls and cold-pressed juice.", 1],
  ["The Larder", "American", "Gastropub", "Burgers, local beer, Sunday roasts.", 2],
  ["Pasta Mia", "Italian", "Bright, quick", "Fresh pasta to eat in or take home.", 1],
  ["Sora Izakaya", "Japanese", "Late night", "Yakitori and sake until 2 a.m.", 3],
  ["Casa Nopal", "Mexican", "Garden patio", "Oaxacan moles and mezcal.", 2],
  ["Grind House", "Coffee & bakery", "Industrial, roomy", "Roastery café with bagels.", 1],
  ["Lemongrass Alley", "Thai", "Neon, playful", "Thai street snacks and slushy cocktails.", 2],
  ["Bap Bar", "Korean", "Minimal, fast", "Rice bowls and kimbap.", 1],
  ["Levant", "Mediterranean", "Elegant", "Lebanese mezze and charcoal grill.", 3],
  ["Natural Habit", "Wine bar", "Neighbourhood hangout", "Natural wine and toasties.", 2],
  ["Masala Box", "Indian", "Counter, colourful", "Thalis and chaat.", 1],
  ["Golden Wok", "Chinese", "Family banquet", "Cantonese roast meats and dim sum.", 2],
  ["Sprout & Stone", "Vegan", "Calm, natural light", "Plant-based tasting menu.", 3],
  ["Bluebell Tavern", "American", "Old wood bar", "Oysters, chops, martinis.", 3],
  ["Nonna Rosa", "Italian", "Red sauce, loud", "Chicken parm and family-style platters.", 2],
  ["Matcha Mori", "Coffee & bakery", "Serene", "Matcha drinks and Japanese pastries.", 1],
  ["Ember Taco", "Mexican", "Smoky, late", "Wood-grilled tacos and margaritas.", 2],
  ["Kin Khao Bar", "Thai", "Intimate", "Thai drinking food and natural wine.", 3],
];

const HOURS: Record<string, [number, number]> = {
  "Coffee & bakery": [7, 18], "Wine bar": [16, 25], American: [8, 23], Japanese: [12, 24], Korean: [11, 23],
};

function makeVenues(): Venue[] {
  const r = prng(SEED);
  const out: Venue[] = [];
  const today = new Date();
  NAMES.slice(0, VENUE_COUNT).forEach(([name, cuisine, vibe, line, price], i) => {
    // A third close by (under 5 min), a third mid-way, a third farther out.
    const band = i % 3 === 0 ? [60, 380] : i % 3 === 1 ? [400, 780] : [800, 1550];
    let p = DEFAULT_REP_LOCATION as { lat: number; lng: number };
    for (let tries = 0; tries < 200; tries++) {
      const d = band[0] + r() * (band[1] - band[0]);
      const a = r() * 2 * Math.PI;
      const q = offset(DEFAULT_REP_LOCATION, d * Math.cos(a), d * Math.sin(a));
      if (onLand(q)) { p = q; break; }
    }
    const roll = r();
    const bilt: BiltState = roll < SHARE_EARNS ? "earns" : roll < SHARE_EARNS + SHARE_BOOKABLE ? "bookable" : "not-on-bilt";
    const recent = r() < SHARE_RECENTLY_OPENED;
    const daysAgo = recent ? 30 + Math.floor(r() * 300) : 400 + Math.floor(r() * 4000);
    const openedOn = new Date(today.getTime() - daysAgo * 86_400_000).toISOString().slice(0, 10);
    const [opens, closes] = HOURS[cuisine] ?? (r() < 0.5 ? [11, 23] : [17, 24]);
    const peakShift = Math.round(gauss(r));
    const busy = Array.from({ length: 24 }, (_, h) => {
      const open = h >= opens && h < closes || h + 24 < closes;
      if (!open) return 0;
      const base = cuisine === "Coffee & bakery" ? (h >= 7 && h <= 10 ? 85 : h <= 14 ? 55 : 25) : DINING_HOURS[(h - peakShift + 24) % 24] ?? 1;
      const v = cuisine === "Coffee & bakery" ? base : (base / 12) * 95;
      return Math.max(5, Math.min(100, Math.round(v + gauss(r) * 8)));
    });
    out.push({ id: slug(name), name, cuisine, vibe, line, price, lat: p.lat, lng: p.lng, bilt, openedOn, opens, closes, busy, ...extras(i, cuisine, today) });
  });
  return out;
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
function extras(i: number, cuisine: string, today: Date) {
  const r = prng(SEED * 104_729 + i);
  const independent = r() >= SHARE_CHAIN;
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
  return { independent, dietary, manager, programs, visits };
}
const slug = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const VENUES = makeVenues();
export const venueById = (id: string) => VENUES.find((v) => v.id === id);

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
