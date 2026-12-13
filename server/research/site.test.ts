import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aboutLink, linksIn, programmesFrom, quotedIn, roleMentions } from './site.ts';
import { verifiedPerson, withinLastYear } from './summary.ts';

// Cut from a real page as String returned it (colettanyc.com, 2026-12-13).
const PAGE = `# Coletta | Vegan Restaurant NYC

[![Coletta Italian Vegan Restaurant](https://www.colettanyc.com/logo.png "logo")](https://www.colettanyc.com/)

-   [
    Menu
    ](https://www.colettanyc.com/menu/)
-   [
    About
    ](https://www.colettanyc.com/about/)
    -   [
        Our Team
        ](https://cityrootsnyc.com/our-team/)

Coletta brings the comfort and generosity of Italian cooking to an entirely plant-based menu. Part of Chef Guy Vaknin’s City Roots Hospitality, the restaurant offers a welcoming setting.

**Founders All Day IPA 10**
**Chef's Tasting 95**

[Reservations](https://resy.com/cities/new-york-ny/venues/coletta/?utm_source=colettanyc.com)[Order Online](https://colettanyc.square.site/)[Gift Cards](https://app.squareup.com/gift/8CP98PEWRCPJ2/order)

[Shop gift cards ↗](https://app.squareup.com/gift/8CP98PEWRCPJ2/order)
[Join the Team](https://cityrootsnyc.com/careers/)

      "founder": { "@type": "Person", "name": "Guy Vaknin" },
`;

test('linksIn reads text links with their labels on one line, and skips images', () => {
  const links = linksIn(PAGE);
  assert.deepEqual(links.slice(0, 3), [
    { label: 'Menu', url: 'https://www.colettanyc.com/menu/' },
    { label: 'About', url: 'https://www.colettanyc.com/about/' },
    { label: 'Our Team', url: 'https://cityrootsnyc.com/our-team/' },
  ]);
  assert.ok(links.some((l) => l.label === 'Shop gift cards'));
  assert.ok(!links.some((l) => l.url.endsWith('logo.png')));
});

test('programmesFrom finds gift-card and loyalty links by their own words, once per site', () => {
  const provider = (url: string) => (url.includes('squareup.') ? 'Square' : undefined);
  assert.deepEqual(programmesFrom(linksIn(PAGE), provider), [{ kind: 'gift_card', label: 'Gift Cards', url: 'https://app.squareup.com/gift/8CP98PEWRCPJ2/order', provider: 'Square' }]);
  assert.deepEqual(
    programmesFrom([{ label: 'Join our Rewards', url: 'https://x.com/join' }, { label: 'Sign up', url: 'https://www.toasttab.com/place/rewardsSignup' }, { label: 'Earn', url: 'https://place.com/loyalty' }, { label: 'Awards', url: 'https://place.com/press' }]).map((p) => [p.kind, p.label]),
    [['loyalty', 'Join our Rewards'], ['loyalty', 'Earn']],
  );
  assert.deepEqual(programmesFrom([{ label: 'Menu', url: 'https://place.com/menu' }]), []);
});

test('aboutLink takes the site’s own About page, not another site’s', () => {
  assert.equal(aboutLink(linksIn(PAGE), 'https://www.colettanyc.com/'), 'https://www.colettanyc.com/about/');
  assert.equal(aboutLink([{ label: 'Our Team', url: 'https://cityrootsnyc.com/our-team/' }], 'https://www.colettanyc.com/'), undefined);
  assert.equal(aboutLink([{ label: 'About', url: 'https://place.com/' }], 'https://place.com'), undefined);
});

test('roleMentions keeps the lines that name an owner or chef, and drops priced menu lines', () => {
  const lines = roleMentions(PAGE);
  assert.ok(lines.some((l) => l.includes('Part of Chef Guy Vaknin’s City Roots Hospitality')));
  assert.ok(lines.some((l) => l.includes('"founder"') && l.includes('Guy Vaknin')));
  assert.ok(!lines.some((l) => l.includes('IPA') || l.includes('Tasting')));
});

test('quotedIn accepts a person only when the quote is in a fetched text and holds the name', () => {
  const texts = roleMentions(PAGE).map((text) => ({ text }));
  assert.ok(quotedIn({ name: 'Guy Vaknin', quote: "Part of Chef Guy Vaknin's City Roots Hospitality" }, texts));
  assert.equal(quotedIn({ name: 'Guy Vaknin', quote: 'Owned by Guy Vaknin since 2022' }, texts), undefined);
  assert.equal(quotedIn({ name: 'Maria Rossi', quote: "Part of Chef Guy Vaknin's City Roots Hospitality" }, texts), undefined);
});

test('verifiedPerson says where the person was named, and drops one that was not', () => {
  const research = {
    site: { pages: ['https://x.com/about'], programmes: [], mentions: [{ text: 'Founded by owner Maria Rossi in 2019.', url: 'https://x.com/about' }] },
    reviews: { sampled: 1, positiveShare: 1, highlights: [], topics: [], all: [{ text: 'The owner, Sal, came over to our table and could not have been kinder.', rating: 5, publishedAt: '2026-01-01' }] },
  };
  assert.deepEqual(verifiedPerson({ name: 'Maria Rossi', role: 'Owner', quote: 'Founded by owner Maria Rossi' }, research), { name: 'Maria Rossi', role: 'Owner', quote: 'Founded by owner Maria Rossi', source: 'website', url: 'https://x.com/about' });
  assert.deepEqual(verifiedPerson({ name: 'Sal', role: 'Owner', quote: 'The owner, Sal, came over to our table' }, research), { name: 'Sal', role: 'Owner', quote: 'The owner, Sal, came over to our table', source: 'review' });
  assert.equal(verifiedPerson({ name: 'Tony', role: 'Owner', quote: 'The owner Tony is great' }, research), undefined);
  assert.equal(verifiedPerson({ name: '', role: '', quote: '' }, research), undefined);
});

test('withinLastYear is true only for a date in the twelve months before now', () => {
  const now = new Date('2026-12-13T12:00:00Z');
  assert.equal(withinLastYear('2026-02-11', now), true);
  assert.equal(withinLastYear('2025-12-01', now), false);
  assert.equal(withinLastYear('2022-02-07', now), false);
  assert.equal(withinLastYear('not a date', now), false);
});
