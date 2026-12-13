"use client";
// The rep tool's venues: every real lead from the backend (restaurants near StuyTown not on Bilt),
// plus the restaurants already on Bilt. Loaded once per page load and shared by every screen.
import { useSyncExternalStore } from "react";
import { api, type Leads } from "@/lib/backend";
import { tasteOf, toVenue, type BiltSpot, type Venue } from "@/mock/data";

export type VenueList =
  | { state: "loading" }
  | { state: "failed"; message: string }
  | { state: "ok"; venues: Venue[]; onBilt: BiltSpot[]; area: string };

const LOADING: VenueList = { state: "loading" };
let current: VenueList = LOADING;
let started = false;
const listeners = new Set<() => void>();
const set = (v: VenueList) => { current = v; listeners.forEach((fn) => fn()); };

const slug = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function load() {
  if (started) return;
  started = true;
  api<Leads>("/leads?all=1").then(
    (l) => set({
      state: "ok",
      area: l.area.name,
      venues: l.leads.map(toVenue),
      onBilt: l.onBilt.map((b) => ({ id: `bilt-${slug(b.name)}`, name: b.name, category: b.category, cuisine: tasteOf(b.category), lat: b.location.lat, lng: b.location.lng, bilt: b.earnsPoints ? "earns" : "bookable" })),
    }),
    (e: Error) => { started = false; set({ state: "failed", message: e.message }); },
  );
}

export function useVenues(): VenueList {
  return useSyncExternalStore(
    (fn) => { listeners.add(fn); load(); return () => listeners.delete(fn); },
    () => current,
    () => LOADING,
  );
}

/** One venue and the restaurants on Bilt, once the list has loaded. */
export function useVenue(id: string): { state: "loading" } | { state: "failed"; message: string } | { state: "missing" } | { state: "ok"; venue: Venue; onBilt: BiltSpot[] } {
  const list = useVenues();
  if (list.state !== "ok") return list;
  const venue = list.venues.find((v) => v.id === id);
  return venue ? { state: "ok", venue, onBilt: list.onBilt } : { state: "missing" };
}
