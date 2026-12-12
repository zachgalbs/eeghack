import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createApp } from './app.ts';
import { memoryStore } from '../store/store.ts';

const { venues } = JSON.parse(await readFile(resolve(import.meta.dirname, '../../data/venues.json'), 'utf8')) as { venues: Array<{ id: string; biltStatus: string }> };
const TARGET = venues.find((v) => v.biltStatus === 'not_on_bilt')!.id;
const PARTNER = venues.find((v) => v.biltStatus === 'earns_points')!.id;

const failResearch = { value: false };
const tick = () => new Promise((r) => setTimeout(r, 10));

function setup(checkoutEnabled = true) {
  const sessions = new Map<string, string>();
  const researchCalls: string[] = [];
  const app = createApp({
    store: memoryStore(),
    checkoutEnabled,
    biltLookup: async () => ({ found: false }),
    summarizer: async (context) => ({ headline: `Hello ${context.name}`, points: ['a', 'b', 'c'], model: 'test' }),
    researcher: async (target) => {
      researchCalls.push(target.placeId);
      if (failResearch.value) throw new Error('boom');
      return {
        profile: { rating: 4.1, reviewCount: 141, hours: [] },
        menu: { itemCount: 3, medianPriceCents: 1250, minPriceCents: 300, maxPriceCents: 2200, sections: [], sampleItems: [{ name: 'House plate', priceCents: 1600 }, { name: 'Cold drink', priceCents: 400 }, { name: 'Small bite', priceCents: 750 }], sourceUrl: 'https://example.test/menu' },
        sources: [{ label: 'test' }],
      };
    },
    checkoutClient: {
      createSession: async (input) => {
        const sessionId = `sess_${sessions.size + 1}`;
        sessions.set(sessionId, 'OPEN');
        return { sessionId, mode: 'hosted', status: 'OPEN', orderId: input.orderId, launchCode: 'lc_test' };
      },
      getSession: async (id) => ({ sessionId: id, mode: 'hosted', status: sessions.get(id)!, orderId: '' }),
      checkoutUrl: (s) => `https://checkout.test/${s.sessionId}#launchCode=${s.launchCode}`,
    },
  });
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await app(new Request(`http://test${path}`, { method, body: body ? JSON.stringify(body) : undefined }));
    return { status: res.status, body: (await res.json()) as any };
  };
  return { call, sessions, researchCalls };
}

test('discover lists venues by Bilt status and ranks only venues not on Bilt', async () => {
  const { call } = setup();
  const { status, body } = await call('GET', '/api/discover');
  assert.equal(status, 200);
  const byId = new Map(body.venues.map((v: any) => [v.id, v]));
  assert.equal(body.venues.length, venues.length);
  assert.ok(body.visitNext.length > 0);
  for (const item of body.visitNext) assert.equal((byId.get(item.venueId) as any).biltStatus, 'not_on_bilt');
  assert.deepEqual(body.visitNext.map((i: any) => i.rank), body.visitNext.map((_: any, i: number) => i + 1));
});

test('pitch report has neighbours on Bilt, sample-labelled sliders and the disclaimer', async () => {
  const { call } = setup();
  const { status, body } = await call('GET', `/api/venues/${TARGET}/pitch`);
  assert.equal(status, 200);
  assert.ok(body.neighborsOnBilt.length > 0);
  assert.ok(body.neighborsOnBilt.every((n: any) => n.biltStatus !== 'not_on_bilt'));
  assert.ok(body.estimate.inputs.every((i: any) => i.provenance === 'sample'));
  assert.equal(body.disclaimer, 'Prototype, not endorsed by Bilt.');
  assert.equal(body.pilotTerms.upfrontCostCents, 0);
});

test('sign-up -> order -> paid order lands on the ledger once and moves the pipeline', async () => {
  const { call, sessions } = setup();
  const pilot = (await call('POST', '/api/pilots', { venueId: TARGET, acceptedBy: { name: 'Sam', role: 'Owner' } })).body;
  assert.equal(pilot.status, 'active');
  // Signing up twice returns the same pilot.
  assert.equal((await call('POST', '/api/pilots', { venueId: TARGET, acceptedBy: { name: 'Sam' } })).body.id, pilot.id);

  const order = (await call('POST', '/api/orders', { venueId: TARGET, items: [{ sku: 'bec', title: 'Bacon, egg and cheese', quantity: 2, unitPriceCents: 850 }] })).body;
  assert.match(order.checkoutUrl, /#launchCode=/);
  assert.equal((await call('GET', `/api/orders/${order.orderId}`)).body.status, 'OPEN');
  assert.equal((await call('GET', `/api/pilots/${pilot.id}/ledger`)).body.totals.orders, 0);

  sessions.set(order.sessionId, 'COMPLETED');
  const paid = (await call('GET', `/api/orders/${order.orderId}`)).body;
  assert.equal(paid.status, 'COMPLETED');
  assert.ok(paid.ledgerEntryId);
  await call('GET', `/api/orders/${order.orderId}`); // a second read must not add a second fee

  const ledger = (await call('GET', `/api/pilots/${pilot.id}/ledger`)).body;
  assert.deepEqual(ledger.totals, { orders: 1, orderAmountCents: 1700, feeCents: 100 });
  assert.equal(ledger.entries[0].reference, order.sessionId);

  const pipeline = (await call('GET', '/api/pipeline')).body;
  assert.equal(pipeline.entries[0].venue.id, TARGET);
  assert.equal(pipeline.entries[0].stage, 'pilot');
  const discover = (await call('GET', '/api/discover')).body;
  assert.ok(!discover.visitNext.some((i: any) => i.venueId === TARGET));

  const handoff = (await call('POST', `/api/pilots/${pilot.id}/graduate`)).body;
  assert.equal(handoff.prefill.contactName, 'Sam');
  assert.equal((await call('GET', '/api/pipeline')).body.entries[0].stage, 'graduated');
});

test('rejects bad input', async () => {
  const { call } = setup();
  assert.equal((await call('GET', '/api/venues/nope/pitch')).status, 404);
  assert.equal((await call('POST', '/api/pilots', { venueId: TARGET })).status, 400);
  assert.equal((await call('POST', '/api/orders', { venueId: TARGET, items: [{ sku: 'a', title: 'A', quantity: 1, unitPriceCents: 100 }] })).status, 409);
  assert.equal((await call('POST', '/api/pilots', { venueId: PARTNER, acceptedBy: { name: 'A' } })).status, 409);
  assert.equal((await call('POST', `/api/venues/${TARGET}/stage`, { stage: 'won' })).status, 400);
});

test('research starts in the background, is reused once ready, and feeds the pitch', async () => {
  const { call, researchCalls } = setup();
  assert.equal((await call('GET', `/api/venues/${TARGET}/research`)).body.status, 'not_started');
  assert.equal((await call('GET', `/api/venues/${TARGET}/pitch`)).body.research, undefined);

  assert.equal((await call('POST', `/api/venues/${TARGET}/research`)).body.status, 'pending');
  await tick();
  const ready = (await call('GET', `/api/venues/${TARGET}/research`)).body;
  assert.equal(ready.status, 'ready');
  assert.equal(ready.menu.medianPriceCents, 1250);
  assert.match(ready.summary.headline, /^Hello /);

  // Selecting the venue again does not redo the work; an explicit refresh does.
  assert.equal((await call('POST', `/api/venues/${TARGET}/research`)).body.status, 'ready');
  assert.equal(researchCalls.length, 1);
  await call('POST', `/api/venues/${TARGET}/research`, { refresh: true });
  await tick();
  assert.equal(researchCalls.length, 2);

  const pitch = (await call('GET', `/api/venues/${TARGET}/pitch`)).body;
  assert.equal(pitch.research.status, 'ready');
  const spend = pitch.estimate.inputs.find((i: any) => i.key === 'averageSpendCents');
  assert.deepEqual([spend.default, spend.provenance], [1300, 'real']);
  assert.equal(pitch.venue.google, undefined);
});

test('failed research is reported and can be retried', async () => {
  const { call } = setup();
  failResearch.value = true;
  await call('POST', `/api/venues/${TARGET}/research`);
  await tick();
  assert.equal((await call('GET', `/api/venues/${TARGET}/research`)).body.status, 'failed');
  failResearch.value = false;
  assert.equal((await call('POST', `/api/venues/${TARGET}/research`)).body.status, 'pending');
  await tick();
  assert.equal((await call('GET', `/api/venues/${TARGET}/research`)).body.status, 'ready');
});

test('a sample order is labelled as sample on the ledger and in the handoff', async () => {
  const { call } = setup();
  const pilot = (await call('POST', '/api/pilots', { venueId: TARGET, acceptedBy: { name: 'Sam' } })).body;
  const entry = (await call('POST', `/api/pilots/${pilot.id}/sample-order`)).body;
  assert.equal(entry.provenance, 'sample');
  const ledger = (await call('GET', `/api/pilots/${pilot.id}/ledger`)).body;
  assert.deepEqual([ledger.totals.orders, ledger.totals.feeCents], [1, 100]);
  assert.equal((await call('GET', `/api/pilots/${pilot.id}/handoff`)).body.prefill.pilotSummary.provenance, 'sample');
});

test('doorstep pilot only moves forward, and an order is paid through Checkout with server-side prices', async () => {
  const { call, sessions } = setup();
  assert.deepEqual((await call('GET', `/api/doorstep/pilot/${TARGET}`)).body, { stage: 'pitched' });
  assert.equal((await call('POST', `/api/doorstep/pilot/${TARGET}`, { stage: 'nope' })).status, 400);
  assert.equal((await call('POST', `/api/doorstep/pilot/${TARGET}`, { stage: 'ordered' })).status, 400);
  assert.equal((await call('POST', `/api/doorstep/pilot/${TARGET}`, { stage: 'graduated' })).status, 409);
  assert.equal((await call('POST', '/api/doorstep/orders', { venueId: TARGET, items: [{ name: 'House plate', quantity: 1 }] })).status, 409);

  await call('POST', `/api/doorstep/pilot/${TARGET}`, { stage: 'accepted' });
  assert.equal((await call('POST', `/api/doorstep/pilot/${TARGET}`, { stage: 'opened' })).body.stage, 'accepted');
  assert.equal((await call('GET', '/api/pipeline')).body.entries[0].stage, 'pilot');

  // No research yet: there is no menu, and no stand-in for one.
  const none = (await call('GET', `/api/doorstep/menu/${TARGET}`)).body;
  assert.deepEqual(none.items, []);
  assert.match(none.problem, /not been researched/);
  assert.equal((await call('POST', '/api/doorstep/orders', { venueId: TARGET, items: [{ name: 'House plate', quantity: 1 }] })).body.error.code, 'NO_MENU');
  await call('POST', `/api/venues/${TARGET}/research`, {});
  await tick();
  const menu = (await call('GET', `/api/doorstep/menu/${TARGET}`)).body;
  assert.equal(menu.items.length, 3);
  assert.equal(menu.checkout, 'bilt_checkout_staging');
  assert.equal((await call('POST', '/api/doorstep/orders', { venueId: TARGET, items: [{ name: 'Not on the menu', quantity: 1 }] })).status, 400);
  const order = (await call('POST', '/api/doorstep/orders', { venueId: TARGET, items: [{ name: 'House plate', quantity: 2, price: 0.01 }, { name: 'Cold drink', quantity: 1 }] })).body;
  assert.equal(order.status, 'OPEN');
  assert.match(order.checkoutUrl, /^https:\/\/checkout\.test\//);
  assert.equal((await call('GET', `/api/doorstep/orders/${order.orderId}`)).body.pilot.stage, 'accepted');

  sessions.set([...sessions.keys()][0], 'COMPLETED');
  const paid = (await call('GET', `/api/doorstep/orders/${order.orderId}`)).body;
  assert.equal(paid.status, 'COMPLETED');
  assert.equal(paid.pilot.stage, 'ordered');
  assert.equal(paid.pilot.order.total, 36);
  assert.equal(paid.pilot.order.payment, 'bilt_checkout_staging');
  assert.equal(paid.pilot.order.reference, 'sess_1');

  assert.equal((await call('POST', `/api/doorstep/pilot/${TARGET}`, { stage: 'graduated' })).body.stage, 'graduated');
  assert.deepEqual((await call('DELETE', `/api/doorstep/pilot/${TARGET}`)).body, { stage: 'pitched' });
  assert.deepEqual((await call('GET', `/api/doorstep/pilot/${TARGET}`)).body, { stage: 'pitched' });
});

test('without Checkout configured an order is refused, never simulated', async () => {
  const { call } = setup(false);
  await call('POST', `/api/doorstep/pilot/${TARGET}`, { stage: 'accepted' });
  const res = await call('POST', '/api/doorstep/orders', { venueId: TARGET, items: [{ name: 'Small bite', quantity: 2 }] });
  assert.equal(res.status, 503);
  assert.equal(res.body.error.code, 'CHECKOUT_NOT_CONFIGURED');
  assert.equal((await call('GET', `/api/doorstep/pilot/${TARGET}`)).body.stage, 'accepted');
  assert.equal((await call('GET', `/api/doorstep/menu/${TARGET}`)).body.checkout, 'not_configured');
});

test('research records a check for every part, and status reports each service', async () => {
  const { call } = setup();
  assert.equal((await call('GET', '/api/status')).body.services.string.lastCall, null);
  await call('POST', `/api/venues/${TARGET}/research`, {});
  await tick();
  const research = (await call('GET', `/api/venues/${TARGET}/research`)).body;
  assert.deepEqual(research.checks.at(-1), { part: 'summary', source: 'Claude (Anthropic API)', ok: true, detail: 'Written from the facts above' });
  const status = (await call('GET', '/api/status')).body;
  assert.equal(status.services.string.lastCall.ok, true);
  assert.equal(status.services.claude.lastCall.ok, true);
  assert.equal(status.services.biltCheckout.lastCall, null);
});

test('a failed live Bilt check is an error, not a quiet "unknown"', async () => {
  const app = (await import('./app.ts')).createApp({ store: memoryStore(), biltLookup: async () => Promise.reject(new Error('token expired')) });
  const res = await app(new Request(`http://test/api/venues/${TARGET}/bilt-check`));
  assert.equal(res.status, 502);
  assert.match((await res.json()).error.message, /token expired/);
});

test('live Bilt check reports what the lookup found', async () => {
  const { call } = setup();
  const res = (await call('GET', `/api/venues/${TARGET}/bilt-check`)).body;
  assert.match(res.source, /Bilt Member MCP/);
  assert.equal(res.found, false);
  assert.equal((await call('GET', '/api/venues/nope/bilt-check')).status, 404);
});

test('visits are logged, validated and summed in the overview', async () => {
  const { call } = setup();
  assert.equal((await call('POST', `/api/doorstep/visits/${TARGET}`, { outcome: 'maybe' })).status, 400);
  assert.equal((await call('POST', `/api/doorstep/visits/${TARGET}`, { outcome: 'pitched', objections: ['vibes'] })).status, 400);
  assert.equal((await call('POST', '/api/doorstep/visits/no-such-venue', { outcome: 'pitched' })).status, 404);

  const first = (await call('POST', `/api/doorstep/visits/${TARGET}`, { outcome: 'not_in' })).body;
  assert.equal(first.outcome, 'not_in');
  await call('POST', `/api/doorstep/visits/${TARGET}`, { outcome: 'follow_up', objections: ['cost', 'cost', 'timing'], note: '  Owner back Tuesday  ' });

  const { visits } = (await call('GET', `/api/doorstep/visits/${TARGET}`)).body;
  assert.equal(visits.length, 2);
  assert.equal(visits[0].outcome, 'follow_up'); // newest first
  assert.deepEqual(visits[0].objections, ['cost', 'timing']);
  assert.equal(visits[0].note, 'Owner back Tuesday');

  const o = (await call('GET', '/api/doorstep/overview')).body;
  assert.equal(o.totals.visits, 2);
  assert.equal(o.totals.venuesVisited, 1);
  assert.equal(o.totals.outcomes.not_in, 1);
  assert.equal(o.totals.objections.cost, 1);
  assert.equal(o.venues[TARGET].visits, 2);
  assert.equal(o.venues[TARGET].lastVisit.outcome, 'follow_up');
  assert.equal(o.venues[TARGET].started, false);
  assert.equal((await call('GET', '/api/pipeline')).body.entries.find((e: any) => e.venueId === TARGET).stage, 'pitched');
});

test('overview shows the funnel, stage times and account health of an accepted pilot', async () => {
  const { call } = setup();
  await call('POST', `/api/doorstep/pilot/${TARGET}`, { stage: 'opened' });
  await call('POST', `/api/doorstep/pilot/${TARGET}`, { stage: 'accepted' });
  const o = (await call('GET', '/api/doorstep/overview')).body;
  assert.deepEqual(o.totals.funnel, { pitched: 1, opened: 1, accepted: 1, ordered: 0, graduated: 0 });
  const v = o.venues[TARGET];
  assert.ok(v.reachedAt.pitched && v.reachedAt.opened && v.reachedAt.accepted);
  assert.equal(v.reachedAt.ordered, undefined);
  assert.deepEqual(v.health, { state: 'no_orders', days: 0 });
  assert.equal(v.orders.count, 0);
});
