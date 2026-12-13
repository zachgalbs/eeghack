// HTTP API. `createApp` returns a web-standard (Request) => Response handler, so the same code
// runs under node:http locally and under a serverless host.
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type {
  CreateOrderRequest, CreateOrderResponse, PitchSummary, ResearchCheck, DiscoverResponse, GraduationHandoff, Ledger, LedgerEntry, OrderStatus,
  Pilot, PipelineEntry, PipelineResponse, PipelineStage, SetStageRequest, StartPilotRequest, Venue, VenueResearch,
} from '../../src/types.ts';
import * as checkout from '../bilt/checkout.ts';
import { LiveBilt, RateLimited } from '../bilt/live.ts';
import { BiltMcp } from '../bilt/mcp-client.ts';
import { AREA } from '../data/area.ts';
import { buildPitch, loadVenues, PILOT_TERMS, rankVisitNext, type BaseVenue } from '../data/venues.ts';
import { researchVenue, type ResearchResult, type ResearchTarget } from '../research/research.ts';
import { claudeCredential, NO_CLAUDE_CREDENTIAL, summarizeResearch, type SummaryContext } from '../research/summary.ts';
import { Claims, ClaimTaken, type ClaimEvent } from '../reps/claims.ts';
import { DOORSTEP_STAGES, VISIT_OBJECTIONS, VISIT_OUTCOMES, type DoorstepOrder, type DoorstepPilot, type DoorstepStage, type State, type Store, type VisitObjection, type VisitOutcome, type VisitRecord } from '../store/store.ts';

const STAGES: PipelineStage[] = ['prospect', 'pitched', 'pilot', 'graduated'];

class HttpError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** What a live lookup on Bilt found. `found: false` means no listing matched the name, which is not proof of absence. */
export interface BiltLookup {
  found: boolean;
  name?: string;
  earnsPoints?: boolean;
  biltUrl?: string;
}

let mcp: BiltMcp | null = null;
/** Read-only lookup through the Bilt Member MCP, signed in as the rep. */
async function lookupOnBilt(name: string): Promise<BiltLookup> {
  mcp ??= new BiltMcp();
  const res = await mcp.callTool('get_restaurant_by_name', { name, location_name: 'Stuyvesant Town, New York' });
  if (res.isError) throw new Error('Bilt lookup failed');
  const m = (res.structuredContent as { data?: { merchants?: Array<Record<string, unknown>> } } | undefined)?.data?.merchants?.[0];
  if (!m) return { found: false };
  const link = /^\[(.+)\]\((https:\/\/www\.bilt\.com\/[^)]+)\)$/.exec(String(m.markdown_link ?? ''));
  const offers = (m.offers as Array<{ value_type?: string }> | undefined) ?? [];
  return { found: true, name: link?.[1] ?? String(m.name ?? name), earnsPoints: offers.some((o) => o.value_type === 'EARN_POINTS'), ...(link ? { biltUrl: link[2] } : {}) };
}

export interface AppOptions {
  store: Store;
  /** Origins allowed to call the API from a browser; '*' allows any. */
  allowedOrigins?: string[];
  /** Where Bilt Checkout sends the customer afterwards (https, or http://localhost). */
  webOrigin?: string;
  checkoutClient?: Pick<typeof checkout, 'createSession' | 'getSession' | 'checkoutUrl'>;
  /** Whether Bilt Checkout can be used; defaults to true when a client or BILT_CLIENT_SECRET is present. */
  checkoutEnabled?: boolean;
  /** Looks a restaurant up on Bilt by name, live; defaults to the Bilt Member MCP. */
  biltLookup?: (name: string) => Promise<BiltLookup>;
  /** Gathers research on one venue; defaults to String. */
  researcher?: (target: ResearchTarget) => Promise<ResearchResult>;
  /** Writes the pitch summary from finished research; defaults to Claude. */
  summarizer?: (context: SummaryContext, research: ResearchResult) => Promise<PitchSummary>;
  /** Live Bilt data for the rep tool; defaults to the Bilt Member MCP, cached and rate-limited. */
  live?: LiveBilt;
  /** Which rep is visiting which venue; defaults to an in-memory list. */
  claims?: Claims;
}

export function createApp(opts: AppOptions) {
  const { store } = opts;
  const bilt = opts.checkoutClient ?? checkout;
  const allowed = opts.allowedOrigins ?? ['*'];
  const webOrigin = opts.webOrigin ?? 'http://localhost:3100';
  const checkoutEnabled = opts.checkoutEnabled ?? Boolean(opts.checkoutClient ?? process.env.BILT_CLIENT_SECRET);
  const researcher = opts.researcher ?? researchVenue;
  const biltLookup = opts.biltLookup ?? lookupOnBilt;
  const summarizer = opts.summarizer ?? summarizeResearch;
  const live = opts.live ?? new LiveBilt({ callTool: (name, args) => (mcp ??= new BiltMcp()).callTool(name, args) });
  const claims = opts.claims ?? new Claims();
  const PENDING_TIMEOUT_MS = 5 * 60_000;

  // The outcome of the most recent real call to each outside service, so the screens can show
  // plainly whether each one is working. Nothing here is assumed: "never" means not called yet.
  type Service = 'string' | 'claude' | 'biltMcp' | 'biltCheckout';
  const lastCall: Partial<Record<Service, { ok: boolean; at: string; error?: string }>> = {};
  async function tracked<T>(service: Service, call: () => Promise<T>): Promise<T> {
    try {
      const result = await call();
      lastCall[service] = { ok: true, at: new Date().toISOString() };
      return result;
    } catch (e) {
      lastCall[service] = { ok: false, at: new Date().toISOString(), error: (e as Error).message };
      throw e;
    }
  }

  const stageOf = (s: State, venueId: string): PipelineStage => s.pipeline[venueId]?.stage ?? 'prospect';
  const withState = ({ google: _google, ...v }: BaseVenue, s: State): Venue => ({ ...v, pilotTrigger: 'checkout', stage: stageOf(s, v.id) });

  /** Runs research in the background and records the outcome; the caller polls for it. */
  function startResearch(venue: BaseVenue): Promise<void> {
    return tracked('string', () => researcher({ venueId: venue.id, placeId: venue.google!.placeId, dataId: venue.google!.dataId, website: venue.website }))
      .then(async (result) => {
        const pitch = buildPitch(withState(venue, await store.read()), (await loadVenues()).venues);
        let summaryCheck: ResearchCheck = { part: 'summary', source: 'Claude (Anthropic API)', ok: true, detail: 'Written from the facts above' };
        const summary = await tracked('claude', () => summarizer(
          {
            name: venue.name,
            category: venue.category,
            nearby: pitch.nearby,
            nearestOnBilt: pitch.neighborsOnBilt.slice(0, 5).map((n) => ({ name: n.name, distanceMeters: n.distanceMeters, earnsPoints: n.biltStatus === 'earns_points' })),
          },
          result,
        )).catch((e) => {
          console.error(`summary for ${venue.id} failed:`, (e as Error).message);
          summaryCheck = { ...summaryCheck, ok: false, detail: `Claude request failed: ${(e as Error).message}` };
          return undefined;
        });
        return store.update((s) => {
          s.research[venue.id] = { ...result, checks: [...(result.checks ?? []), summaryCheck], ...(summary ? { summary } : {}), venueId: venue.id, status: 'ready', startedAt: s.research[venue.id]?.startedAt, finishedAt: new Date().toISOString() };
        });
      })
      .catch((e) => {
        console.error(`research for ${venue.id} failed:`, (e as Error).message);
        return store.update((s) => {
          s.research[venue.id] = { venueId: venue.id, status: 'failed', startedAt: s.research[venue.id]?.startedAt, finishedAt: new Date().toISOString(), error: `Google Maps lookup through String failed: ${(e as Error).message}`, sources: [] };
        });
      });
  }

  async function venueOr404(id: string): Promise<BaseVenue> {
    const v = (await loadVenues()).venues.find((x) => x.id === id);
    if (!v) throw new HttpError(404, 'VENUE_NOT_FOUND', `No venue "${id}"`);
    return v;
  }

  /** Moves a venue forward in the pipeline (never backwards unless forced by the rep). */
  function setStage(s: State, venueId: string, stage: PipelineStage, note?: string, pilotId?: string, force = false): PipelineEntry {
    const now = new Date().toISOString();
    const entry = (s.pipeline[venueId] ??= { venueId, stage: 'prospect', updatedAt: now, history: [{ stage: 'prospect', at: now }] });
    if (pilotId) entry.pilotId = pilotId;
    if (entry.stage !== stage && (force || STAGES.indexOf(stage) > STAGES.indexOf(entry.stage))) {
      entry.stage = stage;
      entry.updatedAt = now;
      entry.history.push({ stage, at: now, ...(note ? { note } : {}) });
    }
    return entry;
  }

  function buildLedger(s: State, pilot: Pilot, venue: BaseVenue): Ledger {
    const entries = s.ledger.filter((e) => e.pilotId === pilot.id).sort((a, b) => a.at.localeCompare(b.at));
    const live = entries.filter((e) => e.status !== 'void');
    const start = new Date(pilot.acceptedAt);
    const end = new Date(start.getTime() + pilot.terms.durationDays * 86_400_000);
    return {
      pilotId: pilot.id,
      venue: { id: venue.id, name: venue.name, address: venue.address },
      invoiceNumber: `PILOT-${pilot.id.slice(0, 8).toUpperCase()}`,
      periodStart: start.toISOString(),
      periodEnd: end.toISOString(),
      entries,
      totals: {
        orders: live.length,
        orderAmountCents: live.reduce((n, e) => n + (e.orderAmountCents ?? 0), 0),
        feeCents: live.reduce((n, e) => n + e.feeCents, 0),
      },
    };
  }

  function pilotOr404(s: State, id: string): Pilot {
    const p = s.pilots[id];
    if (!p) throw new HttpError(404, 'PILOT_NOT_FOUND', `No pilot "${id}"`);
    return p;
  }

  /** Reads the Checkout session and, the first time it is COMPLETED, writes the fee to the ledger. */
  async function syncOrder(orderId: string): Promise<OrderStatus> {
    const order = (await store.read()).orders[orderId];
    if (!order) throw new HttpError(404, 'ORDER_NOT_FOUND', `No order "${orderId}"`);
    if (order.status === 'OPEN') {
      const session = await bilt.getSession(order.sessionId);
      const status = (['COMPLETED', 'CANCELLED', 'EXPIRED', 'FAILED'] as const).find((x) => x === session.status);
      if (status) {
        await store.update((s) => {
          const o = s.orders[orderId];
          if (o.status !== 'OPEN') return;
          o.status = status;
          if (status !== 'COMPLETED') return;
          const pilot = s.pilots[o.pilotId];
          const entry: LedgerEntry = {
            id: randomUUID(),
            pilotId: o.pilotId,
            at: new Date().toISOString(),
            trigger: 'checkout',
            reference: o.sessionId,
            description: o.description,
            orderAmountCents: o.amountCents,
            feeCents: pilot.terms.perOrderFeeCents,
            status: 'confirmed',
            provenance: 'real',
          };
          s.ledger.push(entry);
          o.ledgerEntryId = entry.id;
        });
      }
    }
    const o = (await store.read()).orders[orderId];
    return { orderId, sessionId: o.sessionId, status: o.status, ...(o.ledgerEntryId ? { ledgerEntryId: o.ledgerEntryId } : {}) };
  }

  type Handler = (ctx: { params: Record<string, string>; query: URLSearchParams; body: () => Promise<any> }) => Promise<unknown>;
  const routes: Array<{ method: string; pattern: RegExp; keys: string[]; handler: Handler }> = [];
  function route(method: string, path: string, handler: Handler) {
    const keys: string[] = [];
    const pattern = new RegExp('^' + path.replace(/:(\w+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '/?$');
    routes.push({ method, pattern, keys, handler });
  }

  route('GET', '/api/health', async () => ({ ok: true }));

  // Where the data comes from and whether each source is working right now.
  route('GET', '/api/status', async () => {
    const [file, claudeVia] = await Promise.all([loadVenues(), claudeCredential()]);
    const service = (name: Service, configured: boolean, missing: string) => ({ configured, ...(configured ? {} : { missing }), lastCall: lastCall[name] ?? null });
    return {
      venueList: { source: 'Google Maps search, via String', fetchedAt: file.generatedAt, count: file.venues.length },
      biltStatus: { source: 'Bilt Member MCP (omnisearch)', checkedAt: file.biltSnapshotAt },
      services: {
        string: service('string', Boolean(process.env.STRING_API_KEY), 'STRING_API_KEY is not set'),
        claude: { ...service('claude', Boolean(claudeVia), NO_CLAUDE_CREDENTIAL), via: claudeVia },
        biltMcp: service('biltMcp', Boolean(opts.biltLookup) || existsSync(resolve(import.meta.dirname, '../../.secrets/bilt-mcp-tokens.json')), 'Not signed in: run `npm run mcp:tools`'),
        biltCheckout: service('biltCheckout', checkoutEnabled, 'BILT_CLIENT_SECRET is not set'),
      },
    };
  });

  route('GET', '/api/discover', async (): Promise<DiscoverResponse> => {
    const [file, s] = await Promise.all([loadVenues(), store.read()]);
    return {
      neighborhood: { name: AREA.name, center: AREA.center, bounds: AREA.bounds },
      venues: file.venues.map((v) => withState(v, s)),
      visitNext: rankVisitNext(file.venues).filter((i) => stageOf(s, i.venueId) === 'prospect'),
      biltSnapshotAt: file.biltSnapshotAt,
    };
  });

  route('GET', '/api/venues/:id/pitch', async ({ params }) => {
    const [venue, file, s] = await Promise.all([venueOr404(params.id), loadVenues(), store.read()]);
    return buildPitch(withState(venue, s), file.venues, s.research[venue.id]);
  });

  // A live look at Bilt for one restaurant, so the rep is not pitching from a stale list.
  route('GET', '/api/venues/:id/bilt-check', async ({ params }) => {
    const venue = await venueOr404(params.id);
    try {
      return { checkedAt: new Date().toISOString(), source: 'Bilt Member MCP (get_restaurant_by_name)', ...(await tracked('biltMcp', () => biltLookup(venue.name))) };
    } catch (e) {
      console.error(`live Bilt check for ${venue.id} failed:`, (e as Error).message);
      throw new HttpError(502, 'BILT_MCP_FAILED', `Bilt Member MCP lookup failed: ${(e as Error).message}`);
    }
  });

  route('GET', '/api/venues/:id/research', async ({ params }): Promise<VenueResearch> => {
    const venue = await venueOr404(params.id);
    return (await store.read()).research[venue.id] ?? { venueId: venue.id, status: 'not_started', sources: [] };
  });

  // Starts research when the rep selects a venue. Returns at once; poll GET until status is ready or failed.
  // Send { "refresh": true } to redo finished research.
  route('POST', '/api/venues/:id/research', async ({ params, body }): Promise<VenueResearch> => {
    const venue = await venueOr404(params.id);
    if (!venue.google?.placeId) throw new HttpError(409, 'NOT_RESEARCHABLE', `${venue.name} has no place id to look up`);
    const refresh = Boolean((await body().catch(() => ({})))?.refresh);
    const started = await store.update((s) => {
      const existing = s.research[venue.id];
      const stale = existing?.status === 'pending' && Date.now() - Date.parse(existing.startedAt ?? '') > PENDING_TIMEOUT_MS;
      if (existing && !stale && (existing.status === 'pending' || (existing.status === 'ready' && !refresh))) return null;
      return (s.research[venue.id] = { venueId: venue.id, status: 'pending', startedAt: new Date().toISOString(), sources: [] });
    });
    if (!started) return (await store.read()).research[venue.id];
    const pending = { ...started };
    void startResearch(venue);
    return pending;
  });

  route('GET', '/api/pipeline', async (): Promise<PipelineResponse> => {
    const [file, s] = await Promise.all([loadVenues(), store.read()]);
    const byId = new Map(file.venues.map((v) => [v.id, v]));
    return {
      entries: Object.values(s.pipeline)
        .filter((e) => byId.has(e.venueId))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map((e) => {
          const v = byId.get(e.venueId)!;
          return { ...e, venue: { id: v.id, name: v.name, address: v.address, biltStatus: v.biltStatus } };
        }),
    };
  });

  route('POST', '/api/venues/:id/stage', async ({ params, body }) => {
    const venue = await venueOr404(params.id);
    const { stage, note } = (await body()) as SetStageRequest;
    if (!STAGES.includes(stage)) throw new HttpError(400, 'BAD_STAGE', `stage must be one of ${STAGES.join(', ')}`);
    return store.update((s) => setStage(s, venue.id, stage, note, undefined, true));
  });

  route('POST', '/api/pilots', async ({ body }): Promise<Pilot> => {
    const req = (await body()) as StartPilotRequest;
    const name = req?.acceptedBy?.name?.trim();
    if (!req?.venueId || !name) throw new HttpError(400, 'BAD_REQUEST', 'venueId and acceptedBy.name are required');
    const venue = await venueOr404(req.venueId);
    if (venue.biltStatus === 'earns_points') throw new HttpError(409, 'ALREADY_PARTNER', `${venue.name} already earns points on Bilt`);
    return store.update((s) => {
      const existing = Object.values(s.pilots).find((p) => p.venueId === venue.id && p.status === 'active');
      if (existing) return existing;
      const pilot: Pilot = {
        id: randomUUID(),
        venueId: venue.id,
        status: 'active',
        terms: PILOT_TERMS,
        acceptedAt: new Date().toISOString(),
        acceptedBy: { name, role: req.acceptedBy.role?.trim() || 'Owner' },
      };
      s.pilots[pilot.id] = pilot;
      setStage(s, venue.id, 'pilot', 'Pilot terms accepted', pilot.id);
      return pilot;
    });
  });

  route('GET', '/api/pilots/:id', async ({ params }) => pilotOr404(await store.read(), params.id));

  route('GET', '/api/pilots/:id/ledger', async ({ params }): Promise<Ledger> => {
    const s = await store.read();
    const pilot = pilotOr404(s, params.id);
    // Pick up any payments finished since the last look.
    const open = Object.values(s.orders).filter((o) => o.pilotId === pilot.id && o.status === 'OPEN');
    await Promise.all(open.map((o) => syncOrder(o.orderId).catch(() => {})));
    return buildLedger(await store.read(), pilot, await venueOr404(pilot.venueId));
  });

  route('POST', '/api/orders', async ({ body }): Promise<CreateOrderResponse> => {
    const req = (await body()) as CreateOrderRequest;
    const items = req?.items ?? [];
    const valid = items.length > 0 && items.every((i) => i.sku && i.title && Number.isInteger(i.quantity) && i.quantity >= 1 && Number.isInteger(i.unitPriceCents) && i.unitPriceCents >= 0);
    if (!req?.venueId || !valid) throw new HttpError(400, 'BAD_REQUEST', 'venueId and at least one valid item are required');
    const venue = await venueOr404(req.venueId);
    const pilot = Object.values((await store.read()).pilots).find((p) => p.venueId === venue.id && p.status === 'active');
    if (!pilot) throw new HttpError(409, 'NO_ACTIVE_PILOT', `${venue.name} has no active pilot`);

    const orderId = `order_${randomUUID()}`;
    const idempotencyKey = randomUUID();
    const amountCents = items.reduce((n, i) => n + i.quantity * i.unitPriceCents, 0);
    const session = await bilt.createSession(
      {
        integratorCustomerId: 'guest',
        orderId,
        lineItems: items.map((i) => ({
          integratorSkuId: i.sku,
          title: i.title,
          lineItemType: 'PRODUCT',
          quantity: i.quantity,
          unitPriceCents: i.unitPriceCents,
          amountCents: i.quantity * i.unitPriceCents,
          currency: 'USD',
        })),
        metadata: { venueId: venue.id, pilotId: pilot.id },
        redirectOverrides: {
          paymentSuccess: `${webOrigin}/pilot/${pilot.id}?order=${orderId}`,
          sessionCancel: `${webOrigin}/pilot/${pilot.id}`,
          sessionExpired: `${webOrigin}/pilot/${pilot.id}`,
        },
      },
      idempotencyKey,
    );
    await store.update((s) => {
      s.orders[orderId] = {
        orderId,
        venueId: venue.id,
        pilotId: pilot.id,
        sessionId: session.sessionId,
        idempotencyKey,
        amountCents,
        description: items.map((i) => (i.quantity > 1 ? `${i.quantity} × ${i.title}` : i.title)).join(', '),
        status: 'OPEN',
        createdAt: new Date().toISOString(),
      };
    });
    return { orderId, sessionId: session.sessionId, checkoutUrl: bilt.checkoutUrl(session) };
  });

  route('GET', '/api/orders/:id', ({ params }) => syncOrder(params.id));

  // Adds a clearly labelled sample order to a pilot's ledger, for demos without a real payment.
  route('POST', '/api/pilots/:id/sample-order', async ({ params }): Promise<LedgerEntry> => {
    const SAMPLES: Array<[string, number]> = [['Sandwich and coffee', 1450], ['Lunch for two', 3200], ['Breakfast order', 950], ['Dinner pickup', 2600]];
    return store.update((s) => {
      const pilot = pilotOr404(s, params.id);
      if (pilot.status !== 'active') throw new HttpError(409, 'PILOT_NOT_ACTIVE', 'This pilot is no longer active');
      const [description, amount] = SAMPLES[s.ledger.filter((e) => e.pilotId === pilot.id).length % SAMPLES.length];
      const entry: LedgerEntry = {
        id: randomUUID(),
        pilotId: pilot.id,
        at: new Date().toISOString(),
        trigger: 'checkout',
        reference: `sample-${randomUUID().slice(0, 8)}`,
        description: `${description} (sample order)`,
        orderAmountCents: amount,
        feeCents: pilot.terms.perOrderFeeCents,
        status: 'confirmed',
        provenance: 'sample',
      };
      s.ledger.push(entry);
      return entry;
    });
  });

  async function handoff(s: State, pilot: Pilot): Promise<GraduationHandoff> {
    const venue = await venueOr404(pilot.venueId);
    const { totals } = buildLedger(s, pilot, venue);
    return {
      venueId: venue.id,
      pilotId: pilot.id,
      prefill: {
        businessName: venue.name,
        address: venue.address,
        contactName: pilot.acceptedBy.name,
        contactRole: pilot.acceptedBy.role,
        category: venue.category,
        pilotSummary: { ...totals, provenance: buildLedger(s, pilot, venue).entries.some((e) => e.provenance === 'sample') ? 'sample' : 'real' },
      },
      onboardingUrl: 'https://business.bilt.com',
    };
  }

  route('GET', '/api/pilots/:id/handoff', async ({ params }) => {
    const s = await store.read();
    return handoff(s, pilotOr404(s, params.id));
  });

  route('POST', '/api/pilots/:id/graduate', async ({ params }) => {
    await store.update((s) => {
      const pilot = pilotOr404(s, params.id);
      pilot.status = 'graduated';
      setStage(s, pilot.venueId, 'graduated', 'Handed off to Bilt onboarding', pilot.id);
    });
    const s = await store.read();
    return handoff(s, pilotOr404(s, params.id));
  });

  // ── Doorstep frontend ─────────────────────────────────────────────────────
  // The Doorstep screens keep one pilot per venue ({ stage, order? }) and poll it. These routes
  // hold that state, serve the order menu, and take payment, so prices never come from the browser.
  const stageIndex = (stage: DoorstepStage) => DOORSTEP_STAGES.indexOf(stage);
  const PIPELINE_FOR: Record<DoorstepStage, PipelineStage> = { pitched: 'pitched', opened: 'pitched', accepted: 'pilot', ordered: 'pilot', graduated: 'graduated' };

  /** The venue's own menu, as research read it from its website. There is no stand-in: with no menu, `problem` says why. */
  function menuFor(research?: VenueResearch): { items: Array<{ name: string; price: number }>; sourceUrl?: string; problem?: string } {
    const real = (research?.menu?.sampleItems ?? []).filter((i) => i.name && i.priceCents > 0).slice(0, 6);
    if (real.length) return { sourceUrl: research!.menu!.sourceUrl, items: real.map((i) => ({ name: i.name, price: i.priceCents / 100 })) };
    const problem =
      !research || research.status === 'not_started' ? 'This restaurant has not been researched yet, so its menu has not been read.'
      : research.status === 'pending' ? 'Research is still running; the menu has not been read yet.'
      : research.status === 'failed' ? `Research failed, so there is no menu. ${research.error ?? ''}`.trim()
      : `No menu could be read for this restaurant. ${research.checks?.find((c) => c.part === 'menu')?.detail ?? ''}`.trim();
    return { items: [], problem };
  }

  /** Moves a Doorstep pilot forward (never back) and keeps the rep's pipeline in step. */
  function advanceDoorstep(s: State, venueId: string, stage: DoorstepStage, order?: DoorstepOrder): DoorstepPilot {
    const current = s.doorstep[venueId] ?? { stage: 'pitched' as DoorstepStage };
    const next: DoorstepPilot = { stage: stageIndex(stage) > stageIndex(current.stage) ? stage : current.stage, ...(order ?? current.order ? { order: order ?? current.order } : {}) };
    // Record when each stage was first reached, for the pipeline's "days since" and account health.
    const now = new Date().toISOString();
    next.reachedAt = { ...current.reachedAt };
    for (const st of DOORSTEP_STAGES.slice(0, stageIndex(next.stage) + 1)) next.reachedAt[st] ??= now;
    s.doorstep[venueId] = next;
    setStage(s, venueId, PIPELINE_FOR[next.stage]);
    return next;
  }

  route('GET', '/api/doorstep/pilot/:id', async ({ params }): Promise<DoorstepPilot> => (await store.read()).doorstep[params.id] ?? { stage: 'pitched' });

  route('POST', '/api/doorstep/pilot/:id', async ({ params, body }): Promise<DoorstepPilot> => {
    const venue = await venueOr404(params.id);
    const stage = (await body())?.stage as DoorstepStage;
    if (!DOORSTEP_STAGES.includes(stage)) throw new HttpError(400, 'BAD_STAGE', `stage must be one of ${DOORSTEP_STAGES.join(', ')}`);
    // "ordered" is only ever set by a payment, below.
    if (stage === 'ordered') throw new HttpError(400, 'BAD_STAGE', 'Orders are recorded by paying, not by setting the stage');
    return store.update((s) => {
      if (stage === 'graduated' && stageIndex(s.doorstep[venue.id]?.stage ?? 'pitched') < stageIndex('accepted')) throw new HttpError(409, 'PILOT_NOT_ACCEPTED', 'The owner has not accepted the pilot yet');
      return advanceDoorstep(s, venue.id, stage);
    });
  });

  route('DELETE', '/api/doorstep/pilot/:id', async ({ params }): Promise<DoorstepPilot> => {
    await store.update((s) => {
      delete s.doorstep[params.id];
      if (s.pipeline[params.id]) setStage(s, params.id, 'prospect', 'Reset', undefined, true);
    });
    return { stage: 'pitched' };
  });

  route('GET', '/api/doorstep/menu/:id', async ({ params }) => {
    const venue = await venueOr404(params.id);
    return { ...menuFor((await store.read()).research[venue.id]), source: "The restaurant's website, read by String", checkout: checkoutEnabled ? 'bilt_checkout_staging' : 'not_configured' };
  });

  route('POST', '/api/doorstep/orders', async ({ body }) => {
    const req = await body();
    const venue = await venueOr404(String(req?.venueId ?? ''));
    const s = await store.read();
    if (stageIndex(s.doorstep[venue.id]?.stage ?? 'pitched') < stageIndex('accepted')) throw new HttpError(409, 'PILOT_NOT_ACCEPTED', 'The owner has not accepted the pilot yet');
    if (!checkoutEnabled) throw new HttpError(503, 'CHECKOUT_NOT_CONFIGURED', 'Bilt Checkout is not connected: BILT_CLIENT_SECRET is missing on the backend. No order was placed.');
    const menu = menuFor(s.research[venue.id]);
    if (!menu.items.length) throw new HttpError(409, 'NO_MENU', menu.problem!);
    const items = (Array.isArray(req.items) ? req.items : []).map((i: { name?: string; quantity?: number }) => {
      const onMenu = menu.items.find((m) => m.name === i.name);
      if (!onMenu || !Number.isInteger(i.quantity) || i.quantity! < 1 || i.quantity! > 9) throw new HttpError(400, 'BAD_ITEM', 'Each item must be on the menu, with a quantity from 1 to 9');
      return { name: onMenu.name, quantity: i.quantity!, price: onMenu.price };
    });
    if (!items.length) throw new HttpError(400, 'BAD_REQUEST', 'Add at least one item');
    const cents = (dollars: number) => Math.round(dollars * 100);
    const total = items.reduce((n: number, i: { quantity: number; price: number }) => n + i.quantity * cents(i.price), 0) / 100;

    // Bilt only redirects to https or http://localhost, so anything else falls back to the configured origin.
    const origin = /^(https:\/\/[^/]+|http:\/\/localhost(:\d+)?)$/.test(req.returnOrigin ?? '') ? req.returnOrigin : webOrigin;
    const orderId = `order_${randomUUID()}`;
    const back = `${origin}/order/${venue.id}`;
    const session = await tracked('biltCheckout', () => bilt.createSession(
      {
        integratorCustomerId: 'guest',
        orderId,
        lineItems: items.map((i: { name: string; quantity: number; price: number }, n: number) => ({
          integratorSkuId: `${venue.id}-${n + 1}`,
          title: i.name,
          lineItemType: 'PRODUCT',
          quantity: i.quantity,
          unitPriceCents: cents(i.price),
          amountCents: i.quantity * cents(i.price),
          currency: 'USD',
        })),
        metadata: { venueId: venue.id, source: 'doorstep-counter' },
        redirectOverrides: { paymentSuccess: `${back}?order=${orderId}`, sessionCancel: back, sessionExpired: back },
      },
      randomUUID(),
    ));
    await store.update((st) => {
      st.doorstepOrders[orderId] = { orderId, venueId: venue.id, sessionId: session.sessionId, order: { items, total, payment: 'bilt_checkout_staging', reference: session.sessionId }, status: 'OPEN', createdAt: new Date().toISOString() };
    });
    return { status: 'OPEN', payment: 'bilt_checkout_staging', orderId, checkoutUrl: bilt.checkoutUrl(session) };
  });

  // Called when the member returns from Bilt Checkout: confirms with Bilt before marking the order paid.
  route('GET', '/api/doorstep/orders/:id', async ({ params }) => {
    const record = (await store.read()).doorstepOrders[params.id];
    if (!record) throw new HttpError(404, 'ORDER_NOT_FOUND', `No order "${params.id}"`);
    if (record.status === 'OPEN') {
      const session = await tracked('biltCheckout', () => bilt.getSession(record.sessionId));
      const status = (['COMPLETED', 'CANCELLED', 'EXPIRED', 'FAILED'] as const).find((x) => x === session.status);
      if (status) {
        await store.update((s) => {
          const o = s.doorstepOrders[params.id];
          if (o.status !== 'OPEN') return;
          o.status = status;
          if (status === 'COMPLETED') advanceDoorstep(s, o.venueId, 'ordered', o.order);
        });
      }
    }
    const s = await store.read();
    const o = s.doorstepOrders[params.id];
    return { orderId: o.orderId, status: o.status, pilot: s.doorstep[o.venueId] ?? { stage: 'pitched' } };
  });

  // ── Field sales: visit log and pipeline overview ─────────────────────────
  // Every visit a rep logs, and one summary the pipeline and team screens read. Nothing here is estimated:
  // counts come from logged visits, pilot stages and orders confirmed by Bilt Checkout.
  route('POST', '/api/doorstep/visits/:id', async ({ params, body }): Promise<VisitRecord> => {
    const venue = await venueOr404(params.id);
    const req = (await body()) ?? {};
    const outcome = req.outcome as VisitOutcome;
    if (!VISIT_OUTCOMES.includes(outcome)) throw new HttpError(400, 'BAD_OUTCOME', `outcome must be one of ${VISIT_OUTCOMES.join(', ')}`);
    const objections = Array.isArray(req.objections) ? [...new Set(req.objections as VisitObjection[])] : [];
    if (objections.some((o) => !VISIT_OBJECTIONS.includes(o))) throw new HttpError(400, 'BAD_OBJECTION', `objections must be from ${VISIT_OBJECTIONS.join(', ')}`);
    const note = typeof req.note === 'string' ? req.note.trim().slice(0, 500) : '';
    const visit: VisitRecord = { id: `visit_${randomUUID()}`, venueId: venue.id, at: new Date().toISOString(), outcome, objections, ...(note ? { note } : {}) };
    await store.update((st) => {
      st.visits.push(visit);
      if (stageOf(st, venue.id) === 'prospect') setStage(st, venue.id, 'pitched', `Visit: ${outcome}`);
    });
    return visit;
  });

  route('GET', '/api/doorstep/visits/:id', async ({ params }) => {
    const venue = await venueOr404(params.id);
    return { visits: (await store.read()).visits.filter((v) => v.venueId === venue.id).reverse() }; // stored oldest first
  });

  route('GET', '/api/doorstep/overview', async () => {
    const s = await store.read();
    const now = Date.now();
    const days = (iso?: string) => (iso ? Math.floor((now - Date.parse(iso)) / 864e5) : undefined);
    const ids = new Set([...Object.keys(s.doorstep), ...s.visits.map((v) => v.venueId)]);
    const venues: Record<string, unknown> = {};
    for (const id of ids) {
      const pilot = s.doorstep[id];
      const visits = s.visits.filter((v) => v.venueId === id).reverse(); // newest first
      const paid = Object.values(s.doorstepOrders).filter((o) => o.venueId === id && o.status === 'COMPLETED').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const accepted = pilot?.reachedAt?.accepted;
      const health = !pilot || stageIndex(pilot.stage) < stageIndex('accepted') ? undefined
        : !paid.length ? { state: 'no_orders' as const, days: days(accepted) }
        : days(paid[0].createdAt)! > 7 ? { state: 'quiet' as const, days: days(paid[0].createdAt) }
        : { state: 'active' as const, days: days(paid[0].createdAt) };
      venues[id] = {
        stage: pilot?.stage ?? 'pitched',
        started: Boolean(pilot),
        reachedAt: pilot?.reachedAt ?? {},
        visits: visits.length,
        lastVisit: visits[0],
        orders: { count: paid.length, total: Math.round(paid.reduce((n, o) => n + o.order.total * 100, 0)) / 100, lastAt: paid[0]?.createdAt },
        research: s.research[id]?.status ?? 'not_started',
        ...(health ? { health } : {}),
      };
    }
    const tally = <T extends string>(keys: readonly T[], pick: (v: VisitRecord) => T[]) =>
      Object.fromEntries(keys.map((k) => [k, s.visits.filter((v) => pick(v).includes(k)).length])) as Record<T, number>;
    const reached = (st: DoorstepStage) => Object.values(s.doorstep).filter((p) => stageIndex(p.stage) >= stageIndex(st)).length;
    return {
      generatedAt: new Date(now).toISOString(),
      venues,
      totals: {
        visits: s.visits.length,
        venuesVisited: new Set(s.visits.map((v) => v.venueId)).size,
        outcomes: tally(VISIT_OUTCOMES, (v) => [v.outcome]),
        objections: tally(VISIT_OBJECTIONS, (v) => v.objections),
        funnel: Object.fromEntries(DOORSTEP_STAGES.map((st) => [st, reached(st)])) as Record<DoorstepStage, number>,
        orders: Object.values(s.doorstepOrders).filter((o) => o.status === 'COMPLETED').length,
      },
    };
  });

  // ---- Rep tool: live Bilt data (cached, at most 60 MCP calls a minute) ----
  const num = (q: URLSearchParams, k: string, fallback: number) => {
    const v = Number(q.get(k));
    return Number.isFinite(v) && q.get(k) !== null ? v : fallback;
  };
  const liveCall = async <T>(fn: () => Promise<T>) => {
    try {
      return await tracked('biltMcp', fn);
    } catch (e) {
      if (e instanceof RateLimited) throw e;
      throw new HttpError(502, 'BILT_MCP_FAILED', `Bilt Member MCP failed: ${(e as Error).message}`);
    }
  };

  // Bilt restaurants near a point, optionally of one cuisine.
  route('GET', '/api/live/partners', async ({ query }) => {
    const cuisine = (query.get('cuisine') ?? '').trim().slice(0, 40);
    const lat = num(query, 'lat', AREA.center.lat), lng = num(query, 'lng', AREA.center.lng);
    const miles = Math.min(2, Math.max(0.1, num(query, 'miles', 0.6)));
    return liveCall(() => live.partners(cuisine ? `${cuisine} restaurants` : 'restaurants', lat, lng, miles));
  });

  // Open tables tonight at one Bilt restaurant.
  route('GET', '/api/live/availability/:catalogId', async ({ params, query }) => {
    if (!/^[0-9a-f-]{36}$/i.test(params.catalogId)) throw new HttpError(400, 'BAD_ID', 'Not a Bilt merchant id');
    const date = /^\d{4}-\d{2}-\d{2}$/.test(query.get('date') ?? '') ? query.get('date')! : new Date().toISOString().slice(0, 10);
    return liveCall(() => live.availability(params.catalogId, `${date}T17:00:00`, `${date}T22:00:00`));
  });

  // ---- Rep tool: claims, shared by every rep over server-sent events ----
  const sweeper = setInterval(() => claims.sweep(), 30_000);
  sweeper.unref?.();
  const repFrom = (b: any) => {
    const id = typeof b?.rep?.id === 'string' ? b.rep.id.slice(0, 40) : '';
    const name = typeof b?.rep?.name === 'string' ? b.rep.name.slice(0, 60) : '';
    if (!id || !name) throw new HttpError(400, 'BAD_REP', 'rep { id, name } is required');
    return { id, name };
  };
  const venueId = (id: string) => {
    if (!/^[a-z0-9-]{1,80}$/.test(id)) throw new HttpError(400, 'BAD_VENUE', 'Not a venue id');
    return id;
  };

  route('GET', '/api/reps/claims', async () => ({ claims: claims.list() }));
  route('POST', '/api/reps/claims/:venueId', async ({ params, body }) => claims.claim(venueId(params.venueId), repFrom(await body())));
  route('POST', '/api/reps/claims/:venueId/touch', async ({ params, body }) => {
    const c = claims.touch(venueId(params.venueId), repFrom(await body()).id);
    if (!c) throw new HttpError(404, 'NOT_CLAIMED', 'You do not hold this venue');
    return c;
  });
  route('POST', '/api/reps/claims/:venueId/release', async ({ params, body }) => {
    const b = await body();
    return { released: claims.release(venueId(params.venueId), repFrom(b).id, b?.reason === 'ended' ? 'ended' : 'released') };
  });
  route('GET', '/api/reps/claims/stream', async () => {
    const enc = new TextEncoder();
    let stop = () => {};
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const send = (e: ClaimEvent | { type: 'snapshot'; claims: unknown }) => controller.enqueue(enc.encode(`data: ${JSON.stringify(e)}\n\n`));
        send({ type: 'snapshot', claims: claims.list() });
        const off = claims.subscribe(send);
        const ping = setInterval(() => controller.enqueue(enc.encode(': ping\n\n')), 20_000);
        stop = () => { off(); clearInterval(ping); };
      },
      cancel() { stop(); },
    });
    return new Response(stream, { headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' } });
  });

  return async function handle(req: Request): Promise<Response> {
    const origin = req.headers.get('origin');
    const cors: Record<string, string> = {};
    if (allowed.includes('*')) cors['Access-Control-Allow-Origin'] = '*';
    else if (origin && allowed.includes(origin)) {
      cors['Access-Control-Allow-Origin'] = origin;
      cors.Vary = 'Origin';
    }
    const json = (status: number, data: unknown) =>
      new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors } });

    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '600' } });
    }
    const path = new URL(req.url).pathname;
    try {
      for (const r of routes) {
        const m = r.method === req.method ? r.pattern.exec(path) : null;
        if (!m) continue;
        const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
        const body = async () => {
          try {
            return await req.json();
          } catch {
            throw new HttpError(400, 'BAD_JSON', 'Request body must be JSON');
          }
        };
        const out = await r.handler({ params, query: new URL(req.url).searchParams, body });
        if (out instanceof Response) {
          for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
          return out;
        }
        return json(200, out);
      }
      throw new HttpError(404, 'NOT_FOUND', `No route for ${req.method} ${path}`);
    } catch (e) {
      if (e instanceof HttpError) return json(e.status, { error: { code: e.code, message: e.message } });
      if (e instanceof RateLimited) return json(429, { error: { code: 'RATE_LIMITED', message: e.message } });
      if (e instanceof ClaimTaken) return json(409, { error: { code: 'CLAIMED', message: e.message }, claim: e.claim });
      if (e instanceof checkout.CheckoutError) return json(502, { error: { code: `CHECKOUT_${e.code}`, message: e.message } });
      console.error(`${req.method} ${path} failed:`, (e as Error).message);
      return json(500, { error: { code: 'INTERNAL', message: 'Something went wrong on the server.' } });
    }
  };
}
