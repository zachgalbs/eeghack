// Candidate restaurants to pitch = nearby restaurants (String scrape) minus the ones
// Bilt already lists (Bilt Member MCP).
import { BiltMcp } from './bilt/mcp-client.ts';
import { scrapeNearby, type ScrapedPlace } from './string/nearby.ts';

export interface BiltListing {
  name: string;
  merchantCatalogId: string;
  street?: string;
  earnsPoints: boolean;
}

export interface Candidate extends ScrapedPlace {
  /** 'not_found' means no Bilt listing matched the name; Bilt does not confirm absence. */
  biltStatus: 'earns_points' | 'bookable_only' | 'not_found';
  biltMerchantCatalogId?: string;
}

const NOISE = /\b(the|restaurant|nyc|ny|new york|bar|cafe|kitchen|and)\b/g;

function norm(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9 ]/g, '')
    .replace(NOISE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const streetNumber = (s?: string) => s?.match(/^\d+/)?.[0];

function sameVenue(place: ScrapedPlace, listing: BiltListing): boolean {
  const a = norm(place.name);
  const b = norm(listing.name);
  if (!a || !b) return false;
  const nameMatch = a === b || (Math.min(a.length, b.length) >= 4 && (a.includes(b) || b.includes(a)));
  if (!nameMatch) return false;
  const [n1, n2] = [streetNumber(place.address), streetNumber(listing.street)];
  return !n1 || !n2 || n1 === n2;
}

function parse(result: { content?: Array<{ text?: string }> }): any[] {
  try {
    return JSON.parse(result.content?.[0]?.text ?? '{}').data?.merchants ?? [];
  } catch {
    return [];
  }
}

function toListing(m: any, fallbackName?: string): BiltListing {
  return {
    // get_restaurant_by_name has no name field; it is the label of markdown_link.
    name: m.name ?? m.markdown_link?.match(/^\[(.+?)\]/)?.[1] ?? fallbackName ?? '',
    merchantCatalogId: m.merchant_catalog_id,
    street: m.address?.street,
    earnsPoints: m.linked_card_earns_points ?? (m.offers ?? []).some((o: any) => o.value_type === 'EARN_POINTS'),
  };
}

/** Up to 50 Bilt dining listings closest to the point (the server caps the page). */
export async function biltNearby(mcp: BiltMcp, lat: number, lng: number): Promise<BiltListing[]> {
  const res = await mcp.callTool('omnisearch', {
    query: 'restaurants',
    latitude: lat,
    longitude: lng,
    categories: ['DINING'],
    page_size: 50,
  });
  return parse(res).map((m) => toListing(m));
}

export async function discover(opts: { lat: number; lng: number; locationName: string; max?: number }) {
  const mcp = new BiltMcp();
  const [places, listings] = await Promise.all([scrapeNearby(opts), biltNearby(mcp, opts.lat, opts.lng)]);

  const results: Candidate[] = new Array(places.length);
  const tag = (p: ScrapedPlace, l?: BiltListing): Candidate => ({
    ...p,
    biltStatus: l ? (l.earnsPoints ? 'earns_points' : 'bookable_only') : 'not_found',
    biltMerchantCatalogId: l?.merchantCatalogId,
  });

  // Pass 1: subtract the bulk listing. Pass 2: the bulk page is capped at 50, so
  // look up each leftover by name before calling it a candidate.
  const leftovers: number[] = [];
  places.forEach((p, i) => {
    const hit = listings.find((l) => sameVenue(p, l));
    if (hit) results[i] = tag(p, hit);
    else leftovers.push(i);
  });

  let next = 0;
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (next < leftovers.length) {
        const i = leftovers[next++];
        const p = places[i];
        const found = await mcp
          .callTool('get_restaurant_by_name', { name: p.name, location_name: opts.locationName, result_limit: 3 })
          .then((r) => parse(r).map((m) => toListing(m, p.name)))
          .catch(() => []);
        results[i] = tag(p, found.find((l) => sameVenue(p, l)));
      }
    }),
  );

  return {
    center: { lat: opts.lat, lng: opts.lng },
    fetchedAt: new Date().toISOString(),
    onBilt: results.filter((r) => r.biltStatus !== 'not_found'),
    candidates: results.filter((r) => r.biltStatus === 'not_found'),
  };
}
