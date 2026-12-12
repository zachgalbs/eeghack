// Shared data contract (DRAFT for team review). UI builds against mocks in
// src/mocks/*.json that satisfy these types; the local backend serves the same shapes.
//
// Conventions: money is integer cents (USD); timestamps are ISO 8601 strings;
// every value that is not real carries provenance 'sample' so the UI can label it.

export type Provenance = 'real' | 'sample';

/** How a venue shows up in Bilt's dining listings (from the Bilt MCP snapshot). */
export type BiltStatus = 'earns_points' | 'bookable_only' | 'not_on_bilt';

export type PipelineStage = 'prospect' | 'pitched' | 'pilot' | 'graduated';

/** What counts as a pilot order for this venue. */
export type PilotTrigger = 'checkout' | 'reservation';

export interface LatLng {
  lat: number;
  lng: number;
}

// ── Discover ────────────────────────────────────────────────────────────────

export interface Venue {
  id: string; // stable slug, e.g. "lenz-deli"
  name: string;
  address: string;
  location: LatLng;
  category: string; // "Deli", "Sushi", ...
  biltStatus: BiltStatus;
  /** Bilt's own listing id when the venue is on Bilt. */
  biltRestaurantId?: string;
  /** Where name/location came from, e.g. "string:google-maps". */
  source: string;
  /** Bilt's page for the venue, when it has one. */
  biltUrl?: string;
  /** Public rating (1-5) and review count, when known. */
  rating?: number;
  reviews?: number;
  website?: string;
  phone?: string;
  pilotTrigger: PilotTrigger;
  stage: PipelineStage;
}

/** One row of the rep's ranked "visit next" list (not-on-Bilt venues only). */
export interface VisitNextItem {
  venueId: string;
  rank: number;
  score: number; // 0-100
  reasons: VisitReason[];
}

export interface VisitReason {
  kind: 'near_residents' | 'no_nearby_partner' | 'everyday_category' | 'popular';
  label: string; // display-ready, e.g. "Nearest points-earning partner is 4 min away"
  provenance: Provenance;
}

export interface DiscoverResponse {
  neighborhood: { name: string; center: LatLng; bounds: { south: number; north: number; west: number; east: number } };
  venues: Venue[];
  visitNext: VisitNextItem[];
  /** When the Bilt listing snapshot was taken. */
  biltSnapshotAt: string;
}

// ── Pipeline ────────────────────────────────────────────────────────────────

export interface PipelineEntry {
  venueId: string;
  stage: PipelineStage;
  updatedAt: string;
  history: Array<{ stage: PipelineStage; at: string; note?: string }>;
  /** Present from 'pilot' onward. */
  pilotId?: string;
}

export interface PipelineResponse {
  entries: Array<PipelineEntry & { venue: Pick<Venue, 'id' | 'name' | 'address' | 'biltStatus'> }>;
}

export interface SetStageRequest {
  stage: PipelineStage;
  note?: string;
}

// ── Pitch (owner-facing, opened from a QR code) ─────────────────────────────

export interface NeighborOnBilt {
  venueId: string;
  name: string;
  category: string;
  biltStatus: Exclude<BiltStatus, 'not_on_bilt'>;
  distanceMeters: number;
  location: LatLng;
}

/** Slider definition for the adjustable estimate. */
export interface EstimateInput {
  key: 'memberVisitsPerMonth' | 'averageSpendCents' | 'perOrderFeeCents';
  label: string;
  min: number;
  max: number;
  step: number;
  default: number;
  provenance: Provenance;
  /** Where a real default came from, e.g. "Median price on your menu". */
  basis?: string;
}

/**
 * The estimate is computed client-side from slider values:
 *   gross = memberVisitsPerMonth * averageSpendCents
 *   fee   = memberVisitsPerMonth * perOrderFeeCents
 *   net   = gross - fee
 * No uplift figures are supplied by the backend.
 */
export interface PitchReport {
  venue: Venue;
  block: { label: string; center: LatLng };
  /** Counts within walking distance, from the Bilt snapshot (real). */
  nearby: { radiusMeters: number; earnsPoints: number; bookableOnly: number; notOnBilt: number };
  neighborsOnBilt: NeighborOnBilt[];
  estimate: { inputs: EstimateInput[]; disclaimer: string };
  pilotTerms: PilotTerms;
  /** Present once research on this venue has finished. */
  research?: VenueResearch;
  /** "Prototype, not endorsed by Bilt." */
  disclaimer: string;
  /** Path the sign-up QR code points at (the frontend prefixes its own origin). */
  signupPath: string;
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
  headline: string;
  points: string[];
  model: string;
}

export interface ResearchCheck {
  part: 'listing' | 'busy_hours' | 'reviews' | 'menu' | 'summary';
  /** The service the data came from, e.g. "Google Maps, via String". */
  source: string;
  ok: boolean;
  /** What was found, or exactly why nothing was. */
  detail: string;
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
    topics: Array<{ topic: string; mentions: number }>;
  };
  /** Ordering and booking systems the venue already uses. */
  systems?: Array<{ kind: 'order' | 'reserve'; provider: string; url: string }>;
  menu?: {
    itemCount: number;
    medianPriceCents: number;
    minPriceCents: number;
    maxPriceCents: number;
    sections: Array<{ name: string; count: number }>;
    sampleItems: Array<{ name: string; priceCents: number }>;
    sourceUrl: string;
  };
  summary?: PitchSummary;
  /** Where each part came from; everything here is real, nothing is estimated. */
  sources: Array<{ label: string; url?: string }>;
  /** One line per part of the research: its source, whether the call worked, and what came back. */
  checks?: ResearchCheck[];
}

// ── Pilot + fee ledger ──────────────────────────────────────────────────────

export interface PilotTerms {
  upfrontCostCents: 0;
  /** Charged to the restaurant only when a member buys. */
  perOrderFeeCents: number;
  trigger: PilotTrigger;
  durationDays: number;
  summary: string[];
}

export interface Pilot {
  id: string;
  venueId: string;
  status: 'active' | 'ended' | 'graduated';
  terms: PilotTerms;
  acceptedAt: string;
  acceptedBy: { name: string; role: string };
}

export interface StartPilotRequest {
  venueId: string;
  acceptedBy: { name: string; role: string };
}

export interface LedgerEntry {
  id: string;
  pilotId: string;
  at: string;
  trigger: PilotTrigger;
  /** Checkout sessionId or reservation id. */
  reference: string;
  description: string;
  /** Order subtotal; absent for reservations. */
  orderAmountCents?: number;
  feeCents: number;
  status: 'pending' | 'confirmed' | 'void';
  provenance: Provenance;
}

/** Rendered as a Bilt-style invoice. */
export interface Ledger {
  pilotId: string;
  venue: Pick<Venue, 'id' | 'name' | 'address'>;
  invoiceNumber: string;
  periodStart: string;
  periodEnd: string;
  entries: LedgerEntry[];
  totals: { orders: number; orderAmountCents: number; feeCents: number };
}

// ── Orders (pilot triggers) ─────────────────────────────────────────────────

export interface CreateOrderRequest {
  venueId: string;
  items: Array<{ sku: string; title: string; quantity: number; unitPriceCents: number }>;
}

/** Walk-in venues: stands in for the restaurant's register (Bilt Checkout, staging). */
export interface CreateOrderResponse {
  orderId: string;
  sessionId: string;
  /** Bilt-hosted checkout page; open in a new tab. Contains a one-time code: never log. */
  checkoutUrl: string;
}

export interface OrderStatus {
  orderId: string;
  sessionId: string;
  status: 'OPEN' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED' | 'FAILED';
  /** Set once COMPLETED has been confirmed by a session read and written to the ledger. */
  ledgerEntryId?: string;
}

// ── Graduate ────────────────────────────────────────────────────────────────

export interface GraduationHandoff {
  venueId: string;
  pilotId: string;
  prefill: {
    businessName: string;
    address: string;
    contactName: string;
    contactRole: string;
    category: string;
    pilotSummary: { orders: number; orderAmountCents: number; feeCents: number; provenance: Provenance };
  };
  onboardingUrl: string;
}
