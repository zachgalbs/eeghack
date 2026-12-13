// Per-venue research through String: Google Maps details, busy times, reviews, and the menu
// from the venue's own website. Everything returned is real. Nothing is filled in: a part that fails or
// finds nothing is reported in `checks` with the reason.
import type { BiltLink, VenueSystem, QuietWindow, ResearchCheck, ResearchStep, VenueResearch } from '../../src/types.ts';
import { fetchStructured, placeDetails, placeReviews, type MapsPlaceDetails, type MapsReview } from '../string/api.ts';

export interface ResearchTarget {
  venueId: string;
  placeId: string;
  dataId?: string;
  website?: string;
}

/** Called as each call starts and settles, with whatever it found, so the app can show research as it happens. */
export type Report = (key: 'listing' | 'reviews' | 'menu', state: ResearchStep['state'], detail: string, found?: Partial<ResearchResult>) => void;

export type ResearchResult = Omit<VenueResearch, 'venueId' | 'status' | 'startedAt' | 'finishedAt' | 'error' | 'summary' | 'bilt'>;

/**
 * `bilt` says how Bilt relates to each: 'partner' for the Neighborhood OS partners it has announced,
 * 'listed' for the systems its site names as ones it connects to. The rest Bilt does not name.
 * Checked against Bilt's own pages on 2026-12-13: the launch release and the OpenTable release on
 * newsroom.biltrewards.com for partners, and the FAQ on business.bilt.com/dining for listed
 * systems. Seamless is Grubhub's brand, but Bilt names only Grubhub, so it carries no link.
 */
const PROVIDERS: Array<{ match: RegExp; provider: string; kind: 'order' | 'reserve'; bilt?: BiltLink }> = [
  { match: /(^|[\s.])(opentable\.)/, provider: 'OpenTable', kind: 'reserve', bilt: 'partner' },
  { match: /(^|[\s.])(resy\.)/, provider: 'Resy', kind: 'reserve', bilt: 'listed' },
  { match: /(^|[\s.])(sevenrooms\.)/, provider: 'SevenRooms', kind: 'reserve', bilt: 'listed' },
  { match: /(^|[\s.])(exploretock\.|tock\.)/, provider: 'Tock', kind: 'reserve' },
  { match: /(^|[\s.])(yelp\.)/, provider: 'Yelp', kind: 'reserve' },
  { match: /(^|[\s.])(grubhub\.)/, provider: 'Grubhub', kind: 'order', bilt: 'partner' },
  { match: /(^|[\s.])(seamless\.)/, provider: 'Seamless (Grubhub)', kind: 'order' },
  { match: /(^|[\s.])(clover\.)/, provider: 'Clover', kind: 'order', bilt: 'partner' },
  { match: /(^|[\s.])(toasttab\.|toast\.site)/, provider: 'Toast', kind: 'order', bilt: 'listed' },
  { match: /(^|[\s.])(square\.site|squareup\.)/, provider: 'Square', kind: 'order' },
  { match: /(^|[\s.])(doordash\.|order\.online)/, provider: 'DoorDash', kind: 'order' },
  { match: /(^|[\s.])(ubereats\.|uber\.com)/, provider: 'Uber Eats', kind: 'order' },
  { match: /(^|[\s.])(postmates\.)/, provider: 'Postmates', kind: 'order' },
  { match: /(^|[\s.])(slicelife\.)/, provider: 'Slice', kind: 'order' },
  { match: /(^|[\s.])(chownow\.)/, provider: 'ChowNow', kind: 'order' },
  { match: /(^|[\s.])(menufy\.)/, provider: 'Menufy', kind: 'order' },
  { match: /(^|[\s.])(getbento\.|bentobox)/, provider: 'BentoBox', kind: 'order' },
  { match: /(^|[\s.])(orders\.co$)/, provider: 'Orders.co', kind: 'order' },
  { match: /(^|[\s.])(mealkeyway\.)/, provider: 'MealKeyway', kind: 'order' },
  { match: /(^|[\s.])(yourmenu\.)/, provider: 'YourMenu', kind: 'order' },
  { match: /(^|[\s.])(olo\.com)/, provider: 'Olo', kind: 'order' },
  { match: /(^|[\s.])(spoton\.)/, provider: 'SpotOn', kind: 'order' },
];

/**
 * The systems with how Bilt relates to each today. Saved research is passed through this when it
 * is read, so it never shows a link that Bilt's list no longer has, or misses one it has gained.
 */
export function withBiltLinks(systems: VenueSystem[]): VenueSystem[] {
  return systems.map(({ kind, provider, url, foundOn }) => {
    const bilt = PROVIDERS.find((p) => p.provider === provider)?.bilt;
    return { kind, provider, url, ...(bilt ? { bilt } : {}), ...(foundOn ? { foundOn } : {}) };
  });
}

/**
 * The ordering and booking systems a venue uses: the providers named on its Google listing's
 * "Order" and "Reserve" links, and the one its own website (or the page its menu was read from)
 * is hosted on. The card terminal at the counter is not visible from outside and is not guessed.
 */
export function systemsFrom(place: Pick<MapsPlaceDetails, 'actionLinks'>, pages: Array<string | undefined> = []): VenueSystem[] {
  const out = new Map<string, VenueSystem>();
  const add = (haystack: string, url: string, foundOn: VenueSystem['foundOn'], only?: 'order' | 'reserve') => {
    const p = PROVIDERS.find(({ match }) => match.test(haystack));
    if (!p || (only && p.kind !== only) || out.has(p.provider)) return;
    out.set(p.provider, { kind: p.kind, provider: p.provider, url, ...(p.bilt ? { bilt: p.bilt } : {}), foundOn });
  };
  for (const link of place.actionLinks ?? []) {
    if (link.kind !== 'order' && link.kind !== 'reserve' && link.kind !== 'book') continue;
    // Google's own "Order online"/"Reserve a table" links name no provider and are skipped.
    add(`${link.label} ${safeHost(link.url)}`.toLowerCase(), link.url, 'Google listing', link.kind === 'order' ? 'order' : 'reserve');
  }
  for (const url of pages) if (url) add(safeHost(url), url, 'website');
  return [...out.values()];
}

function safeHost(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

/** The slowest 3-hour stretch of the open day (ignoring the opening and closing hours), averaged over the given days. */
export function quietWindow(days: Array<{ hours: Array<{ hour: number; pct: number }> }>, label: QuietWindow['days']): QuietWindow | null {
  if (!days.length) return null;
  const avg = Array.from({ length: 24 }, (_, hour) => days.reduce((sum, d) => sum + (d.hours.find((h) => h.hour === hour)?.pct ?? 0), 0) / days.length);
  const open = avg.map((pct, hour) => (pct > 0 ? hour : -1)).filter((h) => h >= 0);
  if (open.length < 6) return null;
  const first = open[0] + 1;
  const last = open[open.length - 1] - 1;
  const SPAN = 3;
  let best: QuietWindow | null = null;
  for (let start = first; start + SPAN - 1 <= last; start++) {
    const slice = avg.slice(start, start + SPAN);
    if (slice.some((pct) => pct <= 0)) continue; // closed mid-day
    const averagePct = Math.round(slice.reduce((a, b) => a + b, 0) / SPAN);
    if (!best || averagePct < best.averagePct) best = { days: label, startHour: start, endHour: start + SPAN, averagePct };
  }
  return best;
}

function busynessFrom(place: MapsPlaceDetails): VenueResearch['busyness'] | undefined {
  const byDay = (place.popularTimes ?? [])
    .map((d) => ({ day: d.day, dayOfWeek: d.dayOfWeek, hours: d.hours.map((h) => ({ hour: h.hour, pct: h.typicalPct })) }))
    .filter((d) => d.hours.some((h) => h.pct > 0));
  if (!byDay.length) return undefined;
  let peak = { day: byDay[0].day, hour: 0, pct: -1 };
  for (const d of byDay) for (const h of d.hours) if (h.pct > peak.pct) peak = { day: d.day, hour: h.hour, pct: h.pct };
  const isWeekend = (d: { day: string }) => d.day === 'Saturday' || d.day === 'Sunday';
  const quietWindows = [quietWindow(byDay.filter((d) => !isWeekend(d)), 'Weekdays'), quietWindow(byDay.filter(isWeekend), 'Weekends')].filter(
    (w): w is QuietWindow => w !== null,
  );
  return { byDay: byDay.map(({ day, hours }) => ({ day, hours })), peak: { day: peak.day, hour: peak.hour }, quietWindows };
}

/** Review text as plain prose (Google returns line breaks as <br> tags), cut to a readable length. */
function clip(r: MapsReview, max = 240) {
  const text = r.text.replace(/<br\s*\/?>/gi, ' ').replace(/\s+/g, ' ').trim();
  return { text: text.length > max ? `${text.slice(0, max - 3).trimEnd()}…` : text, rating: r.rating, publishedAt: r.publishedAt };
}

export function reviewsFrom(reviews: MapsReview[], place: MapsPlaceDetails): VenueResearch['reviews'] | undefined {
  if (!reviews.length) return undefined;
  const highlights = reviews
    .filter((r) => r.rating >= 4 && r.text && r.text.length >= 40 && (!r.language || r.language === 'en'))
    .slice(0, 3)
    .map((r) => clip(r));
  const complaints = reviews.filter((r) => r.rating <= 3 && r.text && r.text.length >= 40 && (!r.language || r.language === 'en')).slice(0, 3).map((r) => clip(r));
  return {
    sampled: reviews.length,
    positiveShare: Math.round((reviews.filter((r) => r.rating >= 4).length / reviews.length) * 100) / 100,
    highlights,
    ...(complaints.length ? { complaints } : {}),
    topics: (place.reviewTopics ?? []).slice(0, 12),
    all: reviews.filter((r) => r.text?.trim()).map((r) => clip(r, 600)),
  };
}

const MENU_SCHEMA = {
  type: 'object',
  properties: {
    menuItems: {
      type: 'array',
      description: 'Food and drink items listed on this page that show a price',
      items: {
        type: 'object',
        properties: { name: { type: 'string' }, price: { type: 'number', description: 'Price in US dollars' }, section: { type: 'string' } },
        required: ['name', 'price'],
      },
    },
    menuUrl: { type: 'string', description: 'Absolute URL of the menu or online-ordering page linked from this page, if the menu is not on this page' },
  },
  required: ['menuItems'],
};

interface MenuPage {
  menuItems?: Array<{ name: string; price: number; section?: string }>;
  menuUrl?: string;
}

/** Reads the menu from the venue's website. Throws if String fails; returns `problem` if the site has no priced menu. */
async function menuFrom(website: string, note: (doing: string) => void): Promise<{ menu?: VenueResearch['menu']; problem?: string }> {
  let sourceUrl = website;
  let page = await fetchStructured<MenuPage>(website, MENU_SCHEMA);
  if (!page?.menuItems?.length && page?.menuUrl && /^https?:\/\//.test(page.menuUrl) && page.menuUrl !== website) {
    sourceUrl = page.menuUrl;
    note(`No prices on ${safeHost(website)}; following its menu link to ${safeHost(page.menuUrl)}`);
    page = await fetchStructured<MenuPage>(page.menuUrl, MENU_SCHEMA);
  }
  const items = (page?.menuItems ?? [])
    .filter((i) => i.name && Number.isFinite(i.price) && i.price > 0 && i.price < 500)
    .map((i) => ({ name: i.name.trim(), priceCents: Math.round(i.price * 100), section: i.section?.trim() }));
  if (items.length < 3) return { problem: `No priced menu found on ${sourceUrl} (${items.length} priced items read)` };
  const prices = items.map((i) => i.priceCents).sort((a, b) => a - b);
  const sections = new Map<string, number>();
  for (const i of items) if (i.section) sections.set(i.section, (sections.get(i.section) ?? 0) + 1);
  return { menu: {
    itemCount: items.length,
    medianPriceCents: prices[Math.floor(prices.length / 2)],
    minPriceCents: prices[0],
    maxPriceCents: prices[prices.length - 1],
    sections: [...sections.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 8),
    sampleItems: items.slice(0, 8).map(({ name, priceCents }) => ({ name, priceCents })),
    items: items.slice(0, 300).map(({ name, priceCents, section }) => ({ name, priceCents, ...(section ? { section } : {}) })),
    sourceUrl,
  } };
}

export async function researchVenue(target: ResearchTarget, report: Report = () => {}): Promise<ResearchResult> {
  const MAPS = 'Google Maps, via String';
  const failed = (e: unknown) => ({ failed: `String request failed: ${(e as Error).message}` });

  report('listing', 'running', 'Asking String for the Google Maps listing');
  const place = await placeDetails(target.placeId).catch((e: Error) => {
    report('listing', 'failed', `String request failed: ${e.message}`);
    throw e;
  });
  const website = place.website ?? target.website;
  const b = place.ratingBreakdown;
  const busyness = busynessFrom(place);
  const systems = systemsFrom(place, [website]);
  const week = (hours: MapsPlaceDetails['hours']) => (hours ?? []).map((h) => ({ day: h.day, ranges: h.ranges }));
  const otherHours = (place.otherHours ?? []).map((o) => ({ name: o.name, hours: week(o.hours) })).filter((o) => o.hours.length);
  const profile: ResearchResult['profile'] = {
    summary: place.summary ?? place.description ?? undefined,
    rating: place.rating,
    reviewCount: place.reviewCount,
    ...(b ? { ratingBreakdown: [b.oneStar, b.twoStar, b.threeStar, b.fourStar, b.fiveStar] as [number, number, number, number, number] } : {}),
    priceRange: place.priceRange?.range ?? undefined,
    phone: place.phone,
    website,
    hours: week(place.hours),
    ...(place.description ? { description: place.description } : {}),
    ...(place.categories?.length ? { categories: place.categories } : {}),
    ...(otherHours.length ? { otherHours } : {}),
    ...(place.typicalVisitDuration ? { visitDuration: place.typicalVisitDuration } : {}),
    ...(place.locatedIn?.name ? { locatedIn: place.locatedIn.name } : {}),
    ...(place.url ? { mapsUrl: place.url } : {}),
  };
  const listing: ResearchCheck = { part: 'listing', source: MAPS, ok: true, detail: place.rating != null ? `${place.rating} stars from ${place.reviewCount ?? 0} reviews` : 'Listing found; it has no rating' };
  const busy: ResearchCheck = { part: 'busy_hours', source: MAPS, ok: Boolean(busyness), detail: busyness ? `Hour-by-hour busyness for ${busyness.byDay.length} days` : 'Google publishes no busy-hours data for this place' };
  report('listing', 'done', listing.detail, { profile, ...(busyness ? { busyness } : {}), ...(systems.length ? { systems } : {}) });

  // The listing gives the review id and the website, so these two can only start now. They run together.
  report('reviews', 'running', 'Asking String for the 40 most relevant Google reviews');
  const reviewsBranch = placeReviews(place.dataId ?? target.dataId!, { sortOrder: 1, maxResults: 40 }).then((list) => ({ list }), failed).then((res) => {
    const reviews = 'list' in res ? reviewsFrom(res.list, place) : undefined;
    const check: ResearchCheck = { part: 'reviews', source: MAPS, ok: Boolean(reviews), detail: 'failed' in res ? res.failed : reviews ? `${reviews.sampled} of the most relevant reviews read` : 'No reviews came back for this place' };
    report('reviews', check.ok ? 'done' : 'failed', check.detail, reviews ? { reviews } : undefined);
    return { reviews, check };
  });
  if (website) report('menu', 'running', `String is reading ${safeHost(website)}`);
  const menuBranch = (website ? menuFrom(website, (doing) => report('menu', 'running', doing)).catch(failed) : Promise.resolve({ problem: 'The Google listing has no website to read a menu from' })).then((res) => {
    const menu = 'menu' in res ? res.menu : undefined;
    const check: ResearchCheck = {
      part: 'menu',
      source: "The restaurant's website, read by String",
      ok: Boolean(menu),
      detail: menu ? `${menu.itemCount} priced items from ${menu.sourceUrl}` : 'failed' in res ? res.failed : (res as { problem?: string }).problem ?? 'No menu found',
    };
    // An ordering page the menu was read from names a system the listing may not.
    const found = menu ? systemsFrom(place, [website, menu.sourceUrl]) : systems;
    report('menu', menu ? 'done' : website ? 'failed' : 'skipped', check.detail, menu ? { menu, ...(found.length ? { systems: found } : {}) } : undefined);
    return { menu, check, systems: found };
  });
  const [{ reviews, check: reviewCheck }, { menu, check: menuCheck, systems: allSystems }] = await Promise.all([reviewsBranch, menuBranch]);

  const sources: ResearchResult['sources'] = [{ label: 'Google Maps listing, busy times and reviews, via String', url: place.url }];
  if (menu) sources.push({ label: "Menu from the venue's website, via String", url: menu.sourceUrl });

  return {
    profile,
    ...(busyness ? { busyness } : {}),
    ...(reviews ? { reviews } : {}),
    ...(allSystems.length ? { systems: allSystems } : {}),
    ...(menu ? { menu } : {}),
    sources,
    checks: [listing, busy, reviewCheck, menuCheck],
  };
}
