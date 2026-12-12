// App state: pipeline, pilots, ledger entries, orders. The interface is async so a hosted
// database can replace the JSON-file implementation without touching the API.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import type { LedgerEntry, Pilot, PipelineEntry, VenueResearch } from '../../src/types.ts';

export interface OrderRecord {
  orderId: string;
  venueId: string;
  pilotId: string;
  sessionId: string;
  idempotencyKey: string;
  amountCents: number;
  description: string;
  status: 'OPEN' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED' | 'FAILED';
  ledgerEntryId?: string;
  createdAt: string;
}

/** Doorstep's pilot model: one record per venue, moving forward through five stages. */
export const DOORSTEP_STAGES = ['pitched', 'opened', 'accepted', 'ordered', 'graduated'] as const;
export type DoorstepStage = (typeof DOORSTEP_STAGES)[number];
export interface DoorstepOrder {
  /** Prices in dollars, as the Doorstep screens expect. */
  items: Array<{ name: string; quantity: number; price: number }>;
  total: number;
  /** Always paid through Bilt Checkout (staging); there is no stand-in payment. */
  payment: 'bilt_checkout_staging';
  /** The Bilt Checkout session that took the payment. */
  reference: string;
}
export interface DoorstepPilot {
  stage: DoorstepStage;
  order?: DoorstepOrder;
  /** When each stage was first reached. */
  reachedAt?: Partial<Record<DoorstepStage, string>>;
}

/** What happened when a rep walked in. Logged in one tap from the pitch page. */
export const VISIT_OUTCOMES = ['not_in', 'not_interested', 'follow_up', 'pitched'] as const;
export type VisitOutcome = (typeof VISIT_OUTCOMES)[number];
/** The objections a rep can tick; "other" leaves the detail to the note. */
export const VISIT_OBJECTIONS = ['hardware', 'discounting', 'cost', 'member_demand', 'timing', 'other'] as const;
export type VisitObjection = (typeof VISIT_OBJECTIONS)[number];
export interface VisitRecord {
  id: string;
  venueId: string;
  at: string;
  outcome: VisitOutcome;
  objections: VisitObjection[];
  note?: string;
}
export interface DoorstepOrderRecord {
  orderId: string;
  venueId: string;
  sessionId: string;
  order: DoorstepOrder;
  status: OrderRecord['status'];
  createdAt: string;
}

export interface State {
  pipeline: Record<string, PipelineEntry>; // by venueId
  pilots: Record<string, Pilot>;
  ledger: LedgerEntry[];
  orders: Record<string, OrderRecord>;
  research: Record<string, VenueResearch>; // by venueId
  doorstep: Record<string, DoorstepPilot>; // by venueId
  doorstepOrders: Record<string, DoorstepOrderRecord>;
  visits: VisitRecord[];
}

export interface Store {
  read(): Promise<State>;
  /** Applies fn to the latest state and persists the result; calls are serialised. */
  update<T>(fn: (state: State) => T): Promise<T>;
}

const empty = (): State => ({ pipeline: {}, pilots: {}, ledger: [], orders: {}, research: {}, doorstep: {}, doorstepOrders: {}, visits: [] });

export function fileStore(path = resolve(import.meta.dirname, '../../.data/state.json')): Store {
  let state: State | null = null;
  let queue: Promise<unknown> = Promise.resolve();

  async function load(): Promise<State> {
    if (state) return state;
    try {
      state = { ...empty(), ...(JSON.parse(await readFile(path, 'utf8')) as State) };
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
