// Live Bilt data for the rep tool, through the Bilt Member MCP. Every call is cached and the whole
// server stays under 60 MCP calls a minute. Tokens are refreshed by mcp-auth.ts before they expire
// (access tokens last about 15 minutes) and live in .secrets/, which git ignores.
import type { McpToolResult } from './mcp-client.ts';

export const CALLS_PER_MINUTE = 60;
export const TTL = { search: 10 * 60_000, availability: 5 * 60_000 } as const;

export interface ToolCaller { callTool(name: string, args?: Record<string, unknown>): Promise<McpToolResult> }

export interface Live<T> { tool: string; fetchedAt: string; cached: boolean; data: T }

export class RateLimited extends Error {
  retryAfterMs: number;
  constructor(retryAfterMs: number) {
    super(`Bilt MCP limit of ${CALLS_PER_MINUTE} calls a minute reached; try again in ${Math.ceil(retryAfterMs / 1000)}s`);
    this.retryAfterMs = retryAfterMs;
  }
}

export interface Partner {
  name: string;
  catalogId: string;
  description: string;
  neighborhood?: string;
  street?: string;
  distanceMiles: number;
  offers: string[];
  earnsPoints: boolean;
}

export interface Slot { time: string; date: string; platform: string }

export class LiveBilt {
  private calls: number[] = [];
  private cache = new Map<string, { at: number; value: unknown }>();
  private inflight = new Map<string, Promise<unknown>>();

  private mcp: ToolCaller;
  private now: () => number;

  constructor(mcp: ToolCaller, now: () => number = Date.now) {
    this.mcp = mcp;
    this.now = now;
  }

  /** Calls one MCP tool, from the cache when it is fresh enough. */
  async call<T>(tool: string, args: Record<string, unknown>, ttlMs: number, parse: (raw: unknown) => T): Promise<Live<T>> {
    const key = `${tool} ${JSON.stringify(args)}`;
    const hit = this.cache.get(key);
    if (hit && this.now() - hit.at < ttlMs) return { tool, fetchedAt: new Date(hit.at).toISOString(), cached: true, data: hit.value as T };
    const pending = this.inflight.get(key);
    if (pending) return { tool, fetchedAt: new Date(this.now()).toISOString(), cached: true, data: (await pending) as T };

    const t = this.now();
    this.calls = this.calls.filter((c) => t - c < 60_000);
    if (this.calls.length >= CALLS_PER_MINUTE) throw new RateLimited(60_000 - (t - this.calls[0]));
    this.calls.push(t);

    const run = (async () => {
      const res = await this.mcp.callTool(tool, args);
      if (res.isError) throw new Error(`${tool} failed: ${res.content?.[0]?.text?.slice(0, 200) ?? 'no detail'}`);
      const raw = res.structuredContent ?? JSON.parse(res.content?.find((c) => c.type === 'text')?.text ?? 'null');
      return parse(raw);
    })();
    this.inflight.set(key, run);
    try {
      const value = await run;
      this.cache.set(key, { at: t, value });
      return { tool, fetchedAt: new Date(t).toISOString(), cached: false, data: value };
    } finally {
      this.inflight.delete(key);
    }
  }

  /** Bilt restaurants near a point, nearest first. `query` narrows by cuisine, e.g. "italian restaurants". */
  partners(query: string, lat: number, lng: number, maxMiles: number) {
    return this.call('omnisearch', { query, latitude: round(lat), longitude: round(lng), page_size: 20, categories: ['DINING'] }, TTL.search, (raw) => {
      const merchants = ((raw as any)?.data?.merchants ?? []) as any[];
      return merchants
        .map((m): Partner => ({
          name: String(m.name),
          catalogId: String(m.merchant_catalog_id),
          description: String(m.description ?? '').trim().split('\n')[0].slice(0, 140),
          neighborhood: m.address?.neighborhood ?? undefined,
          street: m.address?.street ?? undefined,
          distanceMiles: Number(m.distance_miles ?? Infinity),
          offers: ((m.offers ?? []) as any[]).map((o) => String(o.text)).slice(0, 3),
          earnsPoints: ((m.offers ?? []) as any[]).some((o) => o.value_type === 'EARN_POINTS'),
        }))
        .filter((p) => p.distanceMiles <= maxMiles)
        .sort((a, b) => a.distanceMiles - b.distanceMiles);
    });
  }

  /** Open tables at one Bilt restaurant between two local times, e.g. 2026-12-13T18:00:00. */
  availability(catalogId: string, start: string, end: string, partySize = 2) {
    return this.call('get_reservation_availability', { merchant_catalog_id: catalogId, start_time: start, end_time: end, party_size: partySize }, TTL.availability, (raw) => {
      const slots = ((raw as any)?.data?.available_reservations ?? []) as any[];
      const seen = new Set<string>();
      return slots
        .map((s): Slot => ({ time: String(s.time), date: String(s.raw_date), platform: String(s.platform) }))
        .filter((s) => (seen.has(s.time) ? false : (seen.add(s.time), true)));
    });
  }
}

// Three decimals (about 100 m) so nearby reps share a cache entry.
const round = (n: number) => Math.round(n * 1000) / 1000;
