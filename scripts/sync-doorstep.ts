// Picks the real venues the Doorstep frontend shows and writes them to doorstep/src/lib/spots.json.
// Then run, inside doorstep/: node scripts/build-map.cjs scripts/osm-export.json
// (that places each one on its real building, works out walking routes, and fills in x/y).
//   node scripts/sync-doorstep.ts [--not-on-bilt 22]
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { loadVenues, rankVisitNext } from '../server/data/venues.ts';

// Same projection as doorstep/scripts/build-map.cjs: metres from Stuyvesant Oval, grid turned upright.
const lat0 = 40.73175, lon0 = -73.9779, a = (29 * Math.PI) / 180;
const xy = (lat: number, lon: number): [number, number] => {
  const e = (lon - lon0) * Math.cos((lat0 * Math.PI) / 180) * 111320, n = (lat - lat0) * 110950;
  return [Math.round(e * Math.cos(a) - n * Math.sin(a)), Math.round(-(e * Math.sin(a) + n * Math.cos(a)))];
};
const VIEW = { x0: -670, x1: 630, y0: -550, y1: 410 }; // the map's view, less a margin
const CHAIN = /dunkin|starbucks|mcdonald|subway|7-eleven|domino|popeyes|chipotle|papa john|burger king|wendy|taco bell|kfc|shake shack|sweetgreen|pret a manger|five guys/i;
const STATUS = { not_on_bilt: 'missing', bookable_only: 'bookable', earns_points: 'earns' } as const;

const arg = process.argv.indexOf('--not-on-bilt');
const limit = arg > 0 ? Number(process.argv[arg + 1]) : 22;

const file = await loadVenues();
const ranked = rankVisitNext(file.venues);
const inView = (v: (typeof file.venues)[number]) => {
  const [x, y] = xy(v.location.lat, v.location.lng);
  return x > VIEW.x0 && x < VIEW.x1 && y > VIEW.y0 && y < VIEW.y1;
};
const byId = new Map(file.venues.map((v) => [v.id, v]));
const NOT_FOOD = /tour agency|sightseeing/i;
const targets = ranked.filter((i) => inView(byId.get(i.venueId)!) && !CHAIN.test(byId.get(i.venueId)!.name) && !NOT_FOOD.test(byId.get(i.venueId)!.category)).slice(0, limit);
const onBilt = file.venues.filter((v) => v.biltStatus !== 'not_on_bilt' && inView(v));

const spots = [...targets.map((i) => byId.get(i.venueId)!), ...onBilt].map((v) => {
  const item = targets.find((i) => i.venueId === v.id);
  return {
    id: v.id,
    name: v.name,
    cuisine: v.category.replace(/ restaurant$/i, ''),
    address: v.address.split(',')[0],
    status: STATUS[v.biltStatus],
    want: xy(v.location.lat, v.location.lng),
    lat: v.location.lat,
    lng: v.location.lng,
    ...(v.rating != null ? { rating: v.rating, reviews: v.reviews ?? 0 } : {}),
    ...(item ? { rank: targets.indexOf(item) + 1, reasons: item.reasons.map((r) => r.label) } : {}),
  };
});

const out = resolve(import.meta.dirname, '../doorstep/src/lib/spots.json');
await writeFile(out, JSON.stringify({ biltSnapshotAt: file.biltSnapshotAt, source: 'Google Maps via String; Bilt status via the Bilt Member MCP', spots }, null, 1));
console.log(`${spots.length} venues (${targets.length} not on Bilt, ${onBilt.length} on Bilt) -> ${out}`);
