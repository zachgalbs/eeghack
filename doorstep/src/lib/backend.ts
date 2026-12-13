"use client";
// Client for the backend (the eeghack server). next.config.ts forwards /backend/* to its /api/*.
// Nothing here falls back to made-up data: a call that fails returns its error for the screen to show.
// The shapes mirror src/types.ts at the repository root.
import { useEffect, useState } from "react";

export type LeadStatus = "new" | "researching" | "failed" | "thin" | "ready" | "shown" | "opened" | "interested";

export interface LatLng { lat: number; lng: number }
export interface Signal { key: string; label: string; points: number; max: number; fact: string }
/** Public records for one restaurant. `health` and `liquor` are present only when the city or state has a matching record. */
export interface CityFacts {
  homes: { units: number; buildings: number; largest: { address: string; units: number }[] };
  health?: { name: string; grade?: "A" | "B" | "C"; gradedOn?: string; lastInspectedOn: string; criticalViolations: number; firstInspectedOn: string; cuisine?: string };
  liquor?: { type: string; holder: string; since?: string; expires?: string };
}
export type Priority = "high" | "medium" | "low";
export interface Lead {
  id: string; name: string; category: string; address: string; location: LatLng;
  rating?: number; reviews?: number;
  rank: number; score: number; priority: Priority; signals: Signal[]; reason: string; status: LeadStatus;
  phone?: string; website?: string; city?: CityFacts;
}
export interface BiltVenue { name: string; category: string; location: LatLng; earnsPoints: boolean; offers: string[]; description?: string; biltUrl?: string }
export interface LiveCheck { checked: number; total: number; removed: string[]; failed: string[]; error?: string }
export interface Leads {
  area: { name: string; center: LatLng; radiusMeters: number; bounds: { south: number; north: number; west: number; east: number } };
  leads: Lead[];
  onBilt: BiltVenue[];
  liveCheck: LiveCheck;
}

/** One part of the research: where it came from, whether the call worked, and what came back. */
export interface Check { part: "listing" | "busy_hours" | "reviews" | "menu" | "bilt" | "summary"; source: string; ok: boolean; detail: string }

export interface Neighbor { name: string; category: string; earnsPoints: boolean; walkMinutes: number }

/** One real call made during research. The backend updates these while research runs. */
export interface Step {
  key: "listing" | "bilt" | "reviews" | "menu" | "summary";
  state: "waiting" | "running" | "done" | "failed" | "skipped";
  startedAt?: string;
  finishedAt?: string;
  /** What the call is doing, what came back, or exactly why nothing did. */
  detail?: string;
}

export interface Hours { day: string; ranges: string[] }
export interface Review { text: string; rating: number; publishedAt?: string }
export interface MenuItem { name: string; priceCents: number; section?: string }
/** An ordering or booking system the restaurant already uses. `biltPartner` marks the ones Bilt has announced as partners. */
export interface System { kind: "order" | "reserve"; provider: string; url: string; biltPartner?: boolean; foundOn?: string }

export interface Research {
  error?: string;
  startedAt?: string;
  finishedAt?: string;
  profile?: {
    rating?: number; reviewCount?: number; priceRange?: string; summary?: string; description?: string;
    ratingBreakdown?: [number, number, number, number, number];
    phone?: string; website?: string; mapsUrl?: string;
    hours?: Hours[]; otherHours?: { name: string; hours: Hours[] }[];
    categories?: string[]; visitDuration?: string; locatedIn?: string;
  };
  systems?: System[];
  busyness?: {
    byDay: { day: string; hours: { hour: number; pct: number }[] }[];
    peak: { day: string; hour: number };
    quietWindows: { days: string; startHour: number; endHour: number }[];
  };
  reviews?: { sampled: number; positiveShare: number; highlights: Review[]; complaints?: Review[]; topics: { topic: string; mentions: number }[]; all?: Review[] };
  menu?: { medianPriceCents: number; minPriceCents: number; maxPriceCents: number; itemCount: number; sections?: { name: string; count: number }[]; sampleItems: MenuItem[]; items?: MenuItem[]; sourceUrl: string };
  summary?: { headline: string; points: string[]; caution?: string };
  bilt?: { found: boolean; name?: string };
  checks?: Check[];
  steps?: Step[];
}

export interface LeadDetail extends Lead {
  research: Research;
  missing: string[];
  neighbors: Neighbor[];
  contact?: { name: string; phone: string; at: string };
}

export interface OwnerPitch {
  id: string;
  name: string;
  headline: string;
  reputation?: { rating: number; reviewCount: number; quote?: string };
  quiet?: { hours: { hour: number; pct: number }[]; window: { days: "Weekdays" | "Weekends"; startHour: number; endHour: number } };
  neighbors: Neighbor[];
  homesNearby?: number;
  checks: Check[];
  gatheredAt?: string;
  interested: boolean;
}

export interface ServiceStatus { configured: boolean; missing?: string; lastCall: { ok: boolean; at: string; error?: string } | null }
export interface Status {
  venueList: { source: string; fetchedAt: string; count: number };
  biltStatus: { source: string; checkedAt: string };
  city: { fetchedAt: string; venues: number; matched: { homes: number; health: number; liquor: number }; homesRadiusMeters: number } | null;
  coverage: { venues: number; website: number; phone: number; rating: number; researched: number; busyHours: number; reviews: number; menu: number; systems: number; biltPartnerSystem: number };
  services: Record<"string" | "claude" | "biltMcp", ServiceStatus>;
}

const DOWN = "The backend is not reachable (is it running on port 8790?).";

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`/backend${path}`, { cache: "no-store", ...init }).catch(() => { throw new Error(DOWN); });
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new Error(data?.error?.message ?? DOWN);
  return data as T;
}

const post = (path: string, body: unknown = {}) => api<{ status: LeadStatus }>(path, { method: "POST", body: JSON.stringify(body) });

/** Loads `path` and keeps it fresh every `everyMs`. Returns the data or the error, never a stand-in. */
export function useLive<T>(path: string, everyMs = 2500) {
  const [state, setState] = useState<{ data: T | null; error: string }>({ data: null, error: "" });
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () =>
      api<T>(path)
        .then((data) => live && setState({ data, error: "" }), (e: Error) => live && setState({ data: null, error: e.message }))
        .finally(() => { if (live) timer = setTimeout(tick, everyMs); });
    tick();
    return () => { live = false; clearTimeout(timer); };
  }, [path, everyMs, nonce]);
  return { ...state, refresh: () => setNonce((n) => n + 1) };
}

export const startResearch = (id: string, refresh = false) => post(`/leads/${id}/research`, { refresh });
export const setStage = (id: string, stage: "shown" | "opened") => post(`/leads/${id}/stage`, { stage });
export const sendInterest = (id: string, name: string, phone: string) => post(`/leads/${id}/interest`, { name, phone });
export const resetPitch = (id: string) => api<{ status: LeadStatus }>(`/leads/${id}`, { method: "DELETE" });

export const hourLabel = (h: number) => `${h % 12 || 12}${h % 24 < 12 ? "am" : "pm"}`;
/** "2026-06-10" -> "Jun 2026". */
export const monthYear = (day: string) => new Date(`${day.slice(0, 10)}T12:00:00`).toLocaleString("en-US", { month: "short", year: "numeric" });
export const count = (n: number) => n.toLocaleString("en-US");
export const usd = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;
export const host = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "").replace(/[/?#].*$/, "");
export const dateTime = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** Straight-line distance in metres. */
export function metersBetween(a: LatLng, b: LatLng) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}
