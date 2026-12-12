// Nearby restaurants (String) minus Bilt's listings (MCP) -> data/discover.json.
// Usage: npm run discover -- [lat] [lng] [locationName]
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { discover } from '../server/discover.ts';

const [lat = '40.7407', lng = '-74.0079', locationName = 'Meatpacking District, New York'] = process.argv.slice(2);
const result = await discover({ lat: Number(lat), lng: Number(lng), locationName });
const out = resolve(import.meta.dirname, '../data/discover.json');
await writeFile(out, JSON.stringify(result, null, 2));
console.log(`${result.onBilt.length} already on Bilt, ${result.candidates.length} candidates. Saved to ${out}`);
for (const c of result.candidates) console.log(`- ${c.name}${c.category ? ` (${c.category})` : ''}${c.address ? `, ${c.address}` : ''}`);
