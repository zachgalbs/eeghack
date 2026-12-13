// Per-venue research through String: Google Maps details, busy times, reviews old and new, the competition
// nearby, the venue's own website, its Instagram and its press. Everything returned is real. Nothing is filled in: a part that fails or
// finds nothing is reported in `checks` with the reason.
import type { BiltLink, VenueSystem, QuietWindow, ResearchCheck, ResearchStep, VenueResearch } from '../../src/types.ts';
import { distanceMeters } from '../data/area.ts';
import { fetchHtml, fetchMarkdown, instagramPosts, instagramProfile, newsSearch, placeDetails, placeReviews, searchPlaces, yelpOldestReviewDate, yelpSearch, type MapsPlace, type MapsPlaceDetails, type MapsReview, type NewsArticle, type YelpSearchRow } from '../string/api.ts';
import { aboutLink, linksIn, programmesFrom, roleMentions } from './site.ts';

export interface ResearchTarget {
  venueId: string;
  placeId: string;
  dataId?: string;
  website?: string;
  /** Restaurants already on Bilt, to mark the competition with. */
  onBilt?: Array<{ name: string; location: { lat: number; lng: number } }>;
}

/** Called as each call starts and settles, with whatever it found, so the app can show research as it happens. */
export type Report = (key: 'listing' | 'reviews' | 'momentum' | 'rivals' | 'site' | 'social' | 'press' | 'yelp', state: ResearchStep['state'], detail: string, found?: Partial<ResearchResult>) => void;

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
export function systemsFrom(place: Pick<MapsPlaceDetails, 'actionLinks'>, pages: Array<string | undefined> = [], siteLinks: string[] = []): VenueSystem[] {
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
  // Links on the restaurant's own pages. A link to Yelp is a profile, not a booking system, unless it is Yelp's reservations page.
  for (const url of siteLinks) if (!/(^|\.)yelp\./.test(safeHost(url)) || /\/reservations\//.test(url)) add(safeHost(url), url, 'website');
  return [...out.values()];
}

/** The company a link goes to, when it is one of the systems above (e.g. a gift-card page on Square). */
export const providerOf = (url: string): string | undefined => PROVIDERS.find(({ match }) => match.test(safeHost(url)))?.provider;

const NICHES: Array<[RegExp, string]> = [[/\bhalal\b/i, 'Halal'], [/\bkosher\b/i, 'Kosher'], [/\bvegan\b/i, 'Vegan'], [/\bvegetarian\b/i, 'Vegetarian'], [/\bgluten[- ]free\b/i, 'Gluten-free']];

/** The niches a listing's Google categories name. "Vegetarian" is dropped beside "Vegan", which says more. */
export function nicheFrom(categories: string[] = []): string[] {
  const tags = NICHES.filter(([match]) => categories.some((c) => match.test(c))).map(([, tag]) => tag);
  return tags.includes('Vegan') ? tags.filter((t) => t !== 'Vegetarian') : tags;
}

const plain = (x: string) => x.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');

/** The Yelp search result that is this place: within 150 m of it, and one name contained in the other. */
export function yelpMatch(rows: YelpSearchRow[], place: { name: string; latitude: number; longitude: number }): YelpSearchRow | undefined {
  const name = plain(place.name);
  return rows.find((r) => {
    const theirs = plain(r.name ?? '');
    if (!r.alias || r.latitude == null || r.longitude == null || theirs.length < 3) return false;
    return distanceMeters({ lat: r.latitude, lng: r.longitude }, { lat: place.latitude, lng: place.longitude }) <= 150 && (name.includes(theirs) || theirs.includes(name));
  });
}

/** What the restaurant's own pages link to and say: its home page, and its About page when it links one. */
async function siteFrom(website: string, note: (doing: string) => void): Promise<{ site: NonNullable<VenueResearch['site']>; links: string[] }> {
  const home = await fetchMarkdown(website);
  const links = linksIn(home);
  const pages = [{ url: website, markdown: home }];
  const about = aboutLink(links, website);
  if (about) {
    note(`String is reading ${about}`);
    // The About page is an extra: if it cannot be read, the home page still stands.
    const markdown = await fetchMarkdown(about).catch(() => undefined);
    if (markdown) {
      pages.unshift({ url: about, markdown });
      links.push(...linksIn(markdown));
    }
  }
  // The About page comes first; a line both pages carry is kept once.
  const mentions = pages.flatMap((p) => roleMentions(p.markdown).map((text) => ({ text, url: p.url }))).filter((m, i, all) => all.findIndex((x) => x.text === m.text) === i).slice(0, 10);
  return { site: { pages: pages.map((p) => p.url), programmes: programmesFrom(links, providerOf), mentions }, links: links.map((l) => l.url) };
}

/** The date of the place's oldest Yelp review. Throws if String fails; returns `problem` if Yelp has no matching listing or no review. */
async function firstYelpReview(place: MapsPlaceDetails): Promise<{ firstReview?: NonNullable<VenueResearch['firstReview']>; problem?: string }> {
  const match = yelpMatch(await yelpSearch(place.name, place.address), place);
  if (!match?.alias) return { problem: 'No Yelp listing matches this name within 150 m of the address' };
  const on = await yelpOldestReviewDate(match.alias);
  if (!on || Number.isNaN(Date.parse(on))) return { problem: 'Its Yelp listing has no reviews' };
  return { firstReview: { on: on.slice(0, 10), source: 'Yelp', url: match.url ?? `https://www.yelp.com/biz/${match.alias}` } };
}

/** Enrichment calls are extras: one that runs long is given up on, so research is never held up by it. */
const EXTRA_TIMEOUT_MS = 45_000;
const within = <T>(work: Promise<T>): Promise<T> =>
  Promise.race([work, new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`no answer within ${EXTRA_TIMEOUT_MS / 1000} seconds`)), EXTRA_TIMEOUT_MS).unref())]);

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

const DAY_MS = 86_400_000;

/**
 * How the newest reviews run: how many arrived in the last 90 days and what they average. When every
 * review read is that recent, the window is the span they cover instead. Fewer than 3 says nothing.
 */
export function momentumFrom(newest: Array<{ rating: number; publishedAt: string }>, now = Date.now()): VenueResearch['momentum'] | undefined {
  const ages = newest.map((r) => ({ rating: r.rating, days: (now - Date.parse(r.publishedAt)) / DAY_MS })).filter((r) => Number.isFinite(r.days) && r.days >= 0);
  const recent = ages.filter((r) => r.days <= 90);
  if (recent.length < 3) return undefined;
  const all = recent.length === ages.length;
  return {
    reviews: recent.length,
    days: all ? Math.max(1, Math.ceil(Math.max(...recent.map((r) => r.days)))) : 90,
    rating: Math.round((recent.reduce((n, r) => n + r.rating, 0) / recent.length) * 10) / 10,
  };
}

const RIVAL_METERS = 400; // about a five-minute walk

/** The same-category places within a five-minute walk, from one Maps search around the restaurant. */
export function rivalsFrom(rows: MapsPlace[], place: Pick<MapsPlace, 'placeId' | 'category' | 'latitude' | 'longitude' | 'reviewCount'>, onBilt: NonNullable<ResearchTarget['onBilt']> = []): VenueResearch['rivals'] | undefined {
  if (!place.category) return undefined;
  const here = { lat: place.latitude, lng: place.longitude };
  const near = rows
    .filter((r) => r.placeId !== place.placeId && r.category === place.category && r.businessStatus !== 'permanentlyClosed' && (r.reviewCount ?? 0) > 0)
    .map((r) => ({ row: r, meters: Math.round(distanceMeters(here, { lat: r.latitude, lng: r.longitude })) }))
    .filter((r) => r.meters <= RIVAL_METERS)
    .sort((a, b) => (b.row.reviewCount ?? 0) - (a.row.reviewCount ?? 0));
  if (!near.length) return undefined;
  const listed = (r: MapsPlace) => onBilt.some((v) => distanceMeters(v.location, { lat: r.latitude, lng: r.longitude }) <= 60 && (plain(v.name).includes(plain(r.name)) || plain(r.name).includes(plain(v.name))));
  return {
    category: place.category,
    count: near.length,
    rank: 1 + near.filter((r) => (r.row.reviewCount ?? 0) > (place.reviewCount ?? 0)).length,
    places: near.slice(0, 4).map(({ row, meters }) => ({ name: row.name, ...(row.rating != null ? { rating: row.rating } : {}), reviewCount: row.reviewCount ?? 0, meters, ...(listed(row) ? { onBilt: true } : {}) })),
  };
}

/** Every address a page's HTML links to. */
export const hrefsIn = (html: string): string[] => [...html.matchAll(/href=\\?["'](https?:\/\/[^"'\\\s>]+)/g)].map((m) => m[1]);

/** The Instagram account a restaurant's own pages link to; a link to a post or a hashtag is not one. */
export function instagramHandle(links: string[]): string | undefined {
  for (const url of links) {
    const handle = /^https?:\/\/(?:www\.)?instagram\.com\/([A-Za-z0-9._]{2,30})\/?(?:[?#].*)?$/.exec(url)?.[1];
    if (handle && !['p', 'reel', 'reels', 'explore', 'accounts', 'stories', 'tv'].includes(handle.toLowerCase())) return handle.toLowerCase();
  }
  return undefined;
}

async function socialFrom(handle: string, now = Date.now()): Promise<{ social?: NonNullable<VenueResearch['social']>; problem?: string }> {
  const [profile, posts] = await Promise.all([instagramProfile(handle), instagramPosts(handle).catch(() => [])]);
  if (profile?.followerCount == null) return { problem: `Instagram shows no follower count for @${handle}` };
  const dates = posts.map((p) => Date.parse(p.takenAt ?? '')).filter(Number.isFinite).sort((a, b) => b - a);
  return { social: {
    handle,
    url: `https://www.instagram.com/${handle}/`,
    followers: profile.followerCount,
    ...(profile.postCount != null ? { posts: profile.postCount } : {}),
    ...(dates.length ? { lastPostAt: new Date(dates[0]).toISOString(), postsLast30Days: dates.filter((d) => now - d <= 30 * DAY_MS).length } : {}),
  } };
}

/** The name as people write it: "Malt & Mold-Gramercy" and "Kyuramen - Union Square" lose the branch. */
export const coreName = (name: string) => name.split(/\s+[-–|]\s+|-(?=[A-Z])/)[0].trim();

/**
 * The articles that are about this restaurant: its name must be in the headline or in the article's
 * address. A one-word name short enough to be an ordinary word is not searched at all.
 */
export function pressFrom(articles: NewsArticle[], name: string): NonNullable<VenueResearch['press']> {
  const core = coreName(name);
  const forms = [...new Set([plain(core), plain(core.replace(/&/g, ' '))])].filter((f) => f.length >= (/\s/.test(core) ? 6 : 7));
  if (!forms.length) return [];
  return articles
    .filter((a) => forms.some((f) => plain(a.title).includes(f) || plain(a.url.replace(/^https?:\/\/[^/]+/, '')).includes(f)))
    .sort((a, b) => Date.parse(b.publishedAt ?? '') - Date.parse(a.publishedAt ?? ''))
    .slice(0, 3)
    .map((a) => ({ title: a.title.replace(/\s*\(Published \d{4}\)$/, ''), ...(a.source ? { source: a.source } : {}), ...(a.publishedAt ? { publishedAt: a.publishedAt } : {}), url: a.url }));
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
  const niche = nicheFrom(place.categories);
  const profile: ResearchResult['profile'] = {
    ...(place.tagline ? { tagline: place.tagline } : {}),
    ...(niche.length ? { niche } : {}),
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

  // The listing gives the review id, the website and the address, so the rest can only start now. They run together.
  report('reviews', 'running', 'Asking String for the 40 most relevant Google reviews');
  const reviewsBranch = placeReviews(place.dataId ?? target.dataId!, { sortOrder: 1, maxResults: 40 }).then((list) => ({ list }), failed).then((res) => {
    const reviews = 'list' in res ? reviewsFrom(res.list, place) : undefined;
    const check: ResearchCheck = { part: 'reviews', source: MAPS, ok: Boolean(reviews), detail: 'failed' in res ? res.failed : reviews ? `${reviews.sampled} of the most relevant reviews read` : 'No reviews came back for this place' };
    report('reviews', check.ok ? 'done' : 'failed', check.detail, reviews ? { reviews } : undefined);
    return { reviews, check };
  });
  /** One extra call: its outcome as a check and a step. Finding nothing is a skip; only a call that broke is a failure. */
  const extra = <K extends 'momentum' | 'rivals' | 'social' | 'press'>(key: K, source: string, asking: string, work: () => Promise<{ found?: ResearchResult[K]; detail: string }>) => {
    report(key, 'running', asking);
    return within(work()).then((res) => ({ ...res, broke: false }), (e: unknown) => ({ found: undefined, detail: failed(e).failed, broke: true })).then(({ found, detail, broke }) => {
      report(key, found ? 'done' : broke ? 'failed' : 'skipped', detail, found ? ({ [key]: found } as Partial<ResearchResult>) : undefined);
      return { found, check: { part: key, source, ok: Boolean(found), detail } as ResearchCheck };
    });
  };
  const momentumBranch = extra('momentum', MAPS, 'Asking String for the 50 newest Google reviews', async () => {
    const found = momentumFrom(await placeReviews(place.dataId ?? target.dataId!, { sortOrder: 2, maxResults: 50 }));
    return { found, detail: found ? `${found.reviews} reviews in the last ${found.days} days, averaging ${found.rating}` : 'Fewer than 3 reviews in the last 90 days' };
  });
  const rivalsBranch = extra('rivals', MAPS, `Asking String for every ${place.category ?? 'place'} within a five-minute walk`, async () => {
    if (!place.category) return { detail: 'The listing has no category to compare on' };
    const found = rivalsFrom(await searchPlaces({ query: place.category, lat: place.latitude, lng: place.longitude, zoom: 17, limit: 40 }), place, target.onBilt);
    return { found, detail: found ? `${found.count} other ${found.category.toLowerCase()} listings within a five-minute walk; this one is number ${found.rank} by reviews` : `No other ${place.category.toLowerCase()} listing within a five-minute walk` };
  });
  const pressBranch = extra('press', 'Google News, via String', 'Asking String for news articles about it', async () => {
    const found = pressFrom(await newsSearch(`"${coreName(place.name)}" New York`), place.name);
    return { found: found.length ? found : undefined, detail: found.length ? `${found.length} article${found.length === 1 ? '' : 's'} naming it` : 'No news article names it' };
  });
  const SITE = "The restaurant's website, read by String";
  if (website) report('site', 'running', `String is reading ${safeHost(website)} for programmes and people`);
  const siteBranch = (website ? within(siteFrom(website, (doing) => report('site', 'running', doing))).catch(failed) : Promise.resolve({ none: 'The Google listing has no website to read' })).then((res) => {
    const site = 'site' in res ? res.site : undefined;
    const check: ResearchCheck = {
      part: 'site',
      source: SITE,
      ok: Boolean(site),
      detail: site ? `${site.pages.length} page${site.pages.length === 1 ? '' : 's'} read: ${site.programmes.length} gift-card or loyalty link${site.programmes.length === 1 ? '' : 's'}, ${site.mentions.length} line${site.mentions.length === 1 ? '' : 's'} naming an owner, chef or manager` : 'failed' in res ? res.failed : (res as { none: string }).none,
    };
    report('site', site ? 'done' : website ? 'failed' : 'skipped', check.detail, site ? { site } : undefined);
    return { site, check, links: 'links' in res ? res.links : [] };
  });
  report('yelp', 'running', 'Asking String for the oldest Yelp review');
  const yelpBranch = within(firstYelpReview(place)).catch(failed).then((res) => {
    const firstReview = 'firstReview' in res ? res.firstReview : undefined;
    const check: ResearchCheck = {
      part: 'yelp',
      source: 'Yelp, via String',
      ok: Boolean(firstReview),
      detail: firstReview ? `Oldest Yelp review is from ${firstReview.on}` : 'failed' in res ? res.failed : (res as { problem?: string }).problem ?? 'No Yelp review found',
    };
    // No listing on Yelp is an answer, not a failure of the call.
    report('yelp', firstReview ? 'done' : 'failed' in res ? 'failed' : 'skipped', check.detail, firstReview ? { firstReview } : undefined);
    return { firstReview, check };
  });
  // Its Instagram is found from the links on its own pages, so it starts once they are read.
  const socialBranch = siteBranch.then(({ links }) => extra('social', 'Instagram, via String', 'Asking String for its Instagram account', async () => {
    // Social links are usually icons, which the page's Markdown drops, so the page's own HTML is read for them.
    const handle = instagramHandle(links) ?? (website ? instagramHandle(hrefsIn(await fetchHtml(website))) : undefined);
    if (!handle) return { detail: website ? 'Its website links no Instagram account' : 'No website to find its Instagram from' };
    const res = await socialFrom(handle);
    return { found: res.social, detail: res.social ? `@${handle}: ${res.social.followers} followers` : res.problem ?? 'No Instagram account found' };
  }));
  const [{ reviews, check: reviewCheck }, { site, check: siteCheck, links }, { firstReview, check: yelpCheck }, momentum, rivals, social, press] = await Promise.all([reviewsBranch, siteBranch, yelpBranch, momentumBranch, rivalsBranch, socialBranch, pressBranch]);
  // Booking and ordering systems the restaurant's own pages link to join those from the listing.
  const allSystems = links.length ? systemsFrom(place, [website], links) : systems;

  const sources: ResearchResult['sources'] = [{ label: 'Google Maps listing, busy times and reviews, via String', url: place.url }];
  if (site) sources.push({ label: "The venue's own pages, via String", url: site.pages[0] });
  if (firstReview) sources.push({ label: 'Oldest Yelp review, via String', url: firstReview.url });
  if (social.found) sources.push({ label: 'Instagram account, via String', url: social.found.url });
  for (const a of press.found ?? []) sources.push({ label: `${a.source ?? 'News article'}, found through Google News via String`, url: a.url });

  return {
    profile,
    ...(busyness ? { busyness } : {}),
    ...(reviews ? { reviews } : {}),
    ...(allSystems.length ? { systems: allSystems } : {}),
    ...(momentum.found ? { momentum: momentum.found } : {}),
    ...(rivals.found ? { rivals: rivals.found } : {}),
    ...(social.found ? { social: social.found } : {}),
    ...(press.found ? { press: press.found } : {}),
    ...(site ? { site } : {}),
    ...(firstReview ? { firstReview } : {}),
    sources,
    checks: [listing, busy, reviewCheck, momentum.check, rivals.check, siteCheck, social.check, press.check, yelpCheck],
  };
}
