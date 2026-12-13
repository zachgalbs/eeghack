import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp, type AppOptions } from './app.ts';
import { loadCity } from '../data/city.ts';
import { loadVenues, rankLeads } from '../data/venues.ts';
import { memoryStore } from '../store/store.ts';
import type { ResearchResult } from '../research/research.ts';

const { venues } = await loadVenues();
const TARGET = rankLeads(venues, (await loadCity())?.byVenue ?? {})[0].venue.id;
const PARTNER = venues.find((v) => v.biltStatus === 'earns_points')!.id;
const tick = () => new Promise((r) => setTimeout(r, 10));

const FOUND: ResearchResult = {
  profile: { rating: 4.1, reviewCount: 141, hours: [], niche: ['Vegan'] },
  reviews: { sampled: 2, positiveShare: 0.5, highlights: [{ text: 'Great heroes.', rating: 5, publishedAt: '2026-01-01' }], complaints: [{ text: 'Slow at lunch.', rating: 2, publishedAt: '2026-01-02' }], topics: [] },
  busyness: {
    byDay: ['Monday', 'Saturday'].map((day) => ({ day, hours: [{ hour: 12, pct: 100 }, { hour: 15, pct: 20 }] })),
    peak: { day: 'Monday', hour: 12 },
    quietWindows: [{ days: 'Weekdays', startHour: 14, endHour: 17, averagePct: 20 }],
  },
  sources: [],
  checks: [
    { part: 'listing', source: 'test', ok: true, detail: '4.1 stars' },
    { part: 'busy_hours', source: 'test', ok: true, detail: '2 days' },
    { part: 'reviews', source: 'test', ok: true, detail: '2 reviews' },
    { part: 'momentum', source: 'test', ok: false, detail: 'String request failed' },
    { part: 'rivals', source: 'test', ok: true, detail: '3 others' },
    { part: 'site', source: 'test', ok: true, detail: '1 page read' },
    { part: 'yelp', source: 'test', ok: true, detail: 'Oldest Yelp review is from 2020-01-01' },
  ],
};

/** What the owner sends from the pitch page. The restaurant's details are filled in per test from the pitch. */
const DETAILS = { name: 'Ana', role: 'Owner', phone: '(212) 555-0100', email: 'ana@example.com', cardSystem: 'Not sure', locations: 1, consent: true, restaurant: { name: 'Ana’s' } };

function setup(over: Partial<AppOptions> = {}) {
  const app = createApp({
    store: memoryStore(),
    biltLookup: async () => ({ found: false }),
    summarizer: async (context) => ({ headline: `Hello ${context.name}`, points: ['a', 'b', 'c'], caution: 'Slow at lunch.', model: 'test' }),
    researcher: async () => FOUND,
    ...over,
  });
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await app(new Request(`http://test${path}`, { method, body: body ? JSON.stringify(body) : undefined }));
    return { status: res.status, body: (await res.json()) as any };
  };
  const research = async () => {
    await call('POST', `/api/leads/${TARGET}/research`, {});
    await tick();
  };
  return { call, research };
}

test('leads are independent restaurants not on Bilt, best first, each with a reason', async () => {
  const { call } = setup();
  const { leads } = (await call('GET', '/api/leads')).body;
  const byId = new Map(venues.map((v) => [v.id, v]));
  assert.ok(leads.length > 5);
  assert.deepEqual(leads.map((l: any) => l.score), leads.map((l: any) => l.score).sort((a: number, b: number) => b - a));
  for (const l of leads) assert.equal(l.rank, undefined);
  for (const l of leads) {
    assert.equal(byId.get(l.id)!.biltStatus, 'not_on_bilt');
    assert.ok(l.reason.length > 0);
    assert.equal(l.status, 'new');
  }
  assert.equal((await call('GET', `/api/leads/${PARTNER}`)).status, 404);
});

test('each lead carries its location and the five signals that add up to its score', async () => {
  const { call } = setup();
  const body = (await call('GET', '/api/leads')).body;
  for (const l of body.leads) {
    assert.ok(l.location.lat && l.location.lng);
    assert.deepEqual(l.signals.map((x: any) => x.key), ['homes', 'reviews', 'liquor', 'sitDown', 'reachable']);
    assert.equal(l.priority, l.score >= 85 ? 'high' : l.score >= 65 ? 'medium' : 'low');
    assert.equal(l.signals.reduce((n: number, x: any) => n + x.points, 0), l.score);
    for (const x of l.signals) assert.ok(x.points <= x.max && x.fact.length > 0);
  }
  assert.ok(body.onBilt.length > 0);
  assert.equal(body.area.name, 'Stuyvesant Town');
});

test('a lead that the live lookup finds on Bilt is dropped and shown as on Bilt instead', async () => {
  const name = venues.find((v) => v.id === TARGET)!.name;
  const { call } = setup({ biltLookup: async (n) => (n === name ? { found: true, name, earnsPoints: true } : { found: false }) });
  assert.equal((await call('GET', '/api/leads')).body.leads[0].id, TARGET); // shown until the lookup says otherwise
  for (let i = 0; i < 20; i++) await tick();
  const body = (await call('GET', '/api/leads')).body;
  assert.equal(body.leads.some((l: any) => l.id === TARGET), false);
  assert.deepEqual(body.liveCheck.removed, [name]);
  assert.equal(body.liveCheck.checked, body.liveCheck.total);
  assert.ok(body.onBilt.some((v: any) => v.name === name && v.earnsPoints));
  assert.equal((await call('GET', `/api/leads/${TARGET}`)).status, 404);
});

test('a failing live lookup is reported, and the leads stay', async () => {
  const { call } = setup({ biltLookup: async () => Promise.reject(new Error('token expired')) });
  await call('GET', '/api/leads');
  for (let i = 0; i < 5; i++) await tick();
  const body = (await call('GET', '/api/leads')).body;
  assert.match(body.liveCheck.error, /token expired/);
  assert.equal(body.liveCheck.checked, 0);
  assert.equal(body.leads[0].id, TARGET);
});

test('research makes a lead ready, with a check for every part and a rep-only caution', async () => {
  const { call, research } = setup();
  assert.equal((await call('POST', `/api/leads/${TARGET}/research`, {})).body.status, 'researching');
  await tick();
  const lead = (await call('GET', `/api/leads/${TARGET}`)).body;
  assert.equal(lead.status, 'ready');
  assert.deepEqual(lead.missing, []);
  assert.deepEqual(lead.research.checks.map((c: any) => c.part), ['listing', 'busy_hours', 'reviews', 'momentum', 'rivals', 'site', 'yelp', 'bilt', 'summary']);
  assert.equal(lead.research.summary.caution, 'Slow at lunch.');
  // Every call is recorded as a step with its outcome; a call that failed is not passed off as done, and one that never reported is marked as not run.
  assert.deepEqual(lead.research.steps.map((st: any) => [st.key, st.state]), [['listing', 'done'], ['bilt', 'done'], ['reviews', 'done'], ['momentum', 'failed'], ['rivals', 'done'], ['site', 'done'], ['social', 'skipped'], ['press', 'skipped'], ['yelp', 'done'], ['summary', 'done']]);
  assert.ok(lead.research.steps.every((st: any) => st.detail && st.finishedAt));
  assert.ok(lead.neighbors.length > 0);
  // The niche from the listing is set against the restaurants on Bilt within a ten-minute walk; the owner is told only of a niche none of them has.
  assert.equal(lead.niche.tags[0].tag, 'Vegan');
  assert.ok(Number.isInteger(lead.niche.biltWithinTenMin) && Number.isInteger(lead.niche.tags[0].onBilt));
  const pitch = (await call('GET', `/api/pitch/${TARGET}`)).body;
  assert.deepEqual(pitch.onlyNearby, lead.niche.biltWithinTenMin > 0 && lead.niche.tags[0].onBilt === 0 ? { tags: ['Vegan'], biltWithinTenMin: lead.niche.biltWithinTenMin } : undefined);
  await research(); // already ready: not run again
  assert.equal((await call('GET', '/api/status')).body.services.claude.lastCall.ok, true);
});

test('research that fails says why, and nothing is shown in its place', async () => {
  const { call, research } = setup({ researcher: async () => Promise.reject(new Error('String 503: down')) });
  await research();
  const lead = (await call('GET', `/api/leads/${TARGET}`)).body;
  assert.equal(lead.status, 'failed');
  assert.match(lead.research.error, /String 503: down/);
  assert.deepEqual(lead.research.steps.map((st: any) => [st.key, st.state]), [['listing', 'failed'], ['bilt', 'done'], ['reviews', 'skipped'], ['momentum', 'skipped'], ['rivals', 'skipped'], ['site', 'skipped'], ['social', 'skipped'], ['press', 'skipped'], ['yelp', 'skipped'], ['summary', 'skipped']]);
  assert.equal((await call('GET', `/api/pitch/${TARGET}`)).status, 409);
  assert.equal((await call('POST', `/api/leads/${TARGET}/stage`, { stage: 'shown' })).body.error.code, 'NOT_READY');
});

test('research without a summary is too thin to pitch, and names what is missing', async () => {
  const { call, research } = setup({ summarizer: async () => Promise.reject(new Error('ANTHROPIC_API_KEY is not set')), biltLookup: async () => Promise.reject(new Error('token expired')) });
  await research();
  const lead = (await call('GET', `/api/leads/${TARGET}`)).body;
  assert.equal(lead.status, 'thin');
  assert.match(lead.missing[0], /Summary: Claude request failed: ANTHROPIC_API_KEY is not set/);
  // A failed Bilt lookup is recorded, but does not block the pitch on its own.
  assert.match(lead.research.checks.find((c: any) => c.part === 'bilt').detail, /token expired/);
  assert.equal(lead.missing.length, 1);
});

test('the pitch moves forward only: shown, opened, interested', async () => {
  const { call, research } = setup();
  await research();
  const stage = async (s: string) => (await call('POST', `/api/leads/${TARGET}/stage`, { stage: s })).body.status;
  assert.equal(await stage('shown'), 'shown');
  assert.equal(await stage('opened'), 'opened');
  assert.equal(await stage('shown'), 'opened');
  assert.equal((await call('POST', `/api/leads/${TARGET}/stage`, { stage: 'interested' })).status, 400);

  assert.equal((await call('POST', `/api/leads/${TARGET}/interest`, { ...DETAILS, phone: '12' })).body.error.code, 'BAD_PHONE');
  assert.equal((await call('POST', `/api/leads/${TARGET}/interest`, { ...DETAILS, name: ' Ana ' })).body.status, 'interested');
  const lead = (await call('GET', `/api/leads/${TARGET}`)).body;
  assert.equal(lead.contact.name, 'Ana');
  assert.equal(lead.contact.phone, '(212) 555-0100');
  assert.equal((await call('GET', '/api/leads')).body.leads[0].status, 'interested');

  assert.equal((await call('DELETE', `/api/leads/${TARGET}`)).body.status, 'ready');
});

test('the owner page gets the headline, reputation, quiet hours and neighbours, and nothing for the rep only', async () => {
  const { call, research } = setup();
  await research();
  const pitch = (await call('GET', `/api/pitch/${TARGET}`)).body;
  assert.equal(pitch.headline.startsWith('Hello '), true);
  assert.deepEqual(pitch.reputation, { rating: 4.1, reviewCount: 141, quote: 'Great heroes.' });
  assert.deepEqual(pitch.quiet.hours, [{ hour: 12, pct: 100 }, { hour: 15, pct: 20 }]);
  assert.equal(pitch.quiet.window.startHour, 14);
  assert.equal(pitch.interested, false);
  assert.doesNotMatch(JSON.stringify(pitch), /Slow at lunch/);
});

test('the owner page is pre-filled from the research, and says which of its systems Bilt names', async () => {
  const systems = [
    { kind: 'reserve' as const, provider: 'Resy', url: 'https://resy.com/x', foundOn: 'Google listing' as const },
    { kind: 'order' as const, provider: 'Grubhub', url: 'https://grubhub.com/x', foundOn: 'Google listing' as const },
    { kind: 'order' as const, provider: 'Square', url: 'https://x.square.site/', foundOn: 'website' as const },
  ];
  const { call, research } = setup({ researcher: async () => ({ ...FOUND, profile: { ...FOUND.profile!, phone: '(212) 555-0199', hours: [{ day: 'Monday', ranges: ['6 AM–10 PM'] }, { day: 'Tuesday', ranges: [] }] }, systems }) });
  await research();
  const [{ body: pitch }, { body: lead }] = await Promise.all([call('GET', `/api/pitch/${TARGET}`), call('GET', `/api/leads/${TARGET}`)]);
  assert.equal(pitch.listing.name, lead.name);
  assert.equal(pitch.listing.phone, '(212) 555-0199');
  assert.equal(pitch.listing.hours, 'Monday: 6 AM–10 PM');
  assert.equal(pitch.listing.booking, 'Resy');
  assert.equal(pitch.listing.ordering, 'Grubhub, Square');
  assert.deepEqual(pitch.biltSystems, [{ provider: 'Resy', bilt: 'listed' }, { provider: 'Grubhub', bilt: 'partner' }]);
  assert.match(pitch.portalUrl, /^https:\/\/portal\.neighborhood\.biltrewards\.com\//);
  assert.equal(pitch.portalOpened, false);
});

test('how Bilt relates to a system is worked out when research is read, not kept from when it ran', async () => {
  const stale = [{ kind: 'reserve' as const, provider: 'Resy', url: 'https://resy.com/x', biltPartner: false }, { kind: 'order' as const, provider: 'Square', url: 'https://x.square.site/', bilt: 'partner' as const }];
  const { call, research } = setup({ researcher: async () => ({ ...FOUND, systems: stale }) });
  await research();
  const { systems } = (await call('GET', `/api/leads/${TARGET}`)).body.research;
  assert.deepEqual(systems.map((x: any) => [x.provider, x.bilt ?? null, 'biltPartner' in x]), [['Resy', 'listed', false], ['Square', null, false]]);
});

test('the owner’s details are saved for the rep with their consent and what they corrected', async () => {
  const { call, research } = setup();
  await research();
  const { listing, consentText } = (await call('GET', `/api/pitch/${TARGET}`)).body;
  const send = (over: object) => call('POST', `/api/leads/${TARGET}/interest`, { ...DETAILS, restaurant: listing, ...over });
  for (const [over, code] of [[{ role: '' }, 'BAD_ROLE'], [{ email: 'ana' }, 'BAD_EMAIL'], [{ cardSystem: ' ' }, 'BAD_CARD_SYSTEM'], [{ locations: 0 }, 'BAD_LOCATIONS'], [{ consent: 'yes' }, 'NO_CONSENT'], [{ restaurant: { ...listing, name: '' } }, 'BAD_RESTAURANT']] as const) {
    const res = await send(over);
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, code);
  }
  assert.equal((await call('GET', `/api/leads/${TARGET}`)).body.contact, undefined, 'nothing is saved without consent');

  assert.equal((await send({ restaurant: { ...listing, phone: '(212) 555-0142', address: `  ${listing.address.toUpperCase()} ` } })).body.status, 'interested');
  const { contact } = (await call('GET', `/api/leads/${TARGET}`)).body;
  assert.deepEqual([contact.role, contact.email, contact.cardSystem, contact.locations], ['Owner', 'ana@example.com', 'Not sure', 1]);
  assert.equal(contact.consent.text, consentText);
  assert.ok(Date.parse(contact.consent.at));
  assert.deepEqual(contact.corrections, [{ field: 'phone', ours: listing.phone, theirs: '(212) 555-0142' }], 'a change of case or spacing is not a correction');
});

test('opening Bilt’s portal is recorded once, and only after the details are in', async () => {
  const { call, research } = setup();
  await research();
  assert.equal((await call('POST', `/api/leads/${TARGET}/portal`)).body.error.code, 'NO_DETAILS');
  const { listing } = (await call('GET', `/api/pitch/${TARGET}`)).body;
  await call('POST', `/api/leads/${TARGET}/interest`, { ...DETAILS, restaurant: listing });
  assert.equal((await call('GET', `/api/leads/${TARGET}`)).body.contact.portalOpenedAt, undefined);

  assert.equal((await call('POST', `/api/leads/${TARGET}/portal`)).body.status, 'interested');
  const first = (await call('GET', `/api/leads/${TARGET}`)).body.contact.portalOpenedAt;
  assert.ok(Date.parse(first));
  await call('POST', `/api/leads/${TARGET}/portal`);
  await call('POST', `/api/leads/${TARGET}/interest`, { ...DETAILS, restaurant: listing });
  assert.equal((await call('GET', `/api/leads/${TARGET}`)).body.contact.portalOpenedAt, first, 'sending the details again keeps it');
  assert.equal((await call('GET', `/api/pitch/${TARGET}`)).body.portalOpened, true);
});

test('the owner page leaves out parts with no data', async () => {
  const { busyness: _busyness, ...rest } = FOUND;
  const { call, research } = setup({ researcher: async () => ({ ...rest, reviews: { ...rest.reviews!, highlights: [] } }) });
  await research();
  const pitch = (await call('GET', `/api/pitch/${TARGET}`)).body;
  assert.equal('quiet' in pitch, false);
  assert.equal('quote' in pitch.reputation, false);
});

test('each lead carries its public records, and each restaurant on Bilt its offers', async () => {
  const { call } = setup();
  const { body } = await call('GET', '/api/leads');
  for (const lead of body.leads) {
    assert.ok(lead.city.homes.units > 0, `${lead.name} has homes nearby`);
    assert.ok(lead.city.homes.largest.length > 0);
  }
  assert.ok(body.leads.some((l: any) => l.city.health?.lastInspectedOn), 'some leads have a health inspection on record');
  assert.ok(body.onBilt.every((v: any) => Array.isArray(v.offers)));
  assert.ok(body.onBilt.some((v: any) => v.offers.length > 0 && v.biltUrl), 'some restaurants on Bilt show their offer');
});

test('the owner page says how many homes are nearby, from city records', async () => {
  const { call, research } = setup();
  await research();
  const [lead, pitch] = await Promise.all([call('GET', `/api/leads/${TARGET}`), call('GET', `/api/pitch/${TARGET}`)]);
  assert.equal(pitch.body.homesNearby, lead.body.city.homes.units);
});

test('the status says how much of each kind of data has been gathered', async () => {
  const { call, research } = setup();
  await research();
  const { body } = await call('GET', '/api/status');
  assert.equal(body.city.matched.homes, body.city.venues);
  assert.deepEqual([body.coverage.researched, body.coverage.reviews], [1, 1]);
});
