// HTTP API. `createApp` returns a web-standard (Request) => Response handler, so the same code
// runs under node:http locally and under a serverless host.
import { existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { resolve } from 'node:path';
import type { Lead, LeadDetail, LeadsResponse, LeadStage, LeadStatus, LiveCheck, OwnerPitch, PitchSummary, ResearchCheck, ResearchStep, VenueResearch } from '../../src/types.ts';
import { LiveBilt, RateLimited } from '../bilt/live.ts';
import { BiltMcp } from '../bilt/mcp-client.ts';
import { AREA } from '../data/area.ts';
import { HOMES_RADIUS_M, loadCity, type CityFile } from '../data/city.ts';
import { loadBiltListings, loadVenues, offerLines, neighborsOnBilt, rankLeads, type BaseVenue, type RankedLead } from '../data/venues.ts';
import { researchVenue, type Report, type ResearchResult, type ResearchTarget } from '../research/research.ts';
import { claudeCredential, NO_CLAUDE_CREDENTIAL, summarizeResearch, type SummaryContext } from '../research/summary.ts';
import { Claims, ClaimTaken, type ClaimEvent } from '../reps/claims.ts';
import type { State, Store } from '../store/store.ts';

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
  /** Looks a restaurant up on Bilt by name, live; defaults to the Bilt Member MCP. */
  biltLookup?: (name: string) => Promise<BiltLookup>;
  /** Gathers research on one venue; defaults to String. */
  researcher?: (target: ResearchTarget, report?: Report) => Promise<ResearchResult>;
  /** Writes the pitch summary from finished research; defaults to Claude. */
  summarizer?: (context: SummaryContext, research: ResearchResult) => Promise<PitchSummary>;
  /** Live Bilt data for the rep tool; defaults to the Bilt Member MCP, cached and rate-limited. */
  live?: LiveBilt;
  /** Which rep is visiting which venue; defaults to an in-memory list. */
  claims?: Claims;
}

const STAGES: LeadStage[] = ['shown', 'opened', 'interested'];
const LIST_SIZE = 25;
/** A live Bilt lookup is trusted for a day, then run again. */
const LIVE_CHECK_MAX_AGE_MS = 24 * 3_600_000;
const sameName = (a: string, b: string) => {
  const n = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, '');
  return n(a).includes(n(b)) || n(b).includes(n(a));
};
/** The calls research makes, in the order the app lists them. */
const STEPS: Array<ResearchStep['key']> = ['listing', 'bilt', 'reviews', 'menu', 'summary'];
const PENDING_TIMEOUT_MS = 5 * 60_000;
/** The parts research must have before a pitch can be shown. Busy hours and the menu are extras. */
const REQUIRED: Array<ResearchCheck['part']> = ['listing', 'reviews', 'summary'];
const PART_LABEL: Record<ResearchCheck['part'], string> = { listing: 'Google listing', busy_hours: 'Busy hours', reviews: 'Reviews', menu: 'Menu', bilt: 'Bilt lookup', summary: 'Summary' };

/** This computer's address on the local network, so a phone on the same Wi-Fi can open the pitch. */
function lanAddress(): string | undefined {
  for (const list of Object.values(networkInterfaces())) for (const n of list ?? []) if (n.family === 'IPv4' && !n.internal) return n.address;
  return undefined;
}

export function createApp(opts: AppOptions) {
  const { store } = opts;
  const allowed = opts.allowedOrigins ?? ['*'];
  const researcher = opts.researcher ?? researchVenue;
  const biltLookup = opts.biltLookup ?? lookupOnBilt;
  const summarizer = opts.summarizer ?? summarizeResearch;
  const live = opts.live ?? new LiveBilt({ callTool: (name, args) => (mcp ??= new BiltMcp()).callTool(name, args) });
  const claims = opts.claims ?? new Claims();

  // The outcome of the most recent real call to each outside service, so the app can show
  // plainly whether each one is working. `null` means not called since the server started.
  type Service = 'string' | 'claude' | 'biltMcp';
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

  /** The venue list with the live Bilt lookups applied: anything found on Bilt live counts as on Bilt. */
  async function currentVenues(): Promise<BaseVenue[]> {
    const [{ venues }, s] = await Promise.all([loadVenues(), store.read()]);
    return venues.map((v) => {
      const live = s.biltLive[v.id];
      return v.biltStatus === 'not_on_bilt' && live?.found ? { ...v, biltStatus: live.earnsPoints ? 'earns_points' : 'bookable_only' } : v;
    });
  }

  async function leadOr404(id: string): Promise<{ lead: RankedLead; venues: BaseVenue[] }> {
    const venues = await currentVenues();
    const lead = rankLeads(venues).find((l) => l.venue.id === id);
    if (!lead) throw new HttpError(404, 'LEAD_NOT_FOUND', `"${id}" is not a lead: it is on Bilt already, or not in this area`);
    return { lead, venues };
  }

  // Before a restaurant is shown as a lead it is looked up on Bilt, live. One that Bilt already
  // lists is dropped from the leads, which lets the next one in, so this repeats until the whole
  // visible list has been checked. One run at a time; lookups go one after another.
  let checking: Promise<void> | null = null;
  function checkLeadsLive(): Promise<void> {
    checking ??= (async () => {
      for (let pass = 0; pass < 5; pass++) {
        const [venues, s] = await Promise.all([currentVenues(), store.read()]);
        const due = rankLeads(venues).slice(0, LIST_SIZE).filter(({ venue }) => {
          const last = s.biltLive[venue.id];
          return !last || last.error || Date.now() - Date.parse(last.checkedAt) > LIVE_CHECK_MAX_AGE_MS;
        });
        if (!due.length) return;
        for (const { venue } of due) {
          const result = await tracked('biltMcp', () => biltLookup(venue.name)).then(
            (r) => ({ found: r.found && sameName(r.name ?? venue.name, venue.name), earnsPoints: Boolean(r.earnsPoints) }),
            (e: Error) => ({ error: e.message }),
          );
          await store.update((st) => { st.biltLive[venue.id] = { checkedAt: new Date().toISOString(), ...result }; });
          if ('error' in result) return; // the service is failing; say so rather than hammer it
        }
      }
    })().finally(() => { checking = null; });
    return checking;
  }

  const researchOf = (s: State, id: string): VenueResearch => {
    const r = s.research[id] ?? { venueId: id, status: 'not_started' as const, sources: [] };
    if (r.status === 'pending' && Date.now() - Date.parse(r.startedAt ?? '') > PENDING_TIMEOUT_MS) return { ...r, status: 'failed', error: 'Research did not finish within 5 minutes.' };
    return r;
  };

  /** What finished research still lacks before it can carry a pitch, each with the reason. */
  function missing(r: VenueResearch): string[] {
    if (r.status !== 'ready') return [];
    return REQUIRED.flatMap((part) => {
      const check = r.checks?.find((c) => c.part === part);
      return check?.ok ? [] : [`${PART_LABEL[part]}: ${check?.detail ?? 'not gathered'}`];
    });
  }

  function statusOf(s: State, id: string): LeadStatus {
    const r = researchOf(s, id);
    if (r.status === 'pending') return 'researching';
    if (r.status === 'failed') return 'failed';
    if (r.status === 'not_started') return 'new';
    if (missing(r).length) return 'thin';
    return s.leads[id]?.stage ?? 'ready';
  }

  const toLead = ({ venue, rank, reason, score, signals }: RankedLead, s: State, city: CityFile | null): Lead => ({
    id: venue.id,
    name: venue.name,
    category: venue.category.replace(/ restaurant$/i, ''),
    address: venue.address.split(',')[0],
    location: venue.location,
    ...(venue.rating !== undefined ? { rating: venue.rating, reviews: venue.reviews ?? 0 } : {}),
    rank,
    score,
    signals,
    reason,
    status: statusOf(s, venue.id),
    ...(venue.phone ? { phone: venue.phone } : {}),
    ...(venue.website ? { website: venue.website } : {}),
    ...(city?.byVenue[venue.id] ? { city: city.byVenue[venue.id] } : {}),
  });

  /** Moves a pitch forward, never back. */
  function advance(s: State, id: string, stage: LeadStage) {
    const current = s.leads[id];
    if (!current || STAGES.indexOf(stage) > STAGES.indexOf(current.stage)) s.leads[id] = { ...current, stage, updatedAt: new Date().toISOString() };
  }

  /** Runs research in the background and records the outcome; the caller polls for it. */
  async function startResearch(venue: BaseVenue, venues: BaseVenue[]): Promise<void> {
    const neighbors = neighborsOnBilt(venue.location, venues);
    const local = (await loadCity())?.byVenue[venue.id];
    const now = () => new Date().toISOString();
    const settled = (st: ResearchStep) => st.state === 'done' || st.state === 'failed' || st.state === 'skipped';
    /** Records one call starting or settling, with what it found, so the rep's screen can follow along. */
    const step = (key: ResearchStep['key'], state: ResearchStep['state'], detail: string, found?: Partial<VenueResearch>) =>
      store.update((s) => {
        const r = s.research[venue.id];
        if (r?.status !== 'pending') return;
        r.steps = (r.steps ?? []).map((st) => (st.key !== key ? st : { ...st, state, detail, startedAt: st.startedAt ?? now(), ...(state === 'running' ? {} : { finishedAt: now() }) }));
        if (found) Object.assign(r, found);
      }).catch((e) => console.error(`recording the ${key} step for ${venue.id} failed:`, (e as Error).message));

    // The live Bilt lookup runs alongside; if it fails, research still stands and the failure is recorded.
    void step('bilt', 'running', 'Looking the name up on Bilt');
    const bilt = tracked('biltMcp', () => biltLookup(venue.name)).then(
      (found) => ({ found }),
      (e: Error) => ({ error: e.message }),
    ).then((live) => {
      const check: ResearchCheck = {
        part: 'bilt',
        source: 'Bilt Member MCP, live',
        ok: 'found' in live,
        detail: 'error' in live ? `Bilt Member MCP lookup failed: ${live.error}`
          : !live.found.found ? 'No Bilt listing matches this name'
          : `Already listed on Bilt as ${live.found.name}${live.found.earnsPoints ? ', and members earn points there' : ''}`,
      };
      void step('bilt', check.ok ? 'done' : 'failed', check.detail, 'found' in live ? { bilt: live.found } : undefined);
      return { live, check };
    });
    /** Closes any step the calls above did not report on themselves, from the outcome recorded for it. */
    const closeSteps = (steps: ResearchStep[] | undefined, checks: ResearchCheck[], otherwise: string): ResearchStep[] =>
      (steps ?? []).map((st) => {
        if (settled(st)) return st;
        const check = checks.find((c) => c.part === st.key);
        return check ? { ...st, state: check.ok ? 'done' : 'failed', detail: check.detail, finishedAt: now() } : { ...st, state: 'skipped', detail: otherwise, finishedAt: now() };
      });

    return tracked('string', () => researcher({ venueId: venue.id, placeId: venue.google!.placeId, dataId: venue.google!.dataId, website: venue.website }, step))
      .then(async (result) => {
        const { live, check: biltCheck } = await bilt;
        let summaryCheck: ResearchCheck = { part: 'summary', source: 'Claude (Anthropic API)', ok: true, detail: 'Written from the facts above' };
        void step('summary', 'running', 'Claude is writing the talking points from the facts above');
        const summary = await tracked('claude', () => summarizer({ name: venue.name, category: venue.category, nearestOnBilt: neighbors, ...(local ? { homesWithinFiveMinuteWalk: local.homes.units, ...(local.health?.grade ? { healthGrade: local.health.grade } : {}), ...(local.liquor ? { servesAlcohol: true } : {}) } : {}) }, result)).catch((e) => {
          console.error(`summary for ${venue.id} failed:`, (e as Error).message);
          summaryCheck = { ...summaryCheck, ok: false, detail: `Claude request failed: ${(e as Error).message}` };
          return undefined;
        });
        return store.update((s) => {
          const checks = [...(result.checks ?? []), biltCheck, summaryCheck];
          s.research[venue.id] = {
            ...result,
            ...('found' in live ? { bilt: live.found } : {}),
            ...(summary ? { summary } : {}),
            checks,
            steps: closeSteps(s.research[venue.id]?.steps, checks, 'Not run'),
            venueId: venue.id,
            status: 'ready',
            startedAt: s.research[venue.id]?.startedAt,
            finishedAt: now(),
          };
        });
      })
      .catch(async (e) => {
        console.error(`research for ${venue.id} failed:`, (e as Error).message);
        const { check: biltCheck } = await bilt;
        const error = `Google Maps lookup through String failed: ${(e as Error).message}`;
        return store.update((s) => {
          const prev = s.research[venue.id];
          const listing: ResearchCheck = { part: 'listing', source: 'Google Maps, via String', ok: false, detail: `String request failed: ${(e as Error).message}` };
          s.research[venue.id] = { venueId: venue.id, status: 'failed', startedAt: prev?.startedAt, finishedAt: now(), error, sources: [], ...(prev?.bilt ? { bilt: prev.bilt } : {}), steps: closeSteps(prev?.steps, [listing, biltCheck], 'Not run: it needs the Google listing, which failed') };
        });
      });
  }

  type Handler = (ctx: { params: Record<string, string>; query: URLSearchParams; body: () => Promise<any> }) => Promise<unknown>;
  const routes: Array<{ method: string; pattern: RegExp; keys: string[]; handler: Handler }> = [];
  function route(method: string, path: string, handler: Handler) {
    const keys: string[] = [];
    const pattern = new RegExp('^' + path.replace(/:(\w+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '/?$');
    routes.push({ method, pattern, keys, handler });
  }

  route('GET', '/api/health', async () => ({ ok: true, lan: lanAddress() ?? null }));

  // Where the data comes from and whether each source is working right now.
  route('GET', '/api/status', async () => {
    const [file, city, s, claudeVia] = await Promise.all([loadVenues(), loadCity(), store.read(), claudeCredential()]);
    const researched = Object.values(s.research).filter((r) => r.status === 'ready');
    const have = (pick: (r: VenueResearch) => unknown) => researched.filter((r) => Boolean(pick(r))).length;
    const service = (name: Service, configured: boolean, absent: string) => ({ configured, ...(configured ? {} : { missing: absent }), lastCall: lastCall[name] ?? null });
    return {
      venueList: { source: 'Google Maps search, via String', fetchedAt: file.generatedAt, count: file.venues.length },
      biltStatus: { source: 'Bilt Member MCP (omnisearch)', checkedAt: file.biltSnapshotAt },
      // Public records, and how many restaurants each one has a confident match for.
      city: city ? { fetchedAt: city.fetchedAt, venues: city.venues, matched: city.matched, homesRadiusMeters: HOMES_RADIUS_M } : null,
      // How much of each kind of data the listing and the research so far have actually produced.
      coverage: {
        venues: file.venues.length,
        website: file.venues.filter((v) => v.website).length,
        phone: file.venues.filter((v) => v.phone).length,
        rating: file.venues.filter((v) => v.rating !== undefined).length,
        researched: researched.length,
        busyHours: have((r) => r.busyness),
        reviews: have((r) => r.reviews),
        menu: have((r) => r.menu),
        systems: have((r) => r.systems?.length),
        biltPartnerSystem: have((r) => r.systems?.some((x) => x.biltPartner)),
      },
      services: {
        string: service('string', Boolean(process.env.STRING_API_KEY), 'STRING_API_KEY is not set'),
        claude: { ...service('claude', Boolean(claudeVia), NO_CLAUDE_CREDENTIAL), via: claudeVia },
        biltMcp: service('biltMcp', Boolean(opts.biltLookup) || existsSync(resolve(import.meta.dirname, '../../.secrets/bilt-mcp-tokens.json')), 'Not signed in: run `npm run mcp:tools`'),
      },
    };
  });

  // The rep's list: the restaurants most worth a visit, best first. `?all=1` returns every lead, not just the top 25.
  route('GET', '/api/leads', async ({ query }): Promise<LeadsResponse> => {
    void checkLeadsLive();
    const [venues, s, file, city, listings] = await Promise.all([currentVenues(), store.read(), loadVenues(), loadCity(), loadBiltListings()]);
    const leads = rankLeads(venues).slice(0, query.get('all') ? undefined : LIST_SIZE);
    const saved = new Map(file.venues.map((v) => [v.id, v]));
    const liveCheck: LiveCheck = {
      checked: leads.filter(({ venue }) => s.biltLive[venue.id]?.found === false).length,
      total: leads.length,
      removed: venues.filter((v) => v.biltStatus !== 'not_on_bilt' && saved.get(v.id)!.biltStatus === 'not_on_bilt').map((v) => v.name),
    };
    const error = leads.map(({ venue }) => s.biltLive[venue.id]?.error).find(Boolean);
    return {
      area: { name: AREA.name, center: AREA.center, bounds: AREA.bounds },
      leads: leads.map((l) => toLead(l, s, city)),
      onBilt: venues.filter((v) => v.biltStatus !== 'not_on_bilt').map((v) => {
        const listing = v.biltRestaurantId ? listings.get(v.biltRestaurantId) : undefined;
        const biltUrl = v.biltUrl ?? listing?.url;
        return {
          name: v.name,
          category: v.category.replace(/ restaurant$/i, ''),
          location: v.location,
          earnsPoints: v.biltStatus === 'earns_points',
          offers: offerLines(listing),
          ...(listing?.description ? { description: listing.description } : {}),
          ...(biltUrl ? { biltUrl } : {}),
        };
      }),
      liveCheck: { ...liveCheck, ...(error ? { error: `Bilt Member MCP lookup failed: ${error}` } : {}) },
    };
  });

  route('GET', '/api/leads/:id', async ({ params }): Promise<LeadDetail> => {
    const [{ lead, venues }, s, city] = await Promise.all([leadOr404(params.id), store.read(), loadCity()]);
    const research = researchOf(s, lead.venue.id);
    const contact = s.leads[lead.venue.id]?.contact;
    return { ...toLead(lead, s, city), research, missing: missing(research), neighbors: neighborsOnBilt(lead.venue.location, venues), ...(contact ? { contact } : {}) };
  });

  // Starts research. Returns at once; poll GET /api/leads/:id until the status settles.
  // Send { "refresh": true } to redo finished research.
  route('POST', '/api/leads/:id/research', async ({ params, body }): Promise<{ status: LeadStatus }> => {
    const { lead, venues } = await leadOr404(params.id);
    const venue = lead.venue;
    if (!venue.google?.placeId) throw new HttpError(409, 'NOT_RESEARCHABLE', `${venue.name} has no Google place id to look up`);
    const refresh = Boolean((await body().catch(() => ({})))?.refresh);
    const started = await store.update((s) => {
      const existing = researchOf(s, venue.id);
      if (existing.status === 'pending' || (existing.status === 'ready' && !refresh)) return false;
      s.research[venue.id] = { venueId: venue.id, status: 'pending', startedAt: new Date().toISOString(), sources: [], steps: STEPS.map((key) => ({ key, state: 'waiting' })) };
      return true;
    });
    if (started) void startResearch(venue, venues);
    return { status: statusOf(await store.read(), venue.id) };
  });

  // The rep showing the QR code, and the owner opening the page, each move the pitch forward.
  route('POST', '/api/leads/:id/stage', async ({ params, body }): Promise<{ status: LeadStatus }> => {
    const { lead } = await leadOr404(params.id);
    const stage = (await body())?.stage as LeadStage;
    if (stage !== 'shown' && stage !== 'opened') throw new HttpError(400, 'BAD_STAGE', 'stage must be "shown" or "opened"');
    return store.update((s) => {
      if (['new', 'researching', 'failed', 'thin'].includes(statusOf(s, lead.venue.id))) throw new HttpError(409, 'NOT_READY', 'Research has to finish before this restaurant can be pitched');
      advance(s, lead.venue.id, stage);
      return { status: statusOf(s, lead.venue.id) };
    });
  });

  // The owner asking to be contacted.
  route('POST', '/api/leads/:id/interest', async ({ params, body }): Promise<{ status: LeadStatus }> => {
    const { lead } = await leadOr404(params.id);
    const req = await body();
    const name = String(req?.name ?? '').trim().slice(0, 80);
    const phone = String(req?.phone ?? '').trim().slice(0, 30);
    if (!name) throw new HttpError(400, 'BAD_NAME', 'Please enter your name');
    if (phone.replace(/\D/g, '').length < 7) throw new HttpError(400, 'BAD_PHONE', 'Please enter a phone number');
    return store.update((s) => {
      if (['new', 'researching', 'failed', 'thin'].includes(statusOf(s, lead.venue.id))) throw new HttpError(409, 'NOT_READY', 'This pitch is not ready yet');
      advance(s, lead.venue.id, 'interested');
      s.leads[lead.venue.id].contact = { name, phone, at: new Date().toISOString() };
      return { status: statusOf(s, lead.venue.id) };
    });
  });

  // Forgets the pitch (not the research), so the rep can run it again.
  route('DELETE', '/api/leads/:id', async ({ params }): Promise<{ status: LeadStatus }> => {
    const { lead } = await leadOr404(params.id);
    return store.update((s) => {
      delete s.leads[lead.venue.id];
      return { status: statusOf(s, lead.venue.id) };
    });
  });

  // What the owner sees after scanning the QR code. Nothing here is for the rep's eyes only.
  route('GET', '/api/pitch/:id', async ({ params }): Promise<OwnerPitch> => {
    const [{ lead, venues }, s, city] = await Promise.all([leadOr404(params.id), store.read(), loadCity()]);
    const homes = city?.byVenue[lead.venue.id]?.homes.units;
    const r = researchOf(s, lead.venue.id);
    if (r.status !== 'ready' || missing(r).length || !r.summary) throw new HttpError(409, 'NOT_READY', 'This pitch is not ready yet. Ask your Bilt rep to finish the research first.');
    const window = r.busyness?.quietWindows.find((w) => w.days === 'Weekdays') ?? r.busyness?.quietWindows[0];
    const days = window && r.busyness!.byDay.filter((d) => (d.day === 'Saturday' || d.day === 'Sunday') === (window.days === 'Weekends'));
    const hours = days && Array.from({ length: 24 }, (_, hour) => ({ hour, pct: Math.round(days.reduce((n, d) => n + (d.hours.find((h) => h.hour === hour)?.pct ?? 0), 0) / days.length) })).filter((h) => h.pct > 0);
    return {
      id: lead.venue.id,
      name: lead.venue.name,
      headline: r.summary.headline,
      ...(r.profile?.rating != null && r.profile.reviewCount ? { reputation: { rating: r.profile.rating, reviewCount: r.profile.reviewCount, ...(r.reviews?.highlights[0] ? { quote: r.reviews.highlights[0].text } : {}) } } : {}),
      ...(window && hours?.length ? { quiet: { hours, window } } : {}),
      neighbors: neighborsOnBilt(lead.venue.location, venues),
      ...(homes ? { homesNearby: homes } : {}),
      checks: r.checks ?? [],
      ...(r.finishedAt ? { gatheredAt: r.finishedAt } : {}),
      interested: s.leads[lead.venue.id]?.stage === 'interested',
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
  // Optional: where the rep is. Ignored unless it is a real point.
  const spotFrom = (b: any) => {
    const lat = b?.at?.lat, lng = b?.at?.lng;
    return typeof lat === 'number' && typeof lng === 'number' && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : undefined;
  };
  const venueId = (id: string) => {
    if (!/^[a-z0-9-]{1,80}$/.test(id)) throw new HttpError(400, 'BAD_VENUE', 'Not a venue id');
    return id;
  };

  route('GET', '/api/reps/claims', async () => ({ claims: claims.list() }));
  route('POST', '/api/reps/claims/:venueId', async ({ params, body }) => {
    const b = await body();
    return claims.claim(venueId(params.venueId), repFrom(b), spotFrom(b));
  });
  route('POST', '/api/reps/claims/:venueId/touch', async ({ params, body }) => {
    const b = await body();
    const c = claims.touch(venueId(params.venueId), repFrom(b).id, spotFrom(b));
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
      console.error(`${req.method} ${path} failed:`, (e as Error).message);
      return json(500, { error: { code: 'INTERNAL', message: 'Something went wrong on the server.' } });
    }
  };
}
