// Which rep is visiting which venue. One rep per venue; a claim lapses after 45 idle minutes or when
// the rep ends the visit. Every change goes to every connected rep (see the SSE route in app.ts).
// Held in memory: a restart clears all claims, which is fine for visits that last an hour.

export const IDLE_MS = 45 * 60_000;

export interface Rep { id: string; name: string }
export interface Claim { venueId: string; rep: Rep; claimedAt: string; lastActiveAt: string }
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

  claim(venueId: string, rep: Rep): Claim {
    this.sweep();
    const held = this.byVenue.get(venueId);
    if (held && held.rep.id !== rep.id) throw new ClaimTaken(held);
    if (held) return this.touch(venueId, rep.id)!;
    const at = new Date(this.now()).toISOString();
    const claim: Claim = { venueId, rep, claimedAt: at, lastActiveAt: at };
    this.byVenue.set(venueId, claim);
    this.emit({ type: 'claimed', claim });
    return claim;
  }

  /** The rep is still working this venue: restart the idle clock. */
  touch(venueId: string, repId: string): Claim | null {
    const held = this.byVenue.get(venueId);
    if (!held || held.rep.id !== repId) return null;
    held.lastActiveAt = new Date(this.now()).toISOString();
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
