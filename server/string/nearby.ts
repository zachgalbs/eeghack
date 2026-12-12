// Scrapes nearby restaurants from Google Maps through String Browser (remote stealth
// Chromium driven over CDP). The API key comes from STRING_API_KEY and is never logged.
import { chromium } from 'playwright-core';

const STRING_ENDPOINT = 'wss://browser.usestring.ai/v1/connect?timeout=5m';

export interface ScrapedPlace {
  name: string;
  /** e.g. "Deli"; absent when the card had no category line. */
  category?: string;
  /** Street address as shown on the card (usually no city). */
  address?: string;
  lat?: number;
  lng?: number;
  rating?: number;
  reviews?: number;
  price?: string;
  mapsUrl: string;
}

export interface NearbyOptions {
  lat: number;
  lng: number;
  query?: string;
  /** Stop once this many places are loaded. */
  max?: number;
  /** Google Maps zoom level; higher keeps results closer to the point. */
  zoom?: number;
}

export async function scrapeNearby({ lat, lng, query = 'restaurants', max = 80, zoom = 16 }: NearbyOptions): Promise<ScrapedPlace[]> {
  const key = process.env.STRING_API_KEY;
  if (!key) throw new Error('STRING_API_KEY is not set (put it in .env; see .env.example).');

  const browser = await chromium.connectOverCDP(STRING_ENDPOINT, { headers: { Authorization: `Bearer ${key}` } });
  try {
    const context = browser.contexts()[0] ?? (await browser.newContext());
    const page = context.pages()[0] ?? (await context.newPage());
    const url = `https://www.google.com/maps/search/${encodeURIComponent(query)}/@${lat},${lng},${zoom}z?hl=en`;
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });

    // EU proxies land on a consent page first.
    const consent = page.locator('button:has-text("Accept all"), button:has-text("Reject all")').first();
    if (await consent.isVisible().catch(() => false)) await consent.click();

    const feed = page.locator('div[role="feed"]');
    await feed.waitFor({ timeout: 45_000 });

    let count = 0;
    let stalled = 0;
    while (count < max && stalled < 4) {
      await feed.evaluate((el) => el.scrollTo(0, el.scrollHeight));
      await page.waitForTimeout(1500);
      const now = await feed.locator('a.hfpxzc').count();
      stalled = now === count ? stalled + 1 : 0;
      count = now;
      if (await page.getByText("You've reached the end of the list").isVisible().catch(() => false)) break;
    }

    const raw = await feed.evaluate((el) =>
      Array.from(el.querySelectorAll('a.hfpxzc')).map((a) => {
        const card = a.closest('div[role="article"]') ?? a.parentElement;
        return {
          name: a.getAttribute('aria-label') ?? '',
          href: (a as HTMLAnchorElement).href,
          rating: card?.querySelector('span[role="img"]')?.getAttribute('aria-label') ?? '',
          text: (card as HTMLElement | null)?.innerText ?? '',
        };
      }),
    );
    return raw.filter((r) => r.name).slice(0, max).map(parseCard);
  } finally {
    await browser.close();
  }
}

function parseCard(r: { name: string; href: string; rating: string; text: string }): ScrapedPlace {
  const coords = r.href.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  const stars = r.rating.match(/([\d.]+)\s+stars?\s+([\d,]+)/i);
  // The detail line looks like "Deli · $10–20 · 123 Main St" (segments vary).
  const detail = r.text
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.includes('·') && !/^(open|closed|opens|closes)\b/i.test(l) && !/^[\d.]+\(/.test(l));
  const parts = (detail ?? '').split('·').map((s) => s.trim()).filter(Boolean);
  const address = parts.find((p) => /^\d+\s+\S/.test(p));
  const price = parts.find((p) => p.startsWith('$'));
  const category = parts.find((p) => p !== address && p !== price && !/^\d/.test(p));
  return {
    name: r.name,
    category,
    address,
    lat: coords ? Number(coords[1]) : undefined,
    lng: coords ? Number(coords[2]) : undefined,
    rating: stars ? Number(stars[1]) : undefined,
    reviews: stars ? Number(stars[2].replace(/,/g, '')) : undefined,
    price,
    mapsUrl: r.href,
  };
}
