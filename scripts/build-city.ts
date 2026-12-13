// Builds data/city.json: public-record facts for every venue in data/venues.json, from three open
// datasets that need no key. Three requests in all; each venue is then matched offline.
//   homes    NYC PLUTO (tax lots): residential units in buildings near the door
//   health   NYC DOHMH restaurant inspections: grade, last inspection, first inspection on record
//   liquor   NY State Liquor Authority active licences: licence type, licence holder, issue date
// A venue with no confident match in a dataset simply has no entry for it; nothing is filled in.
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { AREA, distanceMeters } from '../server/data/area.ts';
import type { CityFacts, CityFile } from '../server/data/city.ts';
import { HOMES_RADIUS_M } from '../server/data/city.ts';
import { addressKey, nameSimilarity, titleCase } from '../server/data/match.ts';
import type { BaseVenue } from '../server/data/venues.ts';

const root = resolve(import.meta.dirname, '..');
const { venues } = JSON.parse(await readFile(`${root}/data/venues.json`, 'utf8')) as { venues: BaseVenue[] };

// Roughly 550 m of margin around the area, so homes just outside it still count for venues on its edge.
const PAD = { lat: 0.005, lng: 0.0066 };
const box = { south: AREA.bounds.south - PAD.lat, north: AREA.bounds.north + PAD.lat, west: AREA.bounds.west - PAD.lng, east: AREA.bounds.east + PAD.lng };
const inBox = `latitude between ${box.south} and ${box.north} AND longitude between ${box.west} and ${box.east}`;

const PAGE = 50_000;
async function socrata<T>(host: string, dataset: string, params: Record<string, string>): Promise<T[]> {
  const url = new URL(`https://${host}/resource/${dataset}.json`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  // Read in pages, so a large area is never cut short at the row limit.
  const all: T[] = [];
  for (let offset = 0; ; offset += PAGE) {
    url.searchParams.set('$limit', String(PAGE));
    url.searchParams.set('$offset', String(offset));
    url.searchParams.set('$order', ':id');
    const res = await fetch(url, { signal: AbortSignal.timeout(120_000) });
    if (!res.ok) throw new Error(`${host}/${dataset} answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const page = (await res.json()) as T[];
    all.push(...page);
    if (page.length < PAGE) return all;
  }
}

const day = (iso?: string) => iso?.slice(0, 10);

// ── Homes ────────────────────────────────────────────────────────────────────
interface Lot { address?: string; unitsres: string; latitude: string; longitude: string }
const lots = (await socrata<Lot>('data.cityofnewyork.us', '64uk-42ks', { $select: 'address,unitsres,latitude,longitude', $where: `${inBox} AND unitsres > 0` }))
  .map((l) => ({ address: titleCase(l.address ?? ''), units: Number(l.unitsres), at: { lat: Number(l.latitude), lng: Number(l.longitude) } }))
  .filter((l) => l.units > 0 && Number.isFinite(l.at.lat));
console.log(`PLUTO: ${lots.length} residential lots, ${lots.reduce((n, l) => n + l.units, 0).toLocaleString('en-US')} homes`);

// ── Health inspections ───────────────────────────────────────────────────────
interface Inspection { camis: string; dba?: string; building?: string; street?: string; cuisine_description?: string; inspection_date: string; critical_flag?: string; grade?: string; grade_date?: string; latitude?: string; longitude?: string }
const rows = await socrata<Inspection>('data.cityofnewyork.us', '43nn-pn8j', {
  $select: 'camis,dba,building,street,cuisine_description,inspection_date,critical_flag,grade,grade_date,latitude,longitude',
  $where: `${inBox} AND inspection_date > '1901-01-01'`, // 1900-01-01 marks a place not yet inspected
});
interface Place { camis: string; dba: string; address: string; cuisine?: string; at: { lat: number; lng: number }; rows: Inspection[] }
const places = new Map<string, Place>();
for (const r of rows) {
  if (!r.dba || !r.latitude) continue;
  const p = places.get(r.camis) ?? { camis: r.camis, dba: r.dba, address: `${r.building ?? ''} ${r.street ?? ''}`.trim(), cuisine: r.cuisine_description, at: { lat: Number(r.latitude), lng: Number(r.longitude) }, rows: [] };
  p.rows.push(r);
  places.set(r.camis, p);
}
console.log(`DOHMH: ${places.size} inspected establishments`);

function healthOf(p: Place): NonNullable<CityFacts['health']> {
  const dates = [...new Set(p.rows.map((r) => r.inspection_date))].sort();
  const last = dates[dates.length - 1];
  // The letter on the door: the most recent inspection that was given one.
  const graded = p.rows.filter((r) => r.grade && /^[ABC]$/.test(r.grade)).sort((a, b) => b.inspection_date.localeCompare(a.inspection_date))[0];
  return {
    name: titleCase(p.dba),
    ...(graded ? { grade: graded.grade as 'A' | 'B' | 'C', gradedOn: day(graded.grade_date ?? graded.inspection_date)! } : {}),
    lastInspectedOn: day(last)!,
    criticalViolations: p.rows.filter((r) => r.inspection_date === last && r.critical_flag === 'Critical').length,
    firstInspectedOn: day(dates[0])!,
    ...(p.cuisine ? { cuisine: p.cuisine } : {}),
  };
}

// ── Liquor licences ──────────────────────────────────────────────────────────
// Every zip code that reaches within a mile of the centre, on both sides of the East River.
const ZIPS = ['10001', '10002', '10003', '10009', '10010', '10011', '10012', '10016', '10017', '10018', '10022', '11101', '11109', '11211', '11222', '11249'];
interface Licence { description?: string; legalname?: string; dba?: string; actualaddressofpremises?: string; originalissuedate?: string; expirationdate?: string; georeference?: { coordinates: [number, number] } }
const ON_PREMISES = /restaurant|food & beverage|tavern|bar|club|cabaret|hotel/i;
const licences = (await socrata<Licence>('data.ny.gov', '9s3h-dpkz', { $where: `zipcode in (${ZIPS.map((z) => `'${z}'`).join(',')})` }))
  .filter((l) => l.georeference && ON_PREMISES.test(l.description ?? '') && !/additional bar|temporary/i.test(l.description ?? ''))
  .map((l) => ({ ...l, at: { lat: l.georeference!.coordinates[1], lng: l.georeference!.coordinates[0] } }));
console.log(`SLA: ${licences.length} on-premises licences in the surrounding zip codes`);

// ── Match each venue ─────────────────────────────────────────────────────────
// The same door (matching street address, or within 60 m) and a similar name. A name alone is not enough.
const NEAR_M = 60;
function best<T extends { at: { lat: number; lng: number } }>(venue: BaseVenue, candidates: T[], names: (c: T) => string[], address: (c: T) => string): T | undefined {
  const street = addressKey(venue.address.split(',')[0]);
  return candidates
    .map((c) => {
      const sameDoor = addressKey(address(c)) === street;
      const meters = distanceMeters(venue.location, c.at);
      const name = Math.max(...names(c).map((n) => nameSimilarity(venue.name, n)));
      return { c, ok: (sameDoor || meters <= NEAR_M) && name >= (sameDoor ? 0.5 : 0.8), score: name + (sameDoor ? 0.5 : 0) - meters / 1000 };
    })
    .filter((x) => x.ok)
    .sort((a, b) => b.score - a.score)[0]?.c;
}

const byVenue: CityFile['byVenue'] = {};
for (const v of venues) {
  const near = lots.filter((l) => distanceMeters(v.location, l.at) <= HOMES_RADIUS_M);
  const place = best(v, [...places.values()], (p) => [p.dba], (p) => p.address);
  const licence = best(v, licences, (l) => [l.dba ?? '', l.legalname ?? ''], (l) => l.actualaddressofpremises ?? '');
  byVenue[v.id] = {
    homes: {
      units: near.reduce((n, l) => n + l.units, 0),
      buildings: near.length,
      largest: [...near].sort((a, b) => b.units - a.units).slice(0, 3).map((l) => ({ address: l.address, units: l.units })),
    },
    ...(place ? { health: healthOf(place) } : {}),
    ...(licence ? { liquor: { type: licence.description!, holder: titleCase(licence.legalname ?? ''), ...(licence.originalissuedate ? { since: day(licence.originalissuedate)! } : {}), ...(licence.expirationdate ? { expires: day(licence.expirationdate)! } : {}) } } : {}),
  };
}

const count = (key: 'health' | 'liquor') => Object.values(byVenue).filter((f) => f[key]).length;
const file: CityFile = {
  fetchedAt: new Date().toISOString(),
  venues: venues.length,
  matched: { homes: venues.length, health: count('health'), liquor: count('liquor') },
  byVenue,
};
await writeFile(`${root}/data/city.json`, JSON.stringify(file, null, 1));
console.log(file.matched);
