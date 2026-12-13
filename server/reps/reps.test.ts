import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CALLS_PER_MINUTE, LiveBilt, RateLimited } from '../bilt/live.ts';
import { Claims, ClaimTaken, IDLE_MS, type ClaimEvent } from './claims.ts';

const ana = { id: 'r1', name: 'Ana' };
const ben = { id: 'r2', name: 'Ben' };

test('one rep per venue, and every change reaches subscribers', () => {
  let t = 0;
  const claims = new Claims(() => t);
  const seen: ClaimEvent['type'][] = [];
  claims.subscribe((e) => seen.push(e.type));
  claims.claim('v1', ana);
  assert.throws(() => claims.claim('v1', ben), ClaimTaken);
  assert.equal(claims.claim('v1', ana).rep.id, 'r1'); // re-claiming your own venue just touches it
  assert.equal(claims.release('v1', 'r2', 'ended'), false); // only the holder can release
  assert.equal(claims.release('v1', 'r1', 'ended'), true);
  claims.claim('v1', ben);
  assert.deepEqual(seen, ['claimed', 'touched', 'released', 'claimed']);
});

test('a claim lapses after 45 idle minutes, and touching it restarts the clock', () => {
  let t = 0;
  const claims = new Claims(() => t);
  claims.claim('v1', ana);
  t = IDLE_MS - 1000;
  claims.touch('v1', 'r1');
  t += IDLE_MS - 1000;
  assert.equal(claims.list().length, 1);
  t += 2000;
  assert.equal(claims.list().length, 0);
});

test('live calls are cached and held under 60 a minute', async () => {
  let t = 0;
  let calls = 0;
  const live = new LiveBilt({ callTool: async () => (calls++, { structuredContent: { data: { merchants: [] } } }) }, () => t);
  await live.partners('restaurants', 40.73, -73.98, 1);
  const again = await live.partners('restaurants', 40.73, -73.98, 1);
  assert.equal(calls, 1);
  assert.equal(again.cached, true);
  for (let i = 1; i < CALLS_PER_MINUTE; i++) await live.partners(`q${i}`, 40.73, -73.98, 1);
  await assert.rejects(live.partners('one too many', 40.73, -73.98, 1), RateLimited);
  t = 60_001;
  await live.partners('one too many', 40.73, -73.98, 1);
  assert.equal(calls, CALLS_PER_MINUTE + 1);
});

test('a claim keeps where the rep last was, for other reps\' maps', () => {
  const claims = new Claims(() => 0);
  assert.equal(claims.claim('v1', ana).at, undefined);
  claims.touch('v1', 'r1', { lat: 40.73, lng: -73.98 });
  assert.deepEqual(claims.list()[0].at, { lat: 40.73, lng: -73.98 });
  claims.touch('v1', 'r1');
  assert.deepEqual(claims.list()[0].at, { lat: 40.73, lng: -73.98 }); // a touch without a spot keeps the last one
});
