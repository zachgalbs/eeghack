// Address and name normalisation for matching NYC open-data venues to Bilt listings.
const WORDS: Record<string, string> = {
  east: 'e', west: 'w', north: 'n', south: 's',
  street: 'st', avenue: 'ave', av: 'ave', place: 'pl', saint: 'st', square: 'sq', plaza: 'plz',
  first: '1', second: '2', third: '3', fourth: '4', fifth: '5', sixth: '6', seventh: '7', eighth: '8', ninth: '9', tenth: '10',
  loisada: 'c', // "Loisada Ave" is Avenue C
};

/** "514" + "EAST   20 STREET" and "514 E 20th St, 2nd Floor" both become "514 e 20 st". */
export function addressKey(address: string): string {
  const tokens = address
    .toLowerCase()
    .replace(/[.,#]/g, ' ')
    .replace(/\b(\d+)(st|nd|rd|th)\b/g, '$1')
    .replace(/\b\d+\s*(floor|fl)\b.*$/, '')
    .replace(/\b(floor|fl|ste|suite|unit|store|frnt|front)\b.*$/, '')
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => WORDS[t] ?? t);
  // "c ave" (from Loisada Ave) -> "ave c"
  const i = tokens.indexOf('c');
  if (i >= 0 && tokens[i + 1] === 'ave') tokens.splice(i, 2, 'ave', 'c');
  // "2-4 ave a" style ranges: keep the first number
  if (tokens[0]) tokens[0] = tokens[0].split('-')[0];
  return tokens.join(' ');
}

const NAME_NOISE = new Set(['the', 'nyc', 'ny', 'restaurant', 'bar', 'cafe', 'and', 'east', 'village', 'inc', 'llc', 'corp', 'new', 'york']);

function nameTokens(name: string): string[] {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’.]/g, '')
    .replace(/&/g, ' and ')
    .split(/[^a-z0-9]+/)
    .filter((t) => t && !NAME_NOISE.has(t));
}

/** 0..1: 1 when one name contains the other, otherwise token overlap. */
export function nameSimilarity(a: string, b: string): number {
  const ta = nameTokens(a);
  const tb = nameTokens(b);
  if (!ta.length || !tb.length) return 0;
  const ca = ta.join('');
  const cb = tb.join('');
  if (ca === cb) return 1;
  if (Math.min(ca.length, cb.length) >= 4 && (ca.includes(cb) || cb.includes(ca))) return 0.9;
  const sb = new Set(tb);
  const shared = ta.filter((t) => sb.has(t)).length;
  return shared / Math.min(ta.length, tb.length) * (shared / Math.max(ta.length, tb.length) > 0.3 ? 0.8 : 0.5);
}

export function titleCase(s: string): string {
  return s
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/(^|[\s\-/(&])([a-z])/g, (_, p, c) => p + c.toUpperCase());
}

export function slug(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ'’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
