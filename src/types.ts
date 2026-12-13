// Shared data contract between the backend and the Doorstep frontend.
// Conventions: money is integer cents (USD); timestamps are ISO 8601 strings. Every value is real:
// nothing is estimated or filled in.

/** How a venue shows up in Bilt's dining listings (from the Bilt Member MCP). */
export type BiltStatus = 'earns_points' | 'bookable_only' | 'not_on_bilt';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface Venue {
  id: string; // stable slug, e.g. "lenzs-delicatessen"
  name: string;
  address: string;
  location: LatLng;
  category: string;
  biltStatus: BiltStatus;
  biltRestaurantId?: string;
  /** Where name and location came from, e.g. "string:google-maps". */
  source: string;
  biltUrl?: string;
  /** Public Google rating (1-5) and review count. */
  rating?: number;
  reviews?: number;
  website?: string;
  phone?: string;
}

/**
 * Public records for one venue, matched by address and name (scripts/build-city.ts). `homes` is
 * always present; `health` and `liquor` only when the dataset has a confident match.
 */
export interface CityFacts {
  /** Homes in buildings centred within about a 5-minute walk (400 m) of the door. NYC PLUTO. */
  homes: { units: number; buildings: number; largest: Array<{ address: string; units: number }> };
  /** NYC health department inspections. Dates are YYYY-MM-DD. */
  health?: {
    /** The name the city has on file. */
    name: string;
    grade?: 'A' | 'B' | 'C';
    gradedOn?: string;
    lastInspectedOn: string;
    /** Critical violations cited at the last inspection. */
    criticalViolations: number;
    /** The earliest inspection on record: roughly when it opened under this permit. */
    firstInspectedOn: string;
    cuisine?: string;
  };
  /** NY State Liquor Authority licence to serve on the premises. */
  liquor?: { type: string; holder: string; since?: string; expires?: string };
}

// ── Leads (restaurants not on Bilt, best first) ──────────────────────

/** Where a lead stands. The last three are set as the pitch happens and only move forward. */
export type LeadStatus = 'new' | 'researching' | 'failed' | 'thin' | 'ready' | 'shown' | 'opened' | 'interested';
export type LeadStage = 'shown' | 'opened' | 'interested';

/** How much a visit is worth, from the score: high is 85 and up, medium 65 and up. */
export type Priority = 'high' | 'medium' | 'low';

/** One of the five things the score adds up, with the fact behind the points. */
export interface Signal {
  key: 'homes' | 'reviews' | 'liquor' | 'sitDown' | 'reachable';
  label: string;
  points: number;
  max: number;
  fact: string;
}

export interface Lead {
  id: string;
  name: string;
  category: string;
  address: string;
  location: LatLng;
  rating?: number;
  reviews?: number;
  /** Out of 100: the sum of the signals. Leads are listed best first; no position is given. */
  score: number;
  priority: Priority;
  signals: Signal[];
  /** One line about the restaurant, display-ready. */
  reason: string;
  status: LeadStatus;
  phone?: string;
  website?: string;
  /** Public records; absent only when data/city.json has not been built. */
  city?: CityFacts;
}

/** A restaurant already on Bilt, with what Bilt's own listing says about it. */
export interface BiltVenue {
  name: string;
  category: string;
  location: LatLng;
  earnsPoints: boolean;
  /** Offer lines as Bilt words them, e.g. "Earn 3X Bilt Points at 'ino". */
  offers: string[];
  description?: string;
  biltUrl?: string;
}

/** Everything the map shows. */
export interface LeadsResponse {
  area: { name: string; center: LatLng; radiusMeters: number; bounds: { south: number; north: number; west: number; east: number } };
  leads: Lead[];
  /** Restaurants already on Bilt, drawn as plain dots. */
  onBilt: BiltVenue[];
  /** The live Bilt lookup run on every lead before it is shown. */
  liveCheck: LiveCheck;
}

export interface LiveCheck {
  /** How many of the listed leads have been looked up live, out of `total`. */
  checked: number;
  total: number;
  /** Restaurants the saved list had as "not on Bilt" that the live lookup found on Bilt; they are not shown as leads. */
  removed: string[];
  /** Leads whose lookup failed, by name. They stay on the map, unchecked. */
  failed: string[];
  /** One lookup failure, if any lead could not be checked. */
  error?: string;
}

/** A nearby restaurant already on Bilt. */
export interface Neighbor {
  name: string;
  category: string;
  earnsPoints: boolean;
  walkMinutes: number;
}

/** Everything the rep sees for one lead. */
export interface LeadDetail extends Lead {
  research: VenueResearch;
  /** When research finished but is too thin to pitch from: what is missing, and why. */
  missing: string[];
  neighbors: Neighbor[];
  /** Left by the owner on the pitch page. */
  contact?: OwnerContact;
}

/** The restaurant's details as the owner sees and confirms them: plain text, one field each. */
export interface OwnerListing {
  name: string;
  address: string;
  category: string;
  phone: string;
  website: string;
  /** One line per day, e.g. "Monday: 6 AM–10:30 PM". */
  hours: string;
  /** Booking systems, comma-separated. */
  booking: string;
  /** Online-ordering systems, comma-separated. */
  ordering: string;
}

/**
 * What the owner left on the pitch page, for the rep. Nothing here is sent to Bilt: the owner
 * applies on Bilt's own portal. Only name, phone and time are present on contacts left before the
 * longer form existed.
 */
export interface OwnerContact {
  name: string;
  phone: string;
  at: string;
  role?: string;
  email?: string;
  /** The card system at the counter, as the owner named it; "Not sure" when they did not know. */
  cardSystem?: string;
  locations?: number;
  /** The exact wording the owner agreed to, and when. */
  consent?: { at: string; text: string };
  /** The restaurant's details as the owner confirmed them. */
  listing?: OwnerListing;
  /** Where the owner changed what the research had. */
  corrections?: Array<{ field: keyof OwnerListing; ours: string; theirs: string }>;
  /** When the owner tapped through to Bilt's portal. It does not mean they applied. */
  portalOpenedAt?: string;
}

/** What the owner sees after scanning the QR code. Parts with no data are absent. */
export interface OwnerPitch {
  id: string;
  name: string;
  headline: string;
  reputation?: { rating: number; reviewCount: number; quote?: string };
  /** Typical weekday (or weekend) busyness by hour, 0-100, with the slowest stretch. */
  quiet?: { hours: Array<{ hour: number; pct: number }>; window: QuietWindow };
  neighbors: Neighbor[];
  /** Homes within about a 5-minute walk, from city records. */
  homesNearby?: number;
  checks: ResearchCheck[];
  gatheredAt?: string;
  interested: boolean;
  /** The restaurant's details from the research, for the owner to confirm or correct. */
  listing: OwnerListing;
  /** Systems the restaurant uses that Bilt names, and how. */
  biltSystems: Array<{ provider: string; bilt: BiltLink }>;
  /** The wording the owner agrees to before their details are saved. */
  consentText: string;
  /** Bilt's own public sign-up. The owner applies there themselves. */
  portalUrl: string;
  /** True once the owner has tapped through to Bilt's portal. */
  portalOpened: boolean;
}

// ── Research (per venue, gathered through String when the rep selects it) ────

export interface HoursByDay {
  day: string; // "Monday"
  ranges: string[]; // ["6 AM–10:30 PM"]
}

/** The slowest 3-hour stretch of the open day: where targeted offers would help most. */
export interface QuietWindow {
  days: 'Weekdays' | 'Weekends';
  startHour: number; // 0-23, inclusive
  endHour: number; // 0-24, exclusive
  /** Average busyness in the window, 0-100, where 100 is the venue's busiest hour of the week. */
  averagePct: number;
}

/** Written by Claude from the research below; contains no figures beyond those gathered. */
export interface PitchSummary {
  /** One sentence for the owner. */
  headline: string;
  /** Three talking points, addressed to the owner. */
  points: string[];
  /** For the rep only: what recent unhappy reviewers complain about. Absent when there is nothing to flag. */
  caution?: string;
  model: string;
}

export interface ResearchCheck {
  part: 'listing' | 'busy_hours' | 'reviews' | 'menu' | 'bilt' | 'summary';
  /** The service the data came from, e.g. "Google Maps, via String". */
  source: string;
  ok: boolean;
  /** What was found, or exactly why nothing was. */
  detail: string;
}

/** One real call made during research, in the order the app shows them. Reviews and the menu start once the listing is in; the Bilt lookup runs alongside from the start; Claude writes last. */
export interface ResearchStep {
  key: 'listing' | 'bilt' | 'reviews' | 'menu' | 'summary';
  state: 'waiting' | 'running' | 'done' | 'failed' | 'skipped';
  startedAt?: string;
  finishedAt?: string;
  /** What the call is doing, what came back, or exactly why nothing did. */
  detail?: string;
}

/**
 * How Bilt relates to a system: 'partner' is one Bilt has announced as a Neighborhood OS partner;
 * 'listed' is one Bilt names among the systems it connects to.
 */
export type BiltLink = 'partner' | 'listed';

/** An ordering or booking system the venue already uses, found on its Google listing or its website. */
export interface VenueSystem {
  kind: 'order' | 'reserve';
  provider: string;
  url: string;
  /** Absent when Bilt does not name this provider. Worked out when read, so a change to Bilt's list reaches research already saved. */
  bilt?: BiltLink;
  foundOn?: 'Google listing' | 'website';
}

export interface VenueResearch {
  venueId: string;
  status: 'not_started' | 'pending' | 'ready' | 'failed';
  startedAt?: string;
  finishedAt?: string;
  error?: string;
  profile?: {
    summary?: string;
    rating?: number;
    reviewCount?: number;
    /** Review counts for 1 to 5 stars, in that order. */
    ratingBreakdown?: [number, number, number, number, number];
    priceRange?: string;
    phone?: string;
    website?: string;
    hours: HoursByDay[];
    /** The owner's own description on the listing, when there is one. */
    description?: string;
    categories?: string[];
    /** e.g. "Delivery", "Happy hours": hours Google lists apart from the opening hours. */
    otherHours?: Array<{ name: string; hours: HoursByDay[] }>;
    /** As Google words it, e.g. "45 min to 1.5 hr". */
    visitDuration?: string;
    /** The place it sits inside, e.g. "StuyTown". */
    locatedIn?: string;
    mapsUrl?: string;
  };
  busyness?: {
    /** Typical busyness per hour, 0-100. */
    byDay: Array<{ day: string; hours: Array<{ hour: number; pct: number }> }>;
    peak: { day: string; hour: number };
    quietWindows: QuietWindow[];
  };
  reviews?: {
    sampled: number;
    /** Share of sampled reviews with 4 or 5 stars, 0-1. */
    positiveShare: number;
    highlights: Array<{ text: string; rating: number; publishedAt: string }>;
    /** Reviews of 3 stars or fewer, for the rep to prepare for. */
    complaints?: Array<{ text: string; rating: number; publishedAt: string }>;
    topics: Array<{ topic: string; mentions: number }>;
    /** Every review read, most relevant first. */
    all?: Array<{ text: string; rating: number; publishedAt: string }>;
  };
  /** A live lookup on Bilt, made when the research ran. */
  bilt?: { found: boolean; name?: string; earnsPoints?: boolean; biltUrl?: string };
  /** Ordering and booking systems the venue already uses. */
  systems?: VenueSystem[];
  menu?: {
    itemCount: number;
    medianPriceCents: number;
    minPriceCents: number;
    maxPriceCents: number;
    sections: Array<{ name: string; count: number }>;
    sampleItems: Array<{ name: string; priceCents: number }>;
    /** Every priced item read, in page order. */
    items?: Array<{ name: string; priceCents: number; section?: string }>;
    sourceUrl: string;
  };
  summary?: PitchSummary;
  /** Where each part came from; everything here is real, nothing is estimated. */
  sources: Array<{ label: string; url?: string }>;
  /** One line per part of the research: its source, whether the call worked, and what came back. */
  checks?: ResearchCheck[];
  /** Each call as it happens, updated live while research runs. */
  steps?: ResearchStep[];
}
