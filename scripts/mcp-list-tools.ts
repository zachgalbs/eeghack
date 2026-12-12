// Connects to the Bilt Member MCP (signing in if needed) and saves its tool list.
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { BiltMcp } from '../server/bilt/mcp-client.ts';

const mcp = new BiltMcp({ interactive: true });
const init = (await mcp.connect()) as any;
const tools = await mcp.listTools();
const out = resolve(import.meta.dirname, '../data/bilt-mcp-tools.json');
await writeFile(out, JSON.stringify({ fetchedAt: new Date().toISOString(), serverInfo: init.serverInfo, instructions: init.instructions, tools }, null, 2));
console.log(`Connected: ${JSON.stringify(init.serverInfo)} (protocol ${init.protocolVersion})`);
console.log(`${tools.length} tools saved to ${out}`);
for (const t of tools) console.log(`- ${t.name}`);
