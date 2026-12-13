// Example figures for the owner pitch's payoff: three similar places on Bilt and what each gains.
// Mock, driven by PEER_GUESTS and AVERAGE_CHECK_BY_PRICE in ./config. Steady per venue, so the pitch reads the same each time.
import { payoff } from "@/lib/bilt-facts";
import { AVERAGE_CHECK_BY_PRICE, PEER_GUESTS } from "./config";
import type { Venue } from "./data";

export interface Peer { name: string; guests: number; sales: number; left: number }

/** The average check, in dollars, at a price level of 1 to 4. */
export const checkAt = (level: number) => AVERAGE_CHECK_BY_PRICE[level - 1];
export const averageCheck = (v: Venue) => checkAt(v.price);

export function peersFor(v: Venue): { peers: Peer[]; projected: number } {
  let n = [...v.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7);
  const pick = (from: number, to: number) => from + ((n = (n * 131 + 17) % 9973) % (to - from + 1));
  const check = averageCheck(v);
  const [lo, hi] = check < 20 ? PEER_GUESTS.quick : PEER_GUESTS.sitDown;
  const best = pick(lo, hi);
  const peers = PEER_GUESTS.behindBest.map((less, i) => {
    const guests = best - less;
    const { sales, left } = payoff(check, guests);
    return { name: `Place ${"ABC"[i]}`, guests, sales, left };
  });
  return { peers, projected: Math.round(peers.reduce((s, p) => s + p.guests, 0) / peers.length) };
}
