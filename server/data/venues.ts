// Loads the classified venue list (data/venues.json) and derives ranking and pitch data from it.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { LatLng, NeighborOnBilt, PilotTerms, PitchReport, Venue, VenueResearch, VisitNextItem, VisitReason } from '../../src/types.ts';
import { AREA, distanceMeters } from './area.ts';

/** A venue as stored in data/venues.json; `google` holds lookup ids and is not sent to the browser. */
export type BaseVenue = Omit<Venue, 'stage' | 'pilotTrigger'> & { google?: { placeId: string; dataId?: string } };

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

const WALK_M_PER_MIN = 80;
const walkMinutes = (m: number) => Math.max(1, Math.round(m / WALK_M_PER_MIN));

const EVERYDAY = /coffee|cafe|tea|bakery|dessert|pizza|sandwich|deli|bagel|juice|donut|salad|soup|burger|chicken|takeout|fast food/i;

function nearest(from: LatLng, to: BaseVenue[]): { venue: BaseVenue; meters: number } | null {
  let best: { venue: BaseVenue; meters: number } | null = null;
  for (const v of to) {
    const meters = distanceMeters(from, v.location);
    if (!best || meters < best.meters) best = { venue: v, meters };
  }
  return best;
}

/** Ranked "visit next" list: venues not on Bilt, scored only on signals we can stand behind. */
export function rankVisitNext(venues: BaseVenue[]): VisitNextItem[] {
  const partners = venues.filter((v) => v.biltStatus === 'earns_points');
  return venues
    .filter((v) => v.biltStatus === 'not_on_bilt')
    .map((v) => {
      const reasons: VisitReason[] = [];
      const gap = nearest(v.location, partners);
      const gapScore = gap ? Math.min(gap.meters / 400, 1) * 40 : 40;
      if (!gap || gap.meters >= 160) {
        reasons.push({
          kind: 'no_nearby_partner',
          label: gap ? `Nearest points-earning restaurant is a ${walkMinutes(gap.meters)} min walk` : 'No points-earning restaurant nearby',
          provenance: 'real',
        });
      }
      const toCore = distanceMeters(v.location, AREA.center);
      const coreScore = (1 - Math.min(toCore / 700, 1)) * 40;
      if (toCore <= 400) {
        reasons.push({
          kind: 'near_residents',
          label: `${walkMinutes(toCore)} min walk from the centre of ${AREA.name}`,
          provenance: 'real',
        });
      }
      const everyday = EVERYDAY.test(v.category);
      if (everyday) reasons.push({ kind: 'everyday_category', label: `Everyday spot (${v.category})`, provenance: 'real' });
      // Popularity: well-rated places with many reviews, when the venue source has them.
      const popular = v.rating !== undefined && v.reviews !== undefined && v.rating >= 4.2 && v.reviews >= 150;
      const popScore = popular ? Math.min(Math.log10(v.reviews!) / 3.5, 1) * 20 : 0;
      if (popular) reasons.push({ kind: 'popular', label: `${v.rating} stars from ${v.reviews!.toLocaleString('en-US')} reviews`, provenance: 'real' });
      return { venueId: v.id, rank: 0, score: Math.round(gapScore + coreScore + (everyday ? 15 : 0) + popScore), reasons };
    })
    .sort((a, b) => b.score - a.score || a.venueId.localeCompare(b.venueId))
    .map((item, i) => ({ ...item, rank: i + 1 }));
}

export const PILOT_TERMS: PilotTerms = {
  upfrontCostCents: 0,
  perOrderFeeCents: 100,
  trigger: 'checkout',
  durationDays: 30,
  summary: [
    'No sign-up fee and no monthly fee.',
    'You pay $1.00 only when a Bilt member places an order.',
    'Runs for 30 days. Stop any time; you owe only the fees already on your invoice.',
  ],
};

const PITCH_DISCLAIMER = 'Prototype, not endorsed by Bilt.';
const NEARBY_RADIUS_M = 400;

export function buildPitch(venue: Venue, venues: BaseVenue[], research?: VenueResearch): PitchReport {
  const median = research?.menu?.medianPriceCents;
  const spendDefault = median ? Math.min(8000, Math.max(500, Math.round(median / 100) * 100)) : undefined;
  const others = venues.filter((v) => v.id !== venue.id);
  const neighborsOnBilt: NeighborOnBilt[] = others
    .filter((v) => v.biltStatus !== 'not_on_bilt')
    .map((v) => ({
      venueId: v.id,
      name: v.name,
      category: v.category,
      biltStatus: v.biltStatus as NeighborOnBilt['biltStatus'],
      distanceMeters: Math.round(distanceMeters(venue.location, v.location)),
      location: v.location,
    }))
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, 8);
  const within = others.filter((v) => distanceMeters(venue.location, v.location) <= NEARBY_RADIUS_M);
  const street = venue.address.split(',')[0].replace(/^\S+\s+/, '');
  return {
    venue,
    block: { label: street, center: venue.location },
    nearby: {
      radiusMeters: NEARBY_RADIUS_M,
      earnsPoints: within.filter((v) => v.biltStatus === 'earns_points').length,
      bookableOnly: within.filter((v) => v.biltStatus === 'bookable_only').length,
      notOnBilt: within.filter((v) => v.biltStatus === 'not_on_bilt').length,
    },
    neighborsOnBilt,
    estimate: {
      inputs: [
        { key: 'memberVisitsPerMonth', label: 'Bilt member visits per month', min: 10, max: 400, step: 10, default: 60, provenance: 'sample' },
        spendDefault
          ? { key: 'averageSpendCents', label: 'Average spend per visit', min: 500, max: 8000, step: 100, default: spendDefault, provenance: 'real', basis: 'Median price on your menu' }
          : { key: 'averageSpendCents', label: 'Average spend per visit', min: 500, max: 8000, step: 100, default: 1800, provenance: 'sample' },
        { key: 'perOrderFeeCents', label: 'Fee per member order', min: 50, max: 300, step: 25, default: PILOT_TERMS.perOrderFeeCents, provenance: 'sample' },
      ],
      disclaimer: 'An estimate from the numbers you set, not a forecast. Starting values are samples unless marked otherwise.',
    },
    pilotTerms: PILOT_TERMS,
    ...(research?.status === 'ready' ? { research } : {}),
    disclaimer: PITCH_DISCLAIMER,
    signupPath: `/join/${venue.id}`,
  };
}
