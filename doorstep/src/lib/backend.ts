"use client";
// Client for the backend (the eeghack server). next.config.ts forwards /backend/* to its /api/*.
// Nothing here falls back to made-up data: a call that fails returns its error for the screen to show.
import { useEffect, useState } from "react";

/** One part of the research: where it came from, whether the call worked, and what came back. */
export interface ResearchCheck { part: "listing" | "busy_hours" | "reviews" | "menu" | "summary"; source: string; ok: boolean; detail: string }

export interface Research {
  status: "not_started" | "pending" | "ready" | "failed";
  error?: string;
  finishedAt?: string;
  profile?: { rating?: number; reviewCount?: number; summary?: string; priceRange?: string; phone?: string; website?: string };
  busyness?: {
    byDay: { day: string; hours: { hour: number; pct: number }[] }[];
    peak: { day: string; hour: number };
    quietWindows: { days: string; startHour: number; endHour: number; averagePct: number }[];
  };
  reviews?: { sampled: number; positiveShare: number; highlights: { text: string; rating: number }[] };
  menu?: { itemCount: number; medianPriceCents: number; sourceUrl: string };
  summary?: { headline: string; points: string[] };
  checks?: ResearchCheck[];
}

export interface Menu {
  /** The restaurant's own items and prices. Empty when no menu could be read; `problem` then says why. */
  items: { name: string; price: number }[];
  source: string;
  sourceUrl?: string;
  problem?: string;
  checkout: "bilt_checkout_staging" | "not_configured";
}

export interface BiltCheck { checkedAt: string; source: string; found: boolean; earnsPoints?: boolean; biltUrl?: string }

export interface ServiceStatus { configured: boolean; missing?: string; lastCall: { ok: boolean; at: string; error?: string } | null }
export interface Status {
  venueList: { source: string; fetchedAt: string; count: number };
  biltStatus: { source: string; checkedAt: string };
  services: Record<"string" | "claude" | "biltMcp" | "biltCheckout", ServiceStatus>;
}

const DOWN = "The backend is not reachable (is it running on port 8790?).";
const api = async (path: string, init?: RequestInit) => {
  const r = await fetch(`/backend${path}`, { cache: "no-store", ...init }).catch(() => { throw new Error(DOWN); });
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new Error(data?.error?.message ?? DOWN);
  return data;
};

/** Loads `path` once (again whenever `key` changes) and returns the data or the error, never a stand-in. */
function useLoad<T>(path: string, key: unknown = null) {
  const [state, setState] = useState<{ data: T | null; error: string }>({ data: null, error: "" });
  useEffect(() => {
    let live = true;
    api(path).then((data) => live && setState({ data, error: "" }), (e: Error) => live && setState({ data: null, error: e.message }));
    return () => { live = false; };
  }, [path, key]);
  return state;
}

/** Starts research on a restaurant (reviews, busy times, menu). Safe to call twice. */
export const startResearch = (id: string): Promise<Research> => api(`/venues/${id}/research`, { method: "POST", body: "{}" });

/** Research on one restaurant, polled until it is ready. `start` kicks it off if nobody has yet. */
export function useResearch(id: string, start = false) {
  const [state, setState] = useState<{ research: Research | null; error: string }>({ research: null, error: "" });
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    let asked = false;
    const tick = async () => {
      try {
        let r: Research = await api(`/venues/${id}/research`);
        if (r.status === "not_started" && start && !asked) {
          asked = true;
          r = await startResearch(id);
        }
        if (!live) return;
        setState({ research: r, error: "" });
        if (r.status === "pending") timer = setTimeout(tick, 3000);
      } catch (e) {
        if (!live) return;
        setState((old) => ({ ...old, error: (e as Error).message }));
        timer = setTimeout(tick, 5000);
      }
    };
    tick();
    return () => { live = false; clearTimeout(timer); };
  }, [id, start]);
  return state;
}

/** The restaurant's menu for ordering. Pass something that changes when research finishes to load it again. */
export const useMenu = (id: string, key?: unknown) => useLoad<Menu>(`/doorstep/menu/${id}`, key);

/** A live lookup of this restaurant on Bilt, through the Bilt Member MCP. */
export const useBiltCheck = (id: string) => useLoad<BiltCheck>(`/venues/${id}/bilt-check`);

/** Where the data comes from and whether each outside service is working, refreshed every few seconds. */
export function useStatus() {
  const [state, setState] = useState<{ status: Status | null; error: string }>({ status: null, error: "" });
  useEffect(() => {
    let live = true;
    const tick = () => api("/status").then((status) => live && setState({ status, error: "" }), (e: Error) => live && setState({ status: null, error: e.message }));
    tick();
    const t = setInterval(tick, 5000);
    return () => { live = false; clearInterval(t); };
  }, []);
  return state;
}

/** Places a member order. The server prices it and returns the Bilt Checkout page to pay on. */
export const placeOrder = (venueId: string, items: { name: string; quantity: number }[]): Promise<{ status: string; checkoutUrl: string }> =>
  api("/doorstep/orders", { method: "POST", body: JSON.stringify({ venueId, items, returnOrigin: window.location.origin }) });

/** After returning from Bilt Checkout: asks the server to confirm the payment with Bilt. */
export const confirmOrder = (orderId: string): Promise<{ status: string }> => api(`/doorstep/orders/${orderId}`);

export const hourLabel = (h: number) => `${h % 12 || 12}${h % 24 < 12 ? "am" : "pm"}`;
export const ago = (iso: string) => {
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  return s < 60 ? "just now" : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

// ── Field sales: visit log and pipeline overview ─────────────────────────────
export type VisitOutcome = "not_in" | "not_interested" | "follow_up" | "pitched";
export type VisitObjection = "hardware" | "discounting" | "cost" | "member_demand" | "timing" | "other";
export interface Visit { id: string; venueId: string; at: string; outcome: VisitOutcome; objections: VisitObjection[]; note?: string }
export type Health = { state: "no_orders" | "quiet" | "active"; days?: number };
export interface VenueOverview {
  stage: "pitched" | "opened" | "accepted" | "ordered" | "graduated";
  /** False until the owner has opened the report: the stage is then only the default. */
  started: boolean;
  reachedAt: Partial<Record<VenueOverview["stage"], string>>;
  visits: number;
  lastVisit?: Visit;
  orders: { count: number; total: number; lastAt?: string };
  research: Research["status"];
  health?: Health;
}
export interface Overview {
  generatedAt: string;
  venues: Record<string, VenueOverview>;
  totals: {
    visits: number;
    venuesVisited: number;
    outcomes: Record<VisitOutcome, number>;
    objections: Record<VisitObjection, number>;
    funnel: Record<VenueOverview["stage"], number>;
    orders: number;
  };
}

/** Logs what happened on a visit. */
export const logVisit = (venueId: string, visit: { outcome: VisitOutcome; objections: VisitObjection[]; note?: string }): Promise<Visit> =>
  api(`/doorstep/visits/${venueId}`, { method: "POST", body: JSON.stringify(visit) });

/** This restaurant's logged visits, newest first. Pass a key that changes to load them again. */
export const useVisits = (venueId: string, key?: unknown) => useLoad<{ visits: Visit[] }>(`/doorstep/visits/${venueId}`, key);

/** Every restaurant's pipeline state, visits, orders and account health, refreshed every few seconds. */
export function useOverview() {
  const [state, setState] = useState<{ data: Overview | null; error: string }>({ data: null, error: "" });
  useEffect(() => {
    let live = true;
    const tick = () => api("/doorstep/overview").then((data) => live && setState({ data, error: "" }), (e: Error) => live && setState((s) => ({ ...s, error: e.message })));
    tick();
    const t = setInterval(tick, 5000);
    return () => { live = false; clearInterval(t); };
  }, []);
  return state;
}
