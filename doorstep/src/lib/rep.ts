"use client";
// The rep tool's link to the backend: who this rep is, live claims over server-sent events, and
// live Bilt data (the backend caches it and keeps under Bilt's 60 calls a minute).
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { DEFAULT_REP_LOCATION, MAX_LIVE_LOCATION_DISTANCE_M, SEEDED_OTHER_CLAIMS } from "@/mock/config";
import { currentHour, metresBetween, REPS, type Rep } from "@/mock/data";

// ---- who is using this phone ----
const REP_KEY = "rep-tool:rep";
const repListeners = new Set<() => void>();
export function useRep(): [Rep | null, (r: Rep | null) => void] {
  const id = useSyncExternalStore(
    (fn) => (repListeners.add(fn), () => repListeners.delete(fn)),
    () => localStorage.getItem(REP_KEY),
    () => null,
  );
  const set = useCallback((r: Rep | null) => {
    if (r) localStorage.setItem(REP_KEY, r.id);
    else localStorage.removeItem(REP_KEY);
    repListeners.forEach((fn) => fn());
  }, []);
  return [REPS.find((r) => r.id === id) ?? null, set];
}

// ---- source tags (LIVE, MOCK, CITED): hidden unless the rep turns them on, saved on this phone ----
const SOURCES_KEY = "rep-tool:sources";
const sourceListeners = new Set<() => void>();
export function useShowSources(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(
    (fn) => (sourceListeners.add(fn), () => sourceListeners.delete(fn)),
    () => localStorage.getItem(SOURCES_KEY) === "on",
    () => false,
  );
  useEffect(() => { document.documentElement.toggleAttribute("data-sources", on); }, [on]);
  const set = useCallback((v: boolean) => {
    if (v) localStorage.setItem(SOURCES_KEY, "on");
    else localStorage.removeItem(SOURCES_KEY);
    sourceListeners.forEach((fn) => fn());
  }, []);
  return [on, set];
}

// ---- where the rep is ----
export interface Here { lat: number; lng: number; live: boolean; label: string }
const FALLBACK: Here = { ...DEFAULT_REP_LOCATION, live: false };
export function useHere(): Here {
  const [here, setHere] = useState<Here>(FALLBACK);
  useEffect(() => {
    if (!("geolocation" in navigator)) return;
    const id = navigator.geolocation.watchPosition(
      (p) => {
        const at = { lat: p.coords.latitude, lng: p.coords.longitude };
        if (metresBetween(at, DEFAULT_REP_LOCATION) <= MAX_LIVE_LOCATION_DISTANCE_M) setHere({ ...at, live: true, label: "You" });
        else setHere({ ...FALLBACK, label: `${DEFAULT_REP_LOCATION.label} (you're too far from StuyTown)` });
      },
      () => setHere(FALLBACK),
      { enableHighAccuracy: true, maximumAge: 30_000, timeout: 15_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);
  return here;
}

// ---- claims ----
export interface Spot { lat: number; lng: number }
/** `at`: where the rep last was, sent with each claim and touch. */
export interface Claim { venueId: string; rep: Rep; claimedAt: string; lastActiveAt: string; at?: Spot }
type ClaimEvent =
  | { type: "snapshot"; claims: Claim[] }
  | { type: "claimed" | "touched"; claim: Claim }
  | { type: "released"; venueId: string };

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`/backend${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data?.error?.message ?? `Request failed (${res.status})`), { claim: data?.claim as Claim | undefined });
  return data as T;
}
const spot = (at?: Spot) => (at ? { lat: at.lat, lng: at.lng } : undefined);
export const claimVenue = (venueId: string, rep: Rep, at?: Spot) => post<Claim>(`/reps/claims/${venueId}`, { rep, at: spot(at) });
export const touchVenue = (venueId: string, rep: Rep, at?: Spot) => post<Claim>(`/reps/claims/${venueId}/touch`, { rep, at: spot(at) });
export const releaseVenue = (venueId: string, rep: Rep, reason: "ended" | "released") => post<{ released: boolean }>(`/reps/claims/${venueId}/release`, { rep, reason });

/** Every rep's claims, kept current over server-sent events. `connected` is false while reconnecting. */
export function useClaims() {
  const [claims, setClaims] = useState<Map<string, Claim>>(new Map());
  const [connected, setConnected] = useState(false);
  // True once the server's full list has arrived, so nothing acts on an empty one.
  const [synced, setSynced] = useState(false);
  useEffect(() => {
    const es = new EventSource("/backend/reps/claims/stream");
    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);
    es.onmessage = (m) => {
      const e = JSON.parse(m.data) as ClaimEvent;
      setConnected(true);
      if (e.type === "snapshot") setSynced(true);
      setClaims((prev) => {
        if (e.type === "snapshot") return new Map(e.claims.map((c) => [c.venueId, c]));
        const next = new Map(prev);
        if (e.type === "released") next.delete(e.venueId);
        else next.set(e.claim.venueId, e.claim);
        return next;
      });
    };
    return () => es.close();
  }, []);
  return { claims, connected, synced };
}

/** Keeps this rep's claim alive while a screen for it is open (the server drops it after 45 idle minutes). */
export function useKeepClaim(venueId: string, rep: Rep | null) {
  useEffect(() => {
    if (!rep) return;
    touchVenue(venueId, rep).catch(() => {});
    const t = setInterval(() => touchVenue(venueId, rep).catch(() => {}), 5 * 60_000);
    return () => clearInterval(t);
  }, [venueId, rep]);
}

/** Demo only: has the other reps claim a venue each, standing a short walk from it, so the map shows what that looks like. */
export async function seedOtherClaims(me: Rep, venues: Array<{ id: string } & Spot>, claims: Map<string, Claim>) {
  if ([...claims.values()].some((c) => c.rep.id !== me.id)) return;
  const others = REPS.filter((r) => r.id !== me.id);
  const free = venues.filter((v) => !claims.has(v.id)).slice(0, Math.min(SEEDED_OTHER_CLAIMS, others.length));
  await Promise.all(free.map((v, i) => {
    const angle = 0.9 + i * 2.3, metres = 180 + i * 60; // a few minutes' walk away
    const at = { lat: v.lat + (metres * Math.sin(angle)) / 111_320, lng: v.lng + (metres * Math.cos(angle)) / (111_320 * Math.cos((v.lat * Math.PI) / 180)) };
    return claimVenue(v.id, others[i], at).catch(() => {});
  }));
}

// ---- live Bilt data ----
export interface Live<T> { tool: string; fetchedAt: string; cached: boolean; data: T }
export interface Partner { name: string; catalogId: string; description: string; neighborhood?: string; street?: string; distanceMiles: number; offers: string[]; earnsPoints: boolean }
export interface Slot { time: string; date: string; platform: string }
export type Loaded<T> = { state: "loading" } | { state: "ok"; value: Live<T> } | { state: "failed"; message: string };

function useLive<T>(path: string | null): Loaded<T> {
  const [got, setGot] = useState<{ path: string; value: Loaded<T> } | null>(null);
  useEffect(() => {
    if (!path) return;
    let on = true;
    fetch(`/backend${path}`)
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d?.error?.message ?? `Bilt request failed (${r.status})`);
        return d as Live<T>;
      })
      .then((value) => on && setGot({ path, value: { state: "ok", value } }))
      .catch((e: Error) => on && setGot({ path, value: { state: "failed", message: e.message } }));
    return () => { on = false; };
  }, [path]);
  return got && got.path === path ? got.value : { state: "loading" };
}

/** Bilt restaurants near a point (live), optionally of one cuisine. */
export const usePartners = (p: { lat: number; lng: number } | null, cuisine = "", miles = 0.6) =>
  useLive<Partner[]>(p ? `/live/partners?lat=${p.lat.toFixed(4)}&lng=${p.lng.toFixed(4)}&miles=${miles}&cuisine=${encodeURIComponent(cuisine)}` : null);

/** Open tables tonight at one Bilt restaurant (live). */
export const useAvailability = (catalogId: string | null) =>
  useLive<Slot[]>(catalogId ? `/live/availability/${catalogId}?date=${localDate()}` : null);

const localDate = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// ---- the clock (client only, so the server render never disagrees with the phone) ----
// The rep can set the hour by hand (saved on this phone) to demo another time of day; null means the real clock.
const HOUR_KEY = "rep-tool:hour";
const hourListeners = new Set<() => void>();
export function useHourOverride(): [number | null, (h: number | null) => void] {
  const saved = useSyncExternalStore(
    (fn) => (hourListeners.add(fn), () => hourListeners.delete(fn)),
    () => localStorage.getItem(HOUR_KEY),
    () => null,
  );
  const set = useCallback((h: number | null) => {
    if (h === null) localStorage.removeItem(HOUR_KEY);
    else localStorage.setItem(HOUR_KEY, String(h));
    hourListeners.forEach((fn) => fn());
  }, []);
  const n = saved === null ? NaN : Number(saved);
  return [Number.isInteger(n) && n >= 0 && n < 24 ? n : null, set];
}

export function useHour(): number | null {
  const [override] = useHourOverride();
  const [h, setH] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setH(currentHour());
    tick();
    const t = setInterval(tick, 60_000);
    return () => clearInterval(t);
  }, []);
  return h === null ? null : override ?? h;
}
