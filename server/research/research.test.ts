import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coreName, hrefsIn, instagramHandle, momentumFrom, nicheFrom, pressFrom, rivalsFrom, quietWindow, reviewsFrom, systemsFrom, yelpMatch } from './research.ts';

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

test('systemsFrom adds the systems the restaurant’s own pages link to, but not a Yelp profile', () => {
  const links = ['https://resy.com/cities/new-york-ny/venues/coletta/?utm_source=x', 'https://colettanyc.square.site/', 'https://www.yelp.com/biz/coletta-new-york-4', 'https://www.instagram.com/coletta'];
  assert.deepEqual(systemsFrom({ actionLinks: [] }, ['https://www.colettanyc.com/'], links).map((s) => [s.kind, s.provider, s.foundOn]), [['reserve', 'Resy', 'website'], ['order', 'Square', 'website']]);
});

test('nicheFrom reads niches from the listing’s categories only', () => {
  assert.deepEqual(nicheFrom(['Vegan restaurant', 'Italian restaurant', 'Kosher restaurant', 'Vegetarian restaurant']), ['Kosher', 'Vegan']);
  assert.deepEqual(nicheFrom(['Halal restaurant']), ['Halal']);
  assert.deepEqual(nicheFrom(['Vegetarian restaurant', 'Gluten-free restaurant']), ['Vegetarian', 'Gluten-free']);
  assert.deepEqual(nicheFrom(['Pizza restaurant', 'Bar']), []);
  assert.deepEqual(nicheFrom(undefined), []);
});

test('yelpMatch takes only a result at the same spot with the same name', () => {
  const place = { name: 'Coletta Italian Vegan Restaurant', latitude: 40.7408562, longitude: -73.9811951 };
  const rows = [
    { alias: 'le-basque-new-york-3', name: 'Le Basque', latitude: 40.7408, longitude: -73.9812 },
    { alias: 'coletta-brooklyn', name: 'Coletta', latitude: 40.69, longitude: -73.99 },
    { alias: 'coletta-new-york-4', name: 'Coletta', latitude: 40.7408771, longitude: -73.9811586 },
  ];
  assert.equal(yelpMatch(rows, place)?.alias, 'coletta-new-york-4');
  assert.equal(yelpMatch(rows.slice(0, 2), place), undefined);
  assert.equal(yelpMatch([{ alias: 'x', name: 'Coletta', latitude: null, longitude: null }], place), undefined);
});

test('nicheNearby counts the restaurants on Bilt within a ten-minute walk, and those sharing the niche', async () => {
  const { nicheNearby } = await import('../data/venues.ts');
  const at = { lat: 40.73, lng: -73.98 };
  const v = (name: string, category: string, biltStatus: string, dLat = 0) => ({ id: name, name, address: '', category, biltStatus, source: 't', location: { lat: at.lat + dLat, lng: at.lng } }) as never;
  const venues = [v('a', 'Vegan restaurant', 'earns_points', 0.001), v('b', 'Italian restaurant', 'bookable_only', 0.002), v('c', 'Halal restaurant', 'not_on_bilt', 0.001), v('d', 'Halal restaurant', 'earns_points', 0.02)];
  assert.deepEqual(nicheNearby(at, venues, ['Halal', 'Vegan']), { biltWithinTenMin: 2, tags: [{ tag: 'Halal', onBilt: 0 }, { tag: 'Vegan', onBilt: 1 }] });
  assert.equal(nicheNearby(at, venues, []), undefined);
});

test('momentumFrom counts and averages the last 90 days, or the span read when all of it is recent', () => {
  const now = Date.parse('2026-12-13T00:00:00Z');
  const ago = (days: number, rating: number) => ({ rating, publishedAt: new Date(now - days * 86_400_000).toISOString() });
  assert.deepEqual(momentumFrom([ago(1, 5), ago(30, 4), ago(80, 3), ago(200, 1)], now), { reviews: 3, days: 90, rating: 4 });
  assert.deepEqual(momentumFrom([ago(1, 5), ago(5, 5), ago(12, 4)], now), { reviews: 3, days: 12, rating: 4.7 });
  assert.equal(momentumFrom([ago(1, 5), ago(200, 4)], now), undefined);
});

test('rivalsFrom keeps the same category within a five-minute walk, ranks by reviews and marks those on Bilt', () => {
  const at = (name: string, category: string, reviewCount: number, dLat = 0) => ({ placeId: name, dataId: '', name, address: '', category, latitude: 40.73 + dLat, longitude: -73.98, rating: 4.5, reviewCount });
  const me = at('Me', 'Bar', 500);
  const rows = [me, at('Big Bar', 'Bar', 900, 0.001), at('Small Bar', 'Bar', 100, 0.002), at('Far Bar', 'Bar', 2000, 0.01), at('Cafe', 'Cafe', 3000, 0.001)];
  const out = rivalsFrom(rows, me, [{ name: 'Small Bar NYC', location: { lat: 40.732, lng: -73.98 } }]);
  assert.equal(out?.count, 2);
  assert.equal(out?.rank, 2);
  assert.deepEqual(out?.places.map((p) => [p.name, p.onBilt ?? false]), [['Big Bar', false], ['Small Bar', true]]);
  assert.equal(rivalsFrom([me, at('Cafe', 'Cafe', 10, 0.001)], me), undefined);
});

test('instagramHandle takes a profile link, never a post or a hashtag', () => {
  assert.equal(instagramHandle(['https://x.com/a', 'https://www.instagram.com/p/Abc123/', 'https://www.instagram.com/MaltAndMold/?hl=en']), 'maltandmold');
  assert.equal(instagramHandle(['https://www.instagram.com/explore/tags/beer/']), undefined);
  assert.equal(instagramHandle(hrefsIn('<a href="https://www.instagram.com/maltandmold/" class="icon"><svg/></a>')), 'maltandmold');
});

test('pressFrom keeps only articles that name the restaurant, newest first', () => {
  const a = (title: string, url: string, publishedAt: string) => ({ title, url, source: 'Paper', publishedAt });
  const out = pressFrom([
    a('Brews and Bites Off the Usual Track (Published 2012)', 'https://nyt.com/2012/dining/malt-mold-to-offer-craft-beers.html', '2012-05-29T07:00:00Z'),
    a('NYC Isolated by Snowstorm', 'https://bloomberg.com/snow', '2026-02-23T00:00:00Z'),
    a('Malt & Mold opens a second bar', 'https://eater.com/x', '2020-01-01T00:00:00Z'),
  ], 'Malt & Mold-Gramercy');
  assert.deepEqual(out.map((x) => x.title), ['Malt & Mold opens a second bar', 'Brews and Bites Off the Usual Track']);
  assert.equal(coreName('Kyuramen - Union Square'), 'Kyuramen');
  assert.deepEqual(pressFrom([a('Loaded with snow', 'https://x.com/loaded', '2026-01-01T00:00:00Z')], 'Loaded'), []);
});
