"use client";
import "maplibre-gl/dist/maplibre-gl.css";
import type * as MapLibre from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import type { LatLng, Leads } from "@/lib/backend";

/** A near-white street map with no key or account. The street data is OpenStreetMap's; the drawing is not. */
const STYLE = "https://tiles.openfreemap.org/styles/positron";
/** Layers of that style a rep has no use for. What is left: land, water, parks, streets and street names. */
const HIDDEN = /^(building|railway|aeroway|boundary|landuse|landcover|road_area_pier|road_pier|highway_path|highway-name-path|highway-shield|road_shield|airport|label_|waterway_line_label|water_name)/;

/** How a restaurant already on Bilt is named in the map's selection. */
export const biltKey = (name: string) => `bilt:${name}`;

/** Only this many pins show until the rep zooms in, so the best leads are not buried. */
export const TOP = 10;
const ALL_PINS_ZOOM = 15.6;
/** How the opening view is framed: clear of the panel at the top and the legend at the bottom. */
const FRAME = { padding: { top: 150, bottom: 96, left: 48, right: 48 }, maxZoom: 16.5 };
const PIN_STATE: Record<string, string> = { ready: "pin-done", shown: "pin-done", opened: "pin-done", interested: "pin-won", failed: "pin-bad", thin: "pin-bad" };

/**
 * The area as a map. Numbered pins are the leads (the number is the rank; the top five are larger),
 * faint teal dots are restaurants already on Bilt, and the blue dot is the phone's own location.
 */
export function LeadMap({ data, me, selected, onSelect, onZoomed }: { data: Leads; me: LatLng | null; selected: string | null; onSelect: (id: string | null) => void; onZoomed: (zoomedIn: boolean) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const ctx = useRef<{ gl: typeof MapLibre; map: MapLibre.Map; marks: Map<string, { el: HTMLElement; marker: MapLibre.Marker }>; you: MapLibre.Marker | null } | null>(null);
  // Counts the maps built. Going to another page and back keeps this component's state but tears the
  // map down and builds a new one, so the pins must be redrawn for each map, not just the first.
  const [built, setBuilt] = useState(0);
  // Why the streets are missing, when they are. Pins without streets must never pass for a working map.
  const [problem, setProblem] = useState("");
  const handlers = useRef({ onSelect, onZoomed });
  useEffect(() => { handlers.current = { onSelect, onZoomed }; });

  // Open framed on the best leads, clear of the panels at the top and bottom.
  const frame = useRef(data.leads.slice(0, TOP).map((l) => l.location));
  useEffect(() => {
    let live = true;
    import("maplibre-gl").then((gl) => {
      if (!live || !el.current) return;
      // The map's background worker is served from public/ (copied there by `npm run map:worker`).
      gl.setWorkerUrl(new URL("/maplibre-gl-worker.mjs", window.location.origin).href); // absolute: the bundler rewrites relative ones
      const points = frame.current;
      const bounds = points.reduce((b, p) => b.extend([p.lng, p.lat]), new gl.LngLatBounds([points[0].lng, points[0].lat], [points[0].lng, points[0].lat]));
      const map = new gl.Map({
        container: el.current,
        style: STYLE,
        bounds,
        fitBoundsOptions: FRAME,
        attributionControl: { compact: true },
        dragRotate: false,
        pitchWithRotate: false,
      });
      map.touchZoomRotate.disableRotation();
      // The first framing can be measured before the page has its final size; frame again once loaded.
      map.once("load", () => { map.resize(); map.fitBounds(bounds, { ...FRAME, duration: 0 }); });
      map.on("style.load", () => {
        for (const layer of map.getStyle().layers) if (HIDDEN.test(layer.id)) map.setLayoutProperty(layer.id, "visibility", "none");
      });
      const zoomed = () => {
        const all = map.getZoom() >= ALL_PINS_ZOOM;
        el.current?.toggleAttribute("data-all-pins", all);
        handlers.current.onZoomed(all);
      };
      map.on("error", (e) => setProblem(e.error?.message || "The street map reported an error."));
      const slow = window.setTimeout(() => setProblem((p) => p || "The street map has not loaded after 10 seconds (OpenFreeMap)."), 10_000);
      map.once("idle", () => { window.clearTimeout(slow); setProblem(""); });
      map.on("remove", () => window.clearTimeout(slow));
      map.on("zoom", zoomed);
      map.on("click", () => handlers.current.onSelect(null));
      ctx.current = { gl, map, marks: new Map(), you: null };
      zoomed();
      setBuilt((n) => n + 1);
    });
    return () => { live = false; ctx.current?.map.remove(); ctx.current = null; };
  }, []);

  // Update only when something a mark shows has changed, not on every poll. Marks are kept and
  // changed in place (never rebuilt), so selecting one or finishing its research animates.
  // A restaurant on Bilt is selected as "bilt:<name>", so one selection covers both kinds of mark.
  const drawn = JSON.stringify([data.leads.map((l) => [l.id, l.rank, l.status]), data.onBilt.map((v) => v.name), selected]);
  useEffect(() => {
    const c = ctx.current;
    if (!c) return;
    const first = c.marks.size === 0;
    const seen = new Set<string>();
    /** The mark for `key`, made on first sight. The visible part is the inner span: the library positions the outer element with a transform of its own. */
    const mark = (key: string, at: LatLng, className: string, label: string) => {
      seen.add(key);
      let m = c.marks.get(key);
      if (!m) {
        const el = document.createElement("button");
        el.type = "button";
        el.className = className;
        el.append(document.createElement("span"));
        el.addEventListener("click", (e) => { e.stopPropagation(); handlers.current.onSelect(key); });
        m = { el, marker: new c.gl.Marker({ element: el }).setLngLat([at.lng, at.lat]).addTo(c.map) };
        c.marks.set(key, m);
      }
      m.el.setAttribute("aria-label", label);
      return m;
    };

    for (const v of data.onBilt) {
      const key = biltKey(v.name);
      const m = mark(key, v.location, "dot-bilt", `${v.name}, on Bilt`);
      m.el.classList.toggle("dot-bilt-selected", key === selected);
      m.marker.setOpacity(key === selected ? "1" : "0.4");
    }
    for (const lead of data.leads) {
      const m = mark(lead.id, lead.location, "pin", `${lead.rank}. ${lead.name}`);
      // On the first draw the pins arrive best first, one after another.
      if (first) m.el.style.setProperty("--delay", `${Math.min(lead.rank - 1, TOP) * 35}ms`);
      // A pin past the top ten waits for a closer zoom, unless it is selected or already researched.
      const always = lead.rank <= TOP || lead.id === selected || lead.status !== "new";
      const on: Record<string, boolean> = { "pin-top": lead.rank <= 5, "pin-rest": !always, "pin-selected": lead.id === selected };
      for (const state of new Set(Object.values(PIN_STATE))) on[state] = PIN_STATE[lead.status] === state;
      for (const [name, yes] of Object.entries(on)) m.el.classList.toggle(name, yes);
      m.el.firstElementChild!.textContent = String(lead.rank);
      // The best-ranked pin sits on top where pins overlap, and the selected one above all.
      m.el.style.zIndex = String(lead.id === selected ? 200 : 100 - lead.rank);
    }
    for (const [key, m] of c.marks) if (!seen.has(key)) { m.marker.remove(); c.marks.delete(key); }
    // `drawn` stands for everything read from `data` and `selected` above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [built, drawn]);

  // Glide the selected mark to the clear part of the map, above the card.
  useEffect(() => {
    const c = ctx.current;
    if (!c || !selected) return;
    const at = data.leads.find((l) => l.id === selected)?.location ?? data.onBilt.find((v) => biltKey(v.name) === selected)?.location;
    if (at) c.map.easeTo({ center: [at.lng, at.lat], offset: [0, -c.map.getContainer().clientHeight * 0.18], duration: 550 });
    // Only a new selection moves the map; a poll that returns the same data must not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [built, selected]);

  useEffect(() => {
    const c = ctx.current;
    if (!c) return;
    c.you?.remove();
    c.you = null;
    if (!me) return;
    const dot = document.createElement("div");
    dot.className = "dot-you";
    dot.title = "You";
    c.you = new c.gl.Marker({ element: dot }).setLngLat([me.lng, me.lat]).addTo(c.map);
  }, [built, me]);

  // The map library sets its own positioning on its element, so the sizing lives on a wrapper.
  return (
    <div className="absolute inset-0 z-0">
      <div ref={el} className="size-full" role="application" aria-label={`Map of ${data.area.name}`} />
      {problem && (
        <p role="alert" className="absolute left-1/2 top-1/2 z-10 w-72 -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white p-4 text-sm shadow-lg">
          <span className="block font-medium text-bad">Streets are not showing.</span>
          <span className="mt-1 block text-muted">{problem}</span>
          <button type="button" onClick={() => window.location.reload()} className="mt-3 underline underline-offset-4">Reload</button>
        </p>
      )}
    </div>
  );
}
