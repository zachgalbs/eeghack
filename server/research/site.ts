// What a restaurant's own pages say, read from the Markdown String returns for them. Everything
// here is taken from the page as written: links it carries and lines of its text. Nothing is inferred.
import type { Programme } from '../../src/types.ts';

export interface PageLink {
  label: string;
  url: string;
}

/** Every text link on a Markdown page (image links are skipped), with its label on one line. */
export function linksIn(markdown: string): PageLink[] {
  const out: PageLink[] = [];
  for (const m of markdown.matchAll(/(!?)\[([^\[\]]*)\]\((https?:\/\/[^)\s]+)[^)]*\)/g)) {
    const label = m[2].replace(/\s+/g, ' ').replace(/[↗→»›]/g, '').trim();
    if (!m[1] && label) out.push({ label, url: m[3] });
  }
  return out;
}

const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

const GIFT = /\be?-?gift ?cards?\b|\be-?gifts?\b/i;
const LOYALTY = /\b(rewards?|loyalty)\b/i;
const LOYALTY_PATH = /\/(rewards?|loyalty)(\/|$|[?#-])/i;

/**
 * Gift-card and loyalty programmes the page links to: a link counts when its own text says so
 * ("Gift Cards", "Join our rewards"), or its address does (/rewards, /loyalty). One per kind and site.
 */
export function programmesFrom(links: PageLink[], providerOf: (url: string) => string | undefined = () => undefined): Programme[] {
  const out = new Map<string, Programme>();
  for (const { label, url } of links) {
    let path = '';
    try {
      path = new URL(url).pathname;
    } catch {
      continue;
    }
    const kind = GIFT.test(label) || /\/e?-?gift(-?cards?)?(\/|$)/i.test(path) ? 'gift_card' : LOYALTY.test(label) || LOYALTY_PATH.test(path) ? 'loyalty' : null;
    if (!kind || label.length > 60) continue;
    const key = `${kind} ${host(url)}`;
    const provider = providerOf(url);
    if (!out.has(key)) out.set(key, { kind, label, url, ...(provider ? { provider } : {}) });
  }
  return [...out.values()];
}

/** The site's own About, Our Story or Team page, when the page links one on the same site. */
export function aboutLink(links: PageLink[], pageUrl: string): string | undefined {
  const here = host(pageUrl);
  const bare = (u: string) => u.replace(/[#?].*$/, '').replace(/\/$/, '');
  return links.find((l) => host(l.url) === here && bare(l.url) !== bare(pageUrl) && (/^(about( us)?|our story|the story|story|our team|team|who we are)$/i.test(l.label) || /\/(about(-us)?|our-story|story|our-team|team)\/?$/i.test(bare(l.url))))?.url;
}

const ROLE = /\b(co-?owners?|owners?|owned|co-?founders?|founders?|founded|proprietors?|restaurateurs?|chef|general manager|managing partner|family[- ](run|owned)|opened by|run by)\b|"(founders?|employees?)"\s*:/i;

/**
 * Lines of the page that speak of an owner, founder, chef or manager, as written, for the
 * decision-maker to be read from. Links are reduced to their text; long lines are cut around the role.
 */
export function roleMentions(markdown: string, max = 8): string[] {
  const out: string[] = [];
  for (const raw of markdown.split('\n')) {
    const line = raw.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_#>`]+/g, '').replace(/\s+/g, ' ').trim();
    const at = line.search(ROLE);
    // A name needs a capital letter after the first word; menu lines ("Chef's salad 14") rarely name anyone and end in a price.
    if (at < 0 || line.length < 20 || /\d+(\.\d\d)?$/.test(line) || !/\s[A-Z][a-z]+/.test(line)) continue;
    const start = Math.max(0, at - 200);
    const text = line.slice(start, start + 420);
    if (!out.includes(text)) out.push(text);
    if (out.length >= max) break;
  }
  return out;
}

const flat = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * Keeps a person only when the quote naming them is found, word for word, in one of the texts that
 * were actually fetched, and the name is inside that quote. Returns the text it was found in.
 */
export function quotedIn<T extends { text: string }>(person: { name: string; quote: string }, texts: T[]): T | undefined {
  const name = flat(person.name);
  const quote = flat(person.quote);
  if (name.length < 2 || name.length > 60 || quote.length < name.length + 3 || !quote.includes(name)) return undefined;
  return texts.find((t) => flat(t.text).includes(quote));
}
