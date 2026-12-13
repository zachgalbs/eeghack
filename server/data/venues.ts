// Loads the classified venue list (data/venues.json) and ranks the ones not on Bilt as leads.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { LatLng, Neighbor, Priority, Signal, Venue } from '../../src/types.ts';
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

const EVERYDAY = /coffee|cafe|tea|bakery|dessert|pizza|sandwich|deli|bagel|juice|donut|salad|soup|burger|chicken|takeout|fast food/i;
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

/** This many homes within a five-minute walk earns the full 35 points. */
const FULL_HOMES = 15_000;
/** Fixed cutoffs, so "high" means the same in every neighbourhood. */
export const priorityOf = (score: number): Priority => (score >= HIGH_SCORE ? 'high' : score >= MEDIUM_SCORE ? 'medium' : 'low');
export const HIGH_SCORE = 85;
export const MEDIUM_SCORE = 65;

export interface RankedLead {
  venue: BaseVenue;
  rank: number;
  score: number; // 0-100
  priority: Priority;
  reason: string;
  signals: Signal[];
}

/**
 * Independent restaurants not on Bilt, ordered by how likely a visit is to end in a sign-up.
 * A rule of thumb built only from facts we hold, not a prediction. Every lead gets all four
 * signals, each with the fact behind it, so the screen can show exactly why it ranks where it does:
 *   up to 35  homes within a five-minute walk (the residents Bilt can bring through the door)
 *   up to 35  well rated with many reviews (an established business with regulars)
 *         20  an everyday category (customers come back often, which is what rewards are for)
 *         10  has a website or phone number (reachable for the follow-up)
 */
export function rankLeads(venues: BaseVenue[], homes: Record<string, number> = {}): RankedLead[] {
  return venues
    .filter((v) => v.biltStatus === 'not_on_bilt' && !CHAIN.test(v.name) && !NOT_FOOD.test(v.category))
    .map((venue) => {
      const units = homes[venue.id];
      const rated = venue.rating !== undefined && venue.reviews !== undefined;
      const popular = rated && venue.rating! >= 4 && venue.reviews! >= 50;
      const stars = rated ? `${venue.rating} stars from ${venue.reviews!.toLocaleString('en-US')} reviews` : 'No Google rating';
      const everyday = EVERYDAY.test(venue.category);
      const contact = [venue.website && 'website', venue.phone && 'phone number'].filter(Boolean);
      const signals: Signal[] = [
        { key: 'homes', label: 'Homes nearby', max: 35, points: units === undefined ? 0 : Math.round(Math.min(units / FULL_HOMES, 1) * 35), fact: units === undefined ? 'Homes nearby have not been counted' : `${units.toLocaleString('en-US')} homes within a five-minute walk` },
        { key: 'reviews', label: 'Reviews', max: 35, points: popular ? Math.round(Math.min(Math.log10(venue.reviews!) / 3, 1) * 25 + Math.min(venue.rating! - 4, 1) * 10) : 0, fact: popular || !rated ? stars : `${stars} (needs 4 stars and 50 reviews)` },
        { key: 'everyday', label: 'Everyday spot', max: 20, points: everyday ? 20 : 0, fact: everyday ? `${venue.category}: customers come back often` : `${venue.category}: not an everyday category` },
        { key: 'reachable', label: 'Can follow up', max: 10, points: contact.length ? 10 : 0, fact: contact.length ? `Has a ${contact.join(' and ')}` : 'No website or phone number listed' },
      ];
      // The one-line reason describes the restaurant itself where possible (its reviews, then its category).
      const reason = popular ? stars : everyday ? 'Everyday spot with repeat customers' : venue.category;
      const score = signals.reduce((n, x) => n + x.points, 0);
      return { venue, rank: 0, score, priority: priorityOf(score), reason, signals };
    })
    .sort((a, b) => b.score - a.score || a.venue.id.localeCompare(b.venue.id))
    .map((item, i) => ({ ...item, rank: i + 1 }));
}
