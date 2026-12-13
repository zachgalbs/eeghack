// String REST API (usestring.ai): Google Maps integration and structured page fetch.
// The key comes from STRING_API_KEY and is never logged.
const BASE = 'https://request.usestring.ai/v1';

export class StringError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(`String ${status}: ${message}`);
    this.status = status;
  }
}

async function post(path: string, body: unknown, timeoutMs = 120_000): Promise<Response> {
  const key = process.env.STRING_API_KEY;
  if (!key) throw new Error('STRING_API_KEY is not set (put it in .env; see .env.example).');
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${BASE}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.status === 429 && attempt < 3) {
      await new Promise((r) => setTimeout(r, Number(res.headers.get('retry-after-ms')) || 1000 * (attempt + 1)));
      continue;
    }
    return res;
  }
}

async function integration<T>(action: string, body: unknown, site = 'googlemaps', timeoutMs = 180_000): Promise<T[]> {
  const res = await post(`/integrations/${site}/${action}`, body, timeoutMs);
  const json = (await res.json().catch(() => null)) as { data?: T[]; failures?: Array<{ error: string }>; error?: unknown; issues?: unknown } | null;
  if (!res.ok || !json?.data) {
    throw new StringError(res.status, json?.failures?.[0]?.error ?? JSON.stringify(json?.issues ?? json?.error ?? 'request failed').slice(0, 200));
  }
  return json.data;
}

export interface MapsHours {
  day: string;
  ranges: string[];
}

export interface MapsActionLink {
  kind: 'order' | 'reserve' | 'book' | 'other';
  label: string;
  url: string;
}

export interface MapsPlace {
  placeId: string;
  dataId: string;
  name: string;
  address: string;
  addressParts?: { street?: string; city?: string; postalCode?: string };
  category?: string;
  categories?: string[];
  latitude: number;
  longitude: number;
  businessStatus?: string;
  rating?: number;
  reviewCount?: number;
  phone?: string;
  website?: string;
  /** Google's few-word description, e.g. "Cozy venue prepping classic Italian fare". */
  tagline?: string | null;
  summary?: string;
  hours?: MapsHours[];
  actionLinks?: MapsActionLink[];
  url?: string;
}

export interface MapsPlaceDetails extends MapsPlace {
  description?: string | null;
  ratingBreakdown?: { oneStar: number; twoStar: number; threeStar: number; fourStar: number; fiveStar: number } | null;
  reviewSnippets?: Array<{ text: string; rating: number }>;
  reviewTopics?: Array<{ topic: string; mentions: number }>;
  otherHours?: Array<{ name: string; hours: MapsHours[] }>;
  popularTimes?: Array<{ day: string; dayOfWeek: number; hours: Array<{ hour: number; typicalPct: number }> }>;
  typicalVisitDuration?: string | null;
  locatedIn?: { name?: string } | null;
  priceRange?: { range?: string } | null;
}

export interface MapsReview {
  rating: number;
  publishedAt: string;
  text: string;
  language?: string;
}

export function searchPlaces(opts: { query: string; lat: number; lng: number; zoom?: number; limit?: number }): Promise<MapsPlace[]> {
  return integration('search', { query: opts.query, latitude: opts.lat, longitude: opts.lng, zoom: opts.zoom ?? 16, limit: opts.limit ?? 100 });
}

export async function placeDetails(placeId: string): Promise<MapsPlaceDetails> {
  const [row] = await integration<MapsPlaceDetails>('place', { items: [placeId], popularTimes: true });
  if (!row) throw new StringError(502, `no place details for ${placeId}`);
  return row;
}

/** sortOrder: 1 most relevant, 2 newest. */
export function placeReviews(dataId: string, opts: { sortOrder?: 1 | 2 | 3 | 4; maxResults?: number } = {}): Promise<MapsReview[]> {
  return integration('reviews', { dataId, sortOrder: opts.sortOrder ?? 1, maxResults: opts.maxResults ?? 40 });
}

/** Fetches a page and extracts an object matching jsonSchema; null when the page did not yield one. */
/** Reads a page as structured data. Throws with String's own error when the request fails. */
export async function fetchStructured<T>(url: string, jsonSchema: unknown): Promise<T> {
  const res = await post('/fetch', { url, jsonSchema }, 90_000);
  if (!res.ok) throw new StringError(res.status, (await res.text().catch(() => '')).slice(0, 200) || 'fetch failed');
  if (res.headers.get('x-json-schema-applied') !== 'true') throw new StringError(res.status, `could not read ${url} as structured data`);
  return (await res.json()) as T;
}

export interface InstagramProfile { username: string; followerCount: number | null; postCount: number | null; isPrivate: boolean | null }
export interface InstagramPost { url: string | null; takenAt: string | null; likeCount: number | null }
export interface NewsArticle { title: string; url: string; source: string | null; publishedAt: string | null }

export async function instagramProfile(handle: string): Promise<InstagramProfile | undefined> {
  return (await integration<InstagramProfile>('profile', { handle }, 'instagram', 45_000))[0];
}

/** A profile's latest posts, newest first: one page. */
export function instagramPosts(handle: string): Promise<InstagramPost[]> {
  return integration('posts', { handle, pages: 1 }, 'instagram', 45_000);
}

/** Google News for a query, in Google's relevance order. */
export function newsSearch(query: string, limit = 20): Promise<NewsArticle[]> {
  return integration('search', { query, limit }, 'googlenews', 45_000);
}

/** Reads a page's raw HTML. Throws when String fails or the site answers with an error. */
export async function fetchHtml(url: string, timeoutMs = 40_000): Promise<string> {
  const res = await post('/fetch', { url }, timeoutMs);
  if (!res.ok) throw new StringError(res.status, (await res.text().catch(() => '')).slice(0, 200) || 'fetch failed');
  const page = (await res.json()) as { statusCode?: number; data?: string };
  if ((page.statusCode ?? 200) >= 400) throw new StringError(page.statusCode!, `${url} answered ${page.statusCode}`);
  return page.data ?? '';
}

/** Reads a page as Markdown, links kept. Throws when String fails or the site answers with an error. */
export async function fetchMarkdown(url: string, timeoutMs = 40_000): Promise<string> {
  const res = await post('/fetch', { url, format: 'markdown' }, timeoutMs);
  if (!res.ok) throw new StringError(res.status, (await res.text().catch(() => '')).slice(0, 200) || 'fetch failed');
  const status = Number(res.headers.get('x-status-code') ?? 200);
  if (status >= 400) throw new StringError(status, `${url} answered ${status}`);
  return res.text();
}

export interface YelpSearchRow {
  alias?: string | null;
  name?: string | null;
  url?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

/** One page (10 results) of Yelp's search for a name at an address. */
export function yelpSearch(query: string, location: string): Promise<YelpSearchRow[]> {
  return integration('search', { query, location, pages: 1 }, 'yelp', 40_000);
}

/** The date of a Yelp business's oldest English review (ISO 8601, local time); undefined when it has none. */
export async function yelpOldestReviewDate(business: string): Promise<string | undefined> {
  const rows = await integration<{ reviewDateLocal?: string | null }>('reviews', { business, sort: 'oldest', pages: 1 }, 'yelp', 40_000);
  return rows[0]?.reviewDateLocal ?? undefined;
}
