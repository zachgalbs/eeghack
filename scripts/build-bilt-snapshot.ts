// Builds data/bilt-network.snapshot.json: Bilt's dining listings around StuyTown, from the Bilt Member MCP.
// Read-only searches. Member-specific fields (ranking reasons) are dropped; only catalogue data is kept.
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { BiltMcp } from '../server/bilt/mcp-client.ts';
import { AREA } from '../server/data/area.ts';

export interface BiltListing {
  id: string; // merchant_catalog_id
  name: string;
  status: 'earns_points' | 'bookable_only';
  street?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  phone?: string;
  description?: string;
  url?: string;
  offers: Array<{ type: string; text: string; value?: string; earnedWith?: string }>;
}

const { south, north, west, east } = AREA.bounds;
const lats = [south, (south + north) / 2, north];
const lngs = [west, (west + east) / 2, east];
const points = lats.flatMap((lat) => lngs.map((lng) => ({ lat, lng })));
const queries = ['restaurants', 'coffee and bakeries', 'bars', 'pizza, delis and takeout'];

const mcp = new BiltMcp({ interactive: true });
const listings = new Map<string, BiltListing>();
let calls = 0;

for (const query of queries) {
  for (const p of points) {
    const res = await mcp.callTool('omnisearch', {
      query,
      latitude: p.lat,
      longitude: p.lng,
      categories: ['DINING'],
      page_size: 50,
    });
    calls++;
    const body = res.structuredContent as any;
    if (res.isError || !body?.success) {
      console.warn(`search failed (${query} @ ${p.lat},${p.lng}): ${JSON.stringify(res.content ?? body).slice(0, 200)}`);
      continue;
    }
    for (const m of body.data?.merchants ?? []) {
      if (!m.merchant_catalog_id || listings.has(m.merchant_catalog_id)) continue;
      const offers = (m.offers ?? []).map((o: any) => ({
        type: o.value_type,
        text: o.text,
        value: o.value ?? o.total_value,
        earnedWith: o.earned_with,
      }));
      const earns = (m.offers ?? []).some(
        (o: any) => !o.is_member_card_rate && (o.value_type === 'EARN_POINTS' || o.value_type === 'EARN_DOLLAR_CREDIT'),
      );
      const a = typeof m.address === 'object' && m.address ? m.address : {};
      listings.set(m.merchant_catalog_id, {
        id: m.merchant_catalog_id,
        name: m.name,
        status: earns ? 'earns_points' : 'bookable_only',
        street: a.street,
        neighborhood: a.neighborhood,
        city: a.city,
        state: a.state,
        phone: m.phone,
        description: m.description,
        url: /\((https:[^)]+)\)/.exec(m.markdown_link ?? '')?.[1],
        offers,
      });
    }
    await new Promise((r) => setTimeout(r, 1200)); // stay well under 60 calls/min
  }
  console.log(`"${query}": ${listings.size} unique listings so far`);
}

const out = resolve(import.meta.dirname, '../data/bilt-network.snapshot.json');
const all = [...listings.values()].sort((a, b) => a.name.localeCompare(b.name));
await writeFile(
  out,
  JSON.stringify(
    {
      fetchedAt: new Date().toISOString(),
      source: 'Bilt Member MCP omnisearch (categories: DINING)',
      area: AREA,
      searches: calls,
      counts: {
        total: all.length,
        earns_points: all.filter((l) => l.status === 'earns_points').length,
        bookable_only: all.filter((l) => l.status === 'bookable_only').length,
      },
      listings: all,
    },
    null,
    1,
  ),
);
console.log(`${all.length} listings from ${calls} searches -> ${out}`);
