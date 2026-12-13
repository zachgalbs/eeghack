// Loads the classified venue list (data/venues.json) and orders the ones not on Bilt as leads.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { CityFacts, LatLng, Neighbor, Niche, Priority, Signal, Venue } from '../../src/types.ts';
import { distanceMeters } from './area.ts';

/** A venue as stored in data/venues.json; `google` holds lookup ids and is not sent to the browser. */
export type BaseVenue = Venue & { google?: { placeId: string; dataId?: string } };

interface VenueFile {
  generatedAt: string;
  biltSnapshotAt: string;
  venues: BaseVenue[];
}

let cache: Promise<VenueFile> | null = null;
export function loadVenues(): Promise<VenueFile> {
  cache ??= readFile(resolve(import.meta.dirname, '../../data/venues.json'), 'utf8').then((t) => JSON.parse(t) as VenueFile);
  return cache;
}

/** What Bilt's own listing says about each restaurant on it, by Bilt's id (data/bilt-network.snapshot.json). */
export interface BiltListing { id: string; description?: string; url?: string; offers: Array<{ type: string; text: string; earnedWith?: string }> }

/** A listing's offers as lines to show. A "benefit access" entry carries only the restaurant's name: it means the table can be booked through Bilt. */
export function offerLines(listing: BiltListing | undefined): string[] {
  const lines = (listing?.offers ?? []).map((o) => (o.type === 'BENEFIT_ACCESS' ? 'Tables can be booked through Bilt' : o.text && o.earnedWith ? `${o.text}, ${o.earnedWith}` : o.text));
  return [...new Set(lines.filter(Boolean))];
}
let listings: Promise<Map<string, BiltListing>> | null = null;
export function loadBiltListings(): Promise<Map<string, BiltListing>> {
  listings ??= readFile(resolve(import.meta.dirname, '../../data/bilt-network.snapshot.json'), 'utf8').then(
    (t) => new Map((JSON.parse(t) as { listings: BiltListing[] }).listings.map((l) => [l.id, l])),
    () => new Map(),
  );
  return listings;
}

const WALK_M_PER_MIN = 80;
const walkMinutes = (m: number) => Math.max(1, Math.round(m / WALK_M_PER_MIN));

// Counter service: small checks and no table to bring a bill to.
const COUNTER = /coffee|cafe|tea|bakery|dessert|pizza|sandwich|deli|bagel|juice|donut|salad|soup|burger|chicken|takeout|fast food/i;
const SIT_DOWN = /restaurant|\bbar\b|bistro|steak|izakaya|brasserie|tavern|\bpub\b|grill|diner/i;
// Chains sign centrally, not at the door; a few Google "restaurant" results are not restaurants at all.
const CHAIN = /dunkin|starbucks|mcdonald|subway|7-eleven|domino|popeyes|chipotle|papa john|burger king|wendy|taco bell|kfc|shake shack|sweetgreen|pret a manger|five guys|panda express/i;
const NOT_FOOD = /tour agency|sightseeing/i;

const onBilt = (venues: BaseVenue[]) => venues.filter((v) => v.biltStatus !== 'not_on_bilt');

/** The restaurants already on Bilt closest to `from`, nearest first. */
export function neighborsOnBilt(from: LatLng, venues: BaseVenue[], limit = 3): Neighbor[] {
  return onBilt(venues)
    .map((v) => ({ v, meters: distanceMeters(from, v.location) }))
    .sort((a, b) => a.meters - b.meters)
    .slice(0, limit)
    .map(({ v, meters }) => ({ name: v.name, category: v.category.replace(/ restaurant$/i, ''), earnsPoints: v.biltStatus === 'earns_points', walkMinutes: walkMinutes(meters) }));
}

/** A ten-minute walk, in metres. */
const TEN_MIN_M = 10 * WALK_M_PER_MIN;

/**
 * Sets a restaurant's niches (e.g. "Vegan", from its Google categories) against the restaurants on
 * Bilt within a ten-minute walk: how many there are, and how many have the same niche in their own
 * Google category. Undefined when the restaurant has no niche.
 */
export function nicheNearby(from: LatLng, venues: BaseVenue[], tags: string[] = []): Niche | undefined {
  if (!tags.length) return undefined;
  const near = onBilt(venues).filter((v) => distanceMeters(from, v.location) <= TEN_MIN_M);
  return { biltWithinTenMin: near.length, tags: tags.map((tag) => ({ tag, onBilt: near.filter((v) => v.category.toLowerCase().includes(tag.toLowerCase())).length })) };
}

/** This many homes within a five-minute walk earns the full 30 points. */
const FULL_HOMES = 15_000;
/** Fixed cutoffs, so "high" means the same in every neighbourhood. */
export const priorityOf = (score: number): Priority => (score >= HIGH_SCORE ? 'high' : score >= MEDIUM_SCORE ? 'medium' : 'low');
export const HIGH_SCORE = 85;
export const MEDIUM_SCORE = 65;

export interface RankedLead {
  venue: BaseVenue;
  score: number; // 0-100
  priority: Priority;
  reason: string;
  signals: Signal[];
}

/** The public records the score reads; a venue missing from `records` has not been looked up. */
export type LeadRecords = Record<string, Pick<CityFacts, 'homes' | 'liquor'>>;

/**
 * Independent restaurants not on Bilt, best first, by how well each fits what Bilt's dining
 * programme is built around: residents nearby, and a table-service check worth 5% to Bilt
 * (its benefits are a house account, points at the table and rounds of drinks). The restaurants
 * already on Bilt here are mostly licensed and sit-down. A rule of thumb built only from facts we
 * hold, not a prediction, and not checked against sign-ups: the order decides what is drawn and
 * looked up first, and the app shows the priority, never a position. Every lead gets all five
 * signals, each with the fact behind it:
 *   up to 30  homes within a five-minute walk (the residents Bilt can bring through the door)
 *   up to 30  well rated with many reviews (an established business with regulars)
 *         20  holds a state liquor licence (drinks raise the check, and Bilt funds rounds)
 *         10  a sit-down category (table service, where the benefits apply)
 *         10  has a website or phone number (reachable for the follow-up)
 */
export function rankLeads(venues: BaseVenue[], records: LeadRecords = {}): RankedLead[] {
  return venues
    .filter((v) => v.biltStatus === 'not_on_bilt' && !CHAIN.test(v.name) && !NOT_FOOD.test(v.category))
    .map((venue) => {
      const record = records[venue.id];
      const units = record?.homes.units;
      const rated = venue.rating !== undefined && venue.reviews !== undefined;
      const popular = rated && venue.rating! >= 4 && venue.reviews! >= 50;
      const stars = rated ? `${venue.rating} stars from ${venue.reviews!.toLocaleString('en-US')} reviews` : 'No Google rating';
      const sitDown = SIT_DOWN.test(venue.category) && !COUNTER.test(venue.category);
      const contact = [venue.website && 'website', venue.phone && 'phone number'].filter(Boolean);
      const signals: Signal[] = [
        { key: 'homes', label: 'Homes nearby', max: 30, points: units === undefined ? 0 : Math.round(Math.min(units / FULL_HOMES, 1) * 30), fact: units === undefined ? 'Homes nearby have not been counted' : `${units.toLocaleString('en-US')} homes within a five-minute walk` },
        { key: 'reviews', label: 'Reviews', max: 30, points: popular ? Math.round(Math.min(Math.log10(venue.reviews!) / 3, 1) * 21 + Math.min(venue.rating! - 4, 1) * 9) : 0, fact: popular || !rated ? stars : `${stars} (needs 4 stars and 50 reviews)` },
        { key: 'liquor', label: 'Serves drinks', max: 20, points: record?.liquor ? 20 : 0, fact: !record ? 'Liquor licences have not been checked' : record.liquor ? 'Holds a state liquor licence' : 'No state liquor licence matched' },
        { key: 'sitDown', label: 'Sit-down', max: 10, points: sitDown ? 10 : 0, fact: sitDown ? `${venue.category}: table service` : `${venue.category}: not a sit-down category` },
        { key: 'reachable', label: 'Can follow up', max: 10, points: contact.length ? 10 : 0, fact: contact.length ? `Has a ${contact.join(' and ')}` : 'No website or phone number listed' },
      ];
      // The one-line reason describes the restaurant itself where possible (its reviews, then its category).
      const reason = popular ? stars : venue.category;
      const score = signals.reduce((n, x) => n + x.points, 0);
      return { venue, score, priority: priorityOf(score), reason, signals };
    })
    .sort((a, b) => b.score - a.score || a.venue.id.localeCompare(b.venue.id));
}
