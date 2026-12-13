"use client";
import "maplibre-gl/dist/maplibre-gl.css";
import { Map as MapLibre, Marker, setWorkerUrl, type GeoJSONSource } from "maplibre-gl";
import { useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";

// Street map in the Doorstep palette (mint land, pale water, teal-grey buildings, white streets), no key needed. Map data © OpenStreetMap contributors, served by OpenFreeMap.
const STYLE = "https://tiles.openfreemap.org/styles/positron";
setWorkerUrl("/maplibre-gl-worker.mjs"); // copied into public/ by scripts/copy-map-worker.cjs

/** `visited`: the team has talked to it before (yellow). `declined`: the last visit was a no (grey). */
export type PinKind = "not-on-bilt" | "bookable" | "earns" | "taken" | "mine" | "visited" | "declined";
export interface Pin { id: string; lat: number; lng: number; kind: PinKind; label?: string }
/** Another rep working a venue: a dotted line from where they are to it. */
export interface Trail { id: string; from: { lat: number; lng: number }; to: { lat: number; lng: number }; initials: string; name: string }

/** A map of the rep's walk: their dot, a walking-radius ring and a pin per venue. */
export function RepMap({
  center, radiusM, pins, trails = [], selected, onSelect, zoom = 15.2, interactive = true, fitPins = false, className = "",
}: {
  center: { lat: number; lng: number; live?: boolean };
  radiusM?: number;
  pins: Pin[];
  trails?: Trail[];
  selected?: string | null;
  onSelect?: (id: string) => void;
  zoom?: number;
  interactive?: boolean;
  /** Frame every pin instead of the radius. */
  fitPins?: boolean;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibre | null>(null);
  const markers = useRef(new Map<string, { m: Marker; el: HTMLButtonElement }>());
  const me = useRef<Marker | null>(null);
  const reps = useRef(new Map<string, Marker>());
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const pick = useRef(onSelect);
  useEffect(() => { pick.current = onSelect; }, [onSelect]);

  useEffect(() => {
    if (!box.current) return;
    const m = new MapLibre({
      container: box.current, style: STYLE, center: [center.lng, center.lat], zoom, interactive,
      attributionControl: { compact: true }, fadeDuration: 0, pitchWithRotate: false, dragRotate: false,
    });
    map.current = m;
    m.on("load", () => {
      m.resize();
      paint(m);
      m.addSource("radius", { type: "geojson", data: circle(center, radiusM ?? 0) });
      m.addLayer({ id: "radius-fill", type: "fill", source: "radius", paint: { "fill-color": "#0d7268", "fill-opacity": 0.07 } });
      m.addLayer({ id: "radius-line", type: "line", source: "radius", paint: { "line-color": "#0d7268", "line-opacity": 0.55, "line-width": 1.5, "line-dasharray": [2, 2] } });
      m.addSource("trails", { type: "geojson", data: lines([]) });
      m.addLayer({ id: "trails", type: "line", source: "trails", layout: { "line-cap": "round" }, paint: { "line-color": "#c98a12", "line-width": 2.5, "line-dasharray": [0.1, 2] } });
      setLoaded(true);
      setFailed(false);
    });
    m.on("error", () => { if (!m.isStyleLoaded()) setFailed(true); });
    const el = document.createElement("div");
    el.className = "rep-you";
    me.current = new Marker({ element: el }).setLngLat([center.lng, center.lat]).addTo(m);
    const all = markers.current, others = reps.current;
    return () => { m.remove(); map.current = null; all.clear(); others.clear(); };
    // The map is made once; later props are applied by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The rep's dot and the walking radius follow the rep.
  useEffect(() => {
    me.current?.setLngLat([center.lng, center.lat]);
    me.current?.getElement().classList.toggle("is-live", Boolean(center.live));
    if (!loaded || !map.current) return;
    (map.current.getSource("radius") as GeoJSONSource | undefined)?.setData(circle(center, radiusM ?? 0));
  }, [center, radiusM, loaded]);

  // Frame the radius (or every pin) when it changes.
  useEffect(() => {
    const m = map.current;
    if (!m || !loaded) return;
    const pts = fitPins && pins.length ? pins.map((p) => [p.lng, p.lat] as [number, number]) : radiusM ? ringBounds(center, radiusM) : null;
    if (!pts) return;
    const lng = pts.map((p) => p[0]), lat = pts.map((p) => p[1]);
    m.resize();
    m.fitBounds([[Math.min(...lng), Math.min(...lat)], [Math.max(...lng), Math.max(...lat)]], { padding: 36, duration: reduce ? 0 : 900, maxZoom: 16.5 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [radiusM, loaded, fitPins, pins.length]);

  // Pins: added, updated and removed by id so they animate in once.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const keep = new Set(pins.map((p) => p.id));
    for (const [id, { m: mk }] of markers.current) if (!keep.has(id)) { mk.remove(); markers.current.delete(id); }
    pins.forEach((p, i) => {
      let entry = markers.current.get(p.id);
      if (!entry) {
        const el = document.createElement("button");
        el.type = "button";
        el.style.setProperty("--i", String(i));
        el.addEventListener("click", (e) => { e.stopPropagation(); pick.current?.(p.id); });
        entry = { m: new Marker({ element: el, anchor: "bottom" }).setLngLat([p.lng, p.lat]).addTo(m), el };
        markers.current.set(p.id, entry);
      }
      // Keep MapLibre's own marker classes; swap only ours.
      entry.el.classList.remove(...[...entry.el.classList].filter((c) => c.startsWith("rep-pin") || c === "is-selected"));
      entry.el.classList.add("rep-pin", `rep-pin--${p.kind}`);
      entry.el.classList.toggle("is-selected", p.id === selected);
      entry.el.setAttribute("aria-label", `${p.label ?? p.id}${p.kind === "visited" ? ", visited before" : p.kind === "declined" ? ", declined last visit" : ""}`);
      const html = `<span class="rep-pin__dot">${teardrop(p.kind)}</span>${p.kind === "taken" && p.label ? `<span class="rep-pin__tag">${escapeHtml(p.label)}</span>` : ""}`;
      // Rebuild only when the pin's content changes, so selecting a pin doesn't replay every pin's pop-in.
      if (entry.el.dataset.html !== html) { entry.el.innerHTML = html; entry.el.dataset.html = html; }
      entry.el.tabIndex = onSelect ? 0 : -1;
    });
    // While one pin is selected, everything else on the map greys out.
    const focus = Boolean(selected && pins.some((p) => p.id === selected));
    box.current?.classList.toggle("has-focus", focus);
    if (m.getLayer("trails")) m.setPaintProperty("trails", "line-opacity", focus ? 0.25 : 1);
  }, [pins, selected, onSelect]);

  // Other reps: a dot where each one is, and a dotted line to the venue they hold.
  useEffect(() => {
    const m = map.current;
    if (!m || !loaded) return;
    (m.getSource("trails") as GeoJSONSource | undefined)?.setData(lines(trails));
    const keep = new Set(trails.map((t) => t.id));
    for (const [id, mk] of reps.current) if (!keep.has(id)) { mk.remove(); reps.current.delete(id); }
    for (const t of trails) {
      let mk = reps.current.get(t.id);
      if (!mk) {
        const el = document.createElement("div");
        el.className = "rep-other";
        mk = new Marker({ element: el }).setLngLat([t.from.lng, t.from.lat]).addTo(m);
        reps.current.set(t.id, mk);
      }
      mk.setLngLat([t.from.lng, t.from.lat]);
      mk.getElement().textContent = t.initials;
      mk.getElement().setAttribute("aria-label", `${t.name}, heading to this venue`);
    }
  }, [trails, loaded]);

  // Pan to the selected pin.
  useEffect(() => {
    const p = pins.find((x) => x.id === selected);
    if (p && map.current && loaded) map.current.easeTo({ center: [p.lng, p.lat], duration: reduce ? 0 : 600 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, loaded]);

  return (
    <div className={`relative overflow-hidden ${className}`}>
      <div className="absolute inset-0"><div ref={box} className="h-full w-full" /></div>
      {failed && (
        <p role="alert" className="absolute inset-x-3 top-3 rounded-xl bg-[var(--miss)] px-3 py-2 text-sm text-white">
          The map could not load (OpenFreeMap). The list below still works.
        </p>
      )}
    </div>
  );
}

// Recolours the free street style to match the rep map Doorstep started with.
function paint(m: MapLibre) {
  const set = (id: string, key: Parameters<MapLibre["setPaintProperty"]>[1], value: string | number) => { try { m.setPaintProperty(id, key, value); } catch { /* this layer has no such property */ } };
  for (const layer of m.getStyle().layers) {
    const source = "source-layer" in layer ? String(layer["source-layer"]) : "";
    const water = source === "water" || source === "waterway";
    const green = source === "park" || source === "landcover" || source === "landuse";
    if (layer.type === "background") set(layer.id, "background-color", "#e9f1ee");
    else if (layer.type === "fill") {
      set(layer.id, "fill-color", water ? "#c9e6ee" : green ? "#cfe8da" : source === "building" ? "#c3d8d2" : source === "transportation" ? "#ffffff" : "#e9f1ee");
      if (source === "building") { set(layer.id, "fill-outline-color", "#b0c9c2"); set(layer.id, "fill-opacity", 1); }
    } else if (layer.type === "line") {
      if (water) set(layer.id, "line-color", "#c9e6ee");
      else if (source === "transportation") set(layer.id, "line-color", "#ffffff");
      else if (source === "boundary") set(layer.id, "line-opacity", 0);
      else if (source === "park") set(layer.id, "line-color", "#cfe8da");
    } else if (layer.type === "symbol") {
      set(layer.id, "text-color", "#5d6c6e");
      set(layer.id, "text-halo-color", "#ffffff");
      set(layer.id, "text-halo-width", 1.5);
    }
  }
}

/** A drop pin: a cross for a lead not yet on Bilt, a tick for one that earns, a dot otherwise. */
function teardrop(kind: PinKind) {
  const mark = kind === "not-on-bilt" ? '<path d="M-6 -23h12M0 -29v12" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/>'
    : kind === "earns" ? '<path d="M-7 -23l5 5l9-10" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>'
    : '<circle cy="-23" r="5" fill="#1f2123"/>';
  return `<svg viewBox="-20 -43 40 50" aria-hidden="true"><path d="M0 4C-5-4-17-10-17-23a17 17 0 1 1 34 0C17-10 5-4 0 4Z" fill="currentColor" stroke="#fff" stroke-width="3"/>${mark}</svg>`;
}

function lines(trails: Trail[]) {
  return {
    type: "FeatureCollection" as const,
    features: trails.map((t) => ({ type: "Feature" as const, properties: {}, geometry: { type: "LineString" as const, coordinates: [[t.from.lng, t.from.lat], [t.to.lng, t.to.lat]] } })),
  };
}

function circle(c: { lat: number; lng: number }, r: number) {
  const pts: [number, number][] = [];
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * 2 * Math.PI;
    pts.push([c.lng + (r * Math.cos(a)) / (111_320 * Math.cos((c.lat * Math.PI) / 180)), c.lat + (r * Math.sin(a)) / 111_320]);
  }
  return { type: "Feature" as const, properties: {}, geometry: { type: "Polygon" as const, coordinates: [pts] } };
}
const ringBounds = (c: { lat: number; lng: number }, r: number) => [circle(c, r).geometry.coordinates[0][0], circle(c, r).geometry.coordinates[0][32], circle(c, r).geometry.coordinates[0][16], circle(c, r).geometry.coordinates[0][48]];
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
