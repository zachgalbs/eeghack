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

async function integration<T>(action: string, body: unknown): Promise<T[]> {
  const res = await post(`/integrations/googlemaps/${action}`, body, 180_000);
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
