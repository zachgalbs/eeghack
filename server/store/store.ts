// App state: research per restaurant, and how far each pitch has got. The interface is async so
// a hosted database can replace the JSON-file implementation without touching the API.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import type { LeadStage, VenueResearch } from '../../src/types.ts';

export interface LeadRecord {
  stage: LeadStage;
  updatedAt: string;
  contact?: { name: string; phone: string; at: string };
}

/** The outcome of one live lookup on Bilt. */
export interface BiltLive {
  checkedAt: string;
  /** True when Bilt lists a restaurant of this name. */
  found?: boolean;
  earnsPoints?: boolean;
  /** Why the lookup failed, when it did. */
  error?: string;
}

export interface State {
  research: Record<string, VenueResearch>; // by venueId
  leads: Record<string, LeadRecord>; // by venueId
  biltLive: Record<string, BiltLive>; // by venueId
}

export interface Store {
  read(): Promise<State>;
  /** Applies fn to the latest state and persists the result; calls are serialised. */
  update<T>(fn: (state: State) => T): Promise<T>;
}

const empty = (): State => ({ research: {}, leads: {}, biltLive: {} });

export function fileStore(path = resolve(import.meta.dirname, '../../.data/state.json')): Store {
  let state: State | null = null;
  let queue: Promise<unknown> = Promise.resolve();

  async function load(): Promise<State> {
    if (state) return state;
    try {
      const saved = JSON.parse(await readFile(path, 'utf8')) as Partial<State>;
      state = { research: saved.research ?? {}, leads: saved.leads ?? {}, biltLive: saved.biltLive ?? {} };
    } catch {
      state = empty();
    }
    return state;
  }

  return {
    read: () => load(),
    update<T>(fn: (s: State) => T): Promise<T> {
      const run = queue.then(async () => {
        const s = await load();
        const result = fn(s);
        await mkdir(dirname(path), { recursive: true });
        await writeFile(`${path}.tmp`, JSON.stringify(s, null, 1));
        await rename(`${path}.tmp`, path);
        return result;
      });
      queue = run.catch(() => {});
      return run;
    },
  };
}

export function memoryStore(): Store {
  const state = empty();
  return { read: async () => state, update: async (fn) => fn(state) };
}
