import assert from 'node:assert/strict';
import { test } from 'node:test';
import { quietWindow, reviewsFrom, systemsFrom } from './research.ts';

const day = (pcts: Record<number, number>) => ({ hours: Object.entries(pcts).map(([hour, pct]) => ({ hour: Number(hour), pct })) });

test('quietWindow finds the slowest 3-hour stretch, ignoring opening and closing hours', () => {
  const d = day({ 8: 5, 9: 60, 10: 80, 11: 90, 12: 100, 13: 70, 14: 30, 15: 20, 16: 25, 17: 60, 18: 85, 19: 50, 20: 10 });
  assert.deepEqual(quietWindow([d, d], 'Weekdays'), { days: 'Weekdays', startHour: 14, endHour: 17, averagePct: 25 });
});

test('quietWindow returns null without enough open hours', () => {
  assert.equal(quietWindow([day({ 12: 50, 13: 60 })], 'Weekends'), null);
  assert.equal(quietWindow([], 'Weekends'), null);
});

test('systemsFrom names the providers on the listing and the website, and says how Bilt relates to each', () => {
  const place = { actionLinks: [
    { kind: 'order' as const, label: 'Order online', url: 'https://www.google.com/searchviewer/42' },
    { kind: 'reserve' as const, label: 'resy.com', url: 'https://resy.com/cities/ny/venues/x' },
    { kind: 'reserve' as const, label: 'opentable.com', url: 'https://www.opentable.com/restaurant/profile/1' },
  ] };
  assert.deepEqual(
    systemsFrom(place, ['https://x.square.site/', undefined]).map((s) => [s.kind, s.provider, s.bilt ?? null, s.foundOn]),
    [['reserve', 'Resy', 'listed', 'Google listing'], ['reserve', 'OpenTable', 'partner', 'Google listing'], ['order', 'Square', null, 'website']],
  );
});

test('systemsFrom does not read a provider into a restaurant’s own domain', () => {
  assert.deepEqual(systemsFrom({ actionLinks: [] }, ['https://fourleafclover.com/', 'https://stockyardnyc.com/menu']), []);
});

test('reviewsFrom keeps every review with text, and cuts the quoted ones to a readable length', () => {
  const long = 'A very good bakery. '.repeat(40);
  const out = reviewsFrom([{ rating: 5, publishedAt: '2026-01-01', text: long }, { rating: 2, publishedAt: '2026-01-02', text: 'Cold coffee and a long wait at the counter this morning.' }, { rating: 4, publishedAt: '2026-01-03', text: '' }], { reviewTopics: [] } as never)!;
  assert.equal(out.sampled, 3);
  assert.equal(out.highlights[0].text.length, 238);
  assert.equal(out.complaints?.length, 1);
  assert.equal(out.all?.length, 2);
  assert.ok(out.all![0].text.length <= 600);
});
