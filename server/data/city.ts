// Loads data/city.json: public-record facts per venue, built by scripts/build-city.ts.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { CityFacts } from '../../src/types.ts';

export type { CityFacts };

/** Homes are counted in buildings whose tax lot is centred within this distance: about a 5-minute walk. */
export const HOMES_RADIUS_M = 400;

export interface CityFile {
  fetchedAt: string;
  venues: number;
  /** How many venues each dataset has a confident match for. */
  matched: { homes: number; health: number; liquor: number };
  byVenue: Record<string, CityFacts>;
}

let cache: Promise<CityFile | null> | null = null;
/** Null when the file has not been built (`npm run data:city`); the app then shows no public records. */
export function loadCity(): Promise<CityFile | null> {
  cache ??= readFile(resolve(import.meta.dirname, '../../data/city.json'), 'utf8').then((t) => JSON.parse(t) as CityFile, () => null);
  return cache;
}
