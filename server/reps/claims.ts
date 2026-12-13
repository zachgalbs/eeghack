// Which rep is visiting which venue. One rep per venue; a claim lapses after 45 idle minutes or when
// the rep ends the visit. Every change goes to every connected rep (see the SSE route in app.ts).
// Held in memory: a restart clears all claims, which is fine for visits that last an hour.

export const IDLE_MS = 45 * 60_000;

export interface Rep { id: string; name: string }
/** Where the rep last was, so other reps' maps can draw a line from them to the venue. */
export interface Spot { lat: number; lng: number }
export interface Claim { venueId: string; rep: Rep; claimedAt: string; lastActiveAt: string; at?: Spot }
export type ClaimEvent =
  | { type: 'claimed'; claim: Claim }
  | { type: 'touched'; claim: Claim }
  | { type: 'released'; venueId: string; rep: Rep; reason: 'ended' | 'idle' | 'released' };

export class ClaimTaken extends Error {
  claim: Claim;
  constructor(claim: Claim) {
    super(`${claim.rep.name} is already visiting this venue`);
    this.claim = claim;
  }
}

export class Claims {
  private byVenue = new Map<string, Claim>();
  private listeners = new Set<(e: ClaimEvent) => void>();

  private now: () => number;
  private idleMs: number;

  constructor(now: () => number = Date.now, idleMs = IDLE_MS) {
    this.now = now;
    this.idleMs = idleMs;
  }

  list(): Claim[] {
    this.sweep();
    return [...this.byVenue.values()];
  }

  claim(venueId: string, rep: Rep, at?: Spot): Claim {
    this.sweep();
    const held = this.byVenue.get(venueId);
    if (held && held.rep.id !== rep.id) throw new ClaimTaken(held);
    if (held) return this.touch(venueId, rep.id, at)!;
    const now = new Date(this.now()).toISOString();
    const claim: Claim = { venueId, rep, claimedAt: now, lastActiveAt: now, ...(at ? { at } : {}) };
    this.byVenue.set(venueId, claim);
    this.emit({ type: 'claimed', claim });
    return claim;
  }

  /** The rep is still working this venue: restart the idle clock. */
  touch(venueId: string, repId: string, at?: Spot): Claim | null {
    const held = this.byVenue.get(venueId);
    if (!held || held.rep.id !== repId) return null;
    held.lastActiveAt = new Date(this.now()).toISOString();
    if (at) held.at = at;
    this.emit({ type: 'touched', claim: held });
    return held;
  }

  release(venueId: string, repId: string, reason: 'ended' | 'released'): boolean {
    const held = this.byVenue.get(venueId);
    if (!held || held.rep.id !== repId) return false;
    this.byVenue.delete(venueId);
    this.emit({ type: 'released', venueId, rep: held.rep, reason });
    return true;
  }

  /** Drops claims nobody has touched for 45 minutes. */
  sweep() {
    const t = this.now();
    for (const c of this.byVenue.values()) {
      if (t - Date.parse(c.lastActiveAt) >= this.idleMs) {
        this.byVenue.delete(c.venueId);
        this.emit({ type: 'released', venueId: c.venueId, rep: c.rep, reason: 'idle' });
      }
    }
  }

  subscribe(fn: (e: ClaimEvent) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(e: ClaimEvent) {
    for (const fn of this.listeners) fn(e);
  }
}
