// Builds data/venues.json: food venues in the area from String's Google Maps search, classified
// against the Bilt snapshot (data/bilt-network.snapshot.json). Run build-bilt-snapshot first.
// `npm run data:venues -- --reuse` reclassifies the saved search results without calling String.
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { AREA } from '../server/data/area.ts';
import { addressKey, nameSimilarity, slug } from '../server/data/match.ts';
import { searchPlaces, type MapsPlace } from '../server/string/api.ts';
import type { BiltListing } from './build-bilt-snapshot.ts';

const root = resolve(import.meta.dirname, '..');
const snapshot = JSON.parse(await readFile(`${root}/data/bilt-network.snapshot.json`, 'utf8')) as {
  fetchedAt: string;
  listings: BiltListing[];
};

const { south, north, west, east } = AREA.bounds;
const queries = ['restaurants', 'coffee shops', 'bakeries and dessert', 'delis and sandwiches', 'pizza', 'bars'];
// Google spreads results well beyond the viewport, so search a 3x3 grid of points, zoomed in.
const fractions = [1 / 6, 1 / 2, 5 / 6];
const points = fractions.flatMap((a) => fractions.map((b) => ({ lat: south + (north - south) * a, lng: west + (east - west) * b })));
const NOT_FOOD = /grocery|supermarket|convenience|liquor|pharmacy|hotel|gas station|market$/i;

type Place = Pick<MapsPlace, 'placeId' | 'dataId' | 'name' | 'address' | 'addressParts' | 'category' | 'latitude' | 'longitude' | 'rating' | 'reviewCount' | 'phone' | 'website'>;
const placesFile = `${root}/data/string-places.json`;
const places = new Map<string, Place>();

if (process.argv.includes('--reuse')) {
  const saved = JSON.parse(await readFile(placesFile, 'utf8')) as { places: Place[] };
  for (const p of saved.places) places.set(p.placeId, p);
  console.log(`Reusing ${places.size} saved places`);
} else {
  for (const query of queries) {
    const found = (
      await Promise.all(
        points.map((pt) =>
          searchPlaces({ ...pt, query, zoom: 17, limit: 100 }).catch((e) => {
            console.warn(`search failed: ${(e as Error).message}`);
            return [] as MapsPlace[];
          }),
        ),
      )
    ).flat();
    for (const p of found) {
      if (!p.placeId || places.has(p.placeId) || !p.addressParts?.street) continue;
      if (p.latitude < south || p.latitude > north || p.longitude < west || p.longitude > east) continue;
      if (p.businessStatus && p.businessStatus !== 'operational') continue;
      if (NOT_FOOD.test(p.category ?? '')) continue;
      places.set(p.placeId, {
        placeId: p.placeId, dataId: p.dataId, name: p.name, address: p.address, addressParts: p.addressParts, category: p.category,
        latitude: p.latitude, longitude: p.longitude, rating: p.rating, reviewCount: p.reviewCount, phone: p.phone, website: p.website,
      });
    }
    console.log(`"${query}": ${found.length} results, ${places.size} unique in the area so far`);
  }
  if (!places.size) throw new Error('No venues found; keeping the existing data files.');
  await writeFile(placesFile, JSON.stringify({ fetchedAt: new Date().toISOString(), source: 'Google Maps search via String', places: [...places.values()] }, null, 1));
}

const biltByAddress = new Map<string, BiltListing[]>();
// Fallback for addresses Google writes differently ("346 1st Ave Service Rd"): same street number, near-identical name.
const biltByNumber = new Map<string, BiltListing[]>();
for (const l of snapshot.listings) {
  if (!l.street) continue;
  const k = addressKey(l.street);
  biltByAddress.set(k, [...(biltByAddress.get(k) ?? []), l]);
  const n = l.street.match(/^\d+/)?.[0];
  if (n) biltByNumber.set(n, [...(biltByNumber.get(n) ?? []), l]);
}

const usedIds = new Set<string>();
const review: string[] = [];
const venues = [...places.values()].map((p) => {
  const street = p.addressParts!.street!;
  const best = (biltByAddress.get(addressKey(street)) ?? [])
    .map((l) => ({ l, score: nameSimilarity(p.name, l.name) }))
    .sort((a, b) => b.score - a.score)[0];
  const match =
    best && best.score >= 0.5
      ? best.l
      : (biltByNumber.get(street.match(/^\d+/)?.[0] ?? '') ?? []).find((l) => nameSimilarity(p.name, l.name) >= 0.9);
  if (best && !match) review.push(`same address, different name: "${p.name}" vs Bilt "${best.l.name}" (${best.l.street})`);

  let id = slug(p.name);
  if (usedIds.has(id)) id = `${id}-${slug(street)}`;
  usedIds.add(id);
  return {
    id,
    name: p.name,
    address: p.address,
    location: { lat: p.latitude, lng: p.longitude },
    category: p.category ?? 'Food & drink',
    biltStatus: match?.status ?? ('not_on_bilt' as const),
    ...(match ? { biltRestaurantId: match.id, biltUrl: match.url } : {}),
    ...(p.rating != null ? { rating: p.rating } : {}),
    ...(p.reviewCount != null ? { reviews: p.reviewCount } : {}),
    ...(p.website ? { website: p.website } : {}),
    ...(p.phone ? { phone: p.phone } : {}),
    source: 'string:google-maps',
    google: { placeId: p.placeId, dataId: p.dataId },
  };
});
venues.sort((a, b) => a.name.localeCompare(b.name));

const counts = { total: venues.length, earns_points: 0, bookable_only: 0, not_on_bilt: 0 };
for (const v of venues) counts[v.biltStatus]++;

await writeFile(
  `${root}/data/venues.json`,
  JSON.stringify({ generatedAt: new Date().toISOString(), biltSnapshotAt: snapshot.fetchedAt, area: AREA, counts, venues }, null, 1),
);
console.log(counts);
if (review.length) console.log(`\nFor review (${review.length}):\n` + review.join('\n'));
