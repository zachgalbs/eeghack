// Per-venue research through String: Google Maps details, busy times, reviews, and the menu
// from the venue's own website. Everything returned is real. Nothing is filled in: a part that fails or
// finds nothing is reported in `checks` with the reason.
import type { QuietWindow, ResearchCheck, VenueResearch } from '../../src/types.ts';
import { fetchStructured, placeDetails, placeReviews, type MapsPlaceDetails, type MapsReview } from '../string/api.ts';

export interface ResearchTarget {
  venueId: string;
  placeId: string;
  dataId?: string;
  website?: string;
}

export type ResearchResult = Omit<VenueResearch, 'venueId' | 'status' | 'startedAt' | 'finishedAt' | 'error' | 'summary'>;

const PROVIDERS: Array<[RegExp, string]> = [
  [/resy\./, 'Resy'], [/opentable\./, 'OpenTable'], [/sevenrooms\./, 'SevenRooms'], [/exploretock\.|tock\./, 'Tock'],
  [/toasttab\.|toast\.site/, 'Toast'], [/grubhub\./, 'Grubhub'], [/seamless\./, 'Seamless'], [/doordash\./, 'DoorDash'],
  [/ubereats\.|uber\.com/, 'Uber Eats'], [/slicelife\./, 'Slice'], [/chownow\./, 'ChowNow'], [/clover\./, 'Clover'],
  [/square\.site|squareup\./, 'Square'], [/postmates\./, 'Postmates'], [/yelp\./, 'Yelp'],
];

function systemsFrom(place: MapsPlaceDetails): NonNullable<VenueResearch['systems']> {
  const out = new Map<string, { kind: 'order' | 'reserve'; provider: string; url: string }>();
  for (const link of place.actionLinks ?? []) {
    if (link.kind !== 'order' && link.kind !== 'reserve' && link.kind !== 'book') continue;
    const haystack = `${link.label} ${safeHost(link.url)}`.toLowerCase();
    const provider = PROVIDERS.find(([re]) => re.test(haystack))?.[1];
    if (!provider) continue; // Google's own "Order online"/"Reserve a table" links name no provider
    const kind = link.kind === 'order' ? 'order' : 'reserve';
    out.set(`${kind}:${provider}`, { kind, provider, url: link.url });
  }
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

function reviewsFrom(reviews: MapsReview[], place: MapsPlaceDetails): VenueResearch['reviews'] | undefined {
  if (!reviews.length) return undefined;
  const highlights = reviews
    .filter((r) => r.rating >= 4 && r.text && r.text.length >= 40 && (!r.language || r.language === 'en'))
    .slice(0, 3)
    .map((r) => ({ text: r.text.length > 240 ? `${r.text.slice(0, 237).trimEnd()}…` : r.text, rating: r.rating, publishedAt: r.publishedAt }));
  return {
    sampled: reviews.length,
    positiveShare: Math.round((reviews.filter((r) => r.rating >= 4).length / reviews.length) * 100) / 100,
    highlights,
    topics: (place.reviewTopics ?? []).slice(0, 6),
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
async function menuFrom(website: string): Promise<{ menu?: VenueResearch['menu']; problem?: string }> {
  let sourceUrl = website;
  let page = await fetchStructured<MenuPage>(website, MENU_SCHEMA);
  if (!page?.menuItems?.length && page?.menuUrl && /^https?:\/\//.test(page.menuUrl) && page.menuUrl !== website) {
    sourceUrl = page.menuUrl;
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
    sourceUrl,
  } };
}

export async function researchVenue(target: ResearchTarget): Promise<ResearchResult> {
  const place = await placeDetails(target.placeId);
  const website = place.website ?? target.website;
  const failed = (e: unknown) => ({ failed: `String request failed: ${(e as Error).message}` });
  const [reviewResult, menuResult] = await Promise.all([
    placeReviews(place.dataId ?? target.dataId!, { sortOrder: 1, maxResults: 40 }).then((list) => ({ list }), failed),
    website ? menuFrom(website).catch(failed) : { problem: 'The Google listing has no website to read a menu from' },
  ]);
  const reviews: MapsReview[] = 'list' in reviewResult ? reviewResult.list : [];
  const menu = 'menu' in menuResult ? menuResult.menu : undefined;

  const b = place.ratingBreakdown;
  const busyness = busynessFrom(place);
  const reviewSummary = reviewsFrom(reviews, place);
  const systems = systemsFrom(place);
  const sources: ResearchResult['sources'] = [{ label: 'Google Maps listing, busy times and reviews, via String', url: place.url }];
  if (menu) sources.push({ label: "Menu from the venue's website, via String", url: menu.sourceUrl });

  const MAPS = 'Google Maps, via String';
  const checks: ResearchCheck[] = [
    { part: 'listing', source: MAPS, ok: true, detail: place.rating != null ? `${place.rating} stars from ${place.reviewCount ?? 0} reviews` : 'Listing found; it has no rating' },
    { part: 'busy_hours', source: MAPS, ok: Boolean(busyness), detail: busyness ? `Hour-by-hour busyness for ${busyness.byDay.length} days` : 'Google publishes no busy-hours data for this place' },
    {
      part: 'reviews',
      source: MAPS,
      ok: Boolean(reviewSummary),
      detail: 'failed' in reviewResult ? reviewResult.failed : reviewSummary ? `${reviewSummary.sampled} most recent reviews read` : 'No reviews came back for this place',
    },
    {
      part: 'menu',
      source: "The restaurant's website, read by String",
      ok: Boolean(menu),
      detail: menu ? `${menu.itemCount} priced items from ${menu.sourceUrl}` : 'failed' in menuResult ? menuResult.failed : (menuResult as { problem?: string }).problem ?? 'No menu found',
    },
  ];

  return {
    profile: {
      summary: place.summary ?? place.description ?? undefined,
      rating: place.rating,
      reviewCount: place.reviewCount,
      ...(b ? { ratingBreakdown: [b.oneStar, b.twoStar, b.threeStar, b.fourStar, b.fiveStar] as [number, number, number, number, number] } : {}),
      priceRange: place.priceRange?.range ?? undefined,
      phone: place.phone,
      website,
      hours: (place.hours ?? []).map((h) => ({ day: h.day, ranges: h.ranges })),
    },
    ...(busyness ? { busyness } : {}),
    ...(reviewSummary ? { reviews: reviewSummary } : {}),
    ...(systems.length ? { systems } : {}),
    ...(menu ? { menu } : {}),
    sources,
    checks,
  };
}
