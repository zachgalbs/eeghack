"use client";
import "maplibre-gl/dist/maplibre-gl.css";
import type * as MapLibre from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import type { LatLng, Leads } from "@/lib/backend";

/** A pale street map with no key or account. The street data is OpenStreetMap's; the drawing is not. */
const STYLE = "https://tiles.openfreemap.org/styles/positron";
/** Layers of that style a rep has no use for. What is left: land, water, parks, streets and street names. */
const HIDDEN = /^(building|railway|aeroway|boundary|landuse|landcover|road_area_pier|road_pier|highway_path|highway-name-path|highway-shield|road_shield|airport|label_|waterway_line_label|water_name)/;

/**
 * That style, re-inked to sit with the rest of the app: warm paper for land, white streets with an
 * edge, green parks, and street names in dark ink with a white halo so they stay readable in daylight.
 */
const TINT: [layer: string, property: Parameters<MapLibre.Map["setPaintProperty"]>[1], value: string | number][] = [
  ["background", "background-color", "#eeecdf"],
  ["park", "fill-color", "#cfe3bd"],
  ["water", "fill-color", "#b5d2d6"],
  ["highway_minor", "line-color", "#ffffff"],
  ["highway_major_casing", "line-color", "#c9c6b0"],
  ["highway_major_inner", "line-color", "#ffffff"],
  ["highway_major_subtle", "line-color", "#d9d6c2"],
  ["highway_motorway_casing", "line-color", "#c9c6b0"],
  ["highway-name-minor", "text-color", "#33453a"],
  ["highway-name-minor", "text-halo-color", "#ffffff"],
  ["highway-name-minor", "text-halo-width", 1.5],
  ["highway-name-major", "text-color", "#1f3328"],
  ["highway-name-major", "text-halo-color", "#ffffff"],
  ["highway-name-major", "text-halo-width", 1.5],
];

/** How a restaurant already on Bilt is named in the map's selection. */
export const biltKey = (name: string) => `bilt:${name}`;

/** The opening view: a few blocks around the rep. */
const OPENING_ZOOM = 15.3;
/**
 * Every restaurant is always on the map as a small dot. The ones in view are also drawn as full
 * pins with names, best first, as far as the zoom allows: high priority at any zoom, medium from
 * MEDIUM_ZOOM, low from LOW_ZOOM. Never more than MAX_PINS at once, so a phone stays smooth.
 */
const MEDIUM_ZOOM = 15.2;
const LOW_ZOOM = 16.3;
const FAR_ZOOM = 14.5;
const MAX_PINS = { far: 30, near: 120 };
const DOTS = "dots";
type Mark = { el: HTMLElement; marker: MapLibre.Marker; name?: HTMLElement; order: number; size?: [number, number] };
type Dots = { type: "FeatureCollection"; features: Array<{ type: "Feature"; geometry: { type: "Point"; coordinates: [number, number] }; properties: { key: string; kind: string; state: string } }> };
type Ctx = { gl: typeof MapLibre; map: MapLibre.Map; marks: Map<string, Mark>; you: MapLibre.Marker | null; dots: Dots; styled: boolean };

/** Hand the dots to the map, once its style is ready to take them. */
function syncDots(c: Ctx) {
  if (!c.styled) return;
  const source = c.map.getSource(DOTS) as MapLibre.GeoJSONSource | undefined;
  if (source) return void source.setData(c.dots);
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(`--color-${name}`).trim();
  const ink = v("ink"), accent = v("accent"), bad = v("bad"), mark = v("mark"), sheet = v("sheet"), faint = v("faint");
  const bilt: MapLibre.ExpressionSpecification = ["==", ["get", "kind"], "bilt"];
  c.map.addSource(DOTS, { type: "geojson", data: c.dots });
  c.map.addLayer({
    id: DOTS, type: "circle", source: DOTS,
    paint: {
      "circle-radius": ["match", ["get", "kind"], "high", 5.5, "medium", 4, "low", 3.2, 4],
      // Researched is marigold with an ink edge at every priority; failed is red; the rest say only how much the visit is worth.
      "circle-color": ["match", ["get", "state"], "done", mark, "bad", bad, ["match", ["get", "kind"], "high", ink, "medium", sheet, "bilt", accent, faint]],
      "circle-stroke-color": ["case", ["any", ["==", ["get", "state"], "done"], ["all", ["==", ["get", "kind"], "medium"], ["==", ["get", "state"], ""]]], ink, sheet],
      "circle-stroke-width": ["case", bilt, 0, ["any", ["==", ["get", "state"], "done"], ["==", ["get", "kind"], "medium"]], 1.5, 1],
      "circle-opacity": ["case", bilt, 0.5, 1],
    },
  });
}

/**
 * Show a restaurant's name only where it fits. Names are placed best lead first (the selected one
 * before all), each under its pin or beside it, and one that would cover a pin or a name already placed is left out.
 */
function declutter(c: Ctx) {
  const leads = [...c.marks.values()].filter((m) => m.name);
  const pins = [...leads].sort((a, b) => a.order - b.order);
  const face = (m: Mark) => (m.el.firstElementChild as HTMLElement).offsetWidth / 2;
  const at = new Map(leads.map((m) => [m, c.map.project(m.marker.getLngLat())]));
  // [left, top, right, bottom] of everything a name must keep clear of: first every pin, then each name placed.
  const taken = leads.map((m) => { const p = at.get(m)!, r = face(m) + 2; return [p.x - r, p.y - r, p.x + r, p.y + r]; });
  for (const m of pins) {
    m.size ??= [m.name!.offsetWidth, m.name!.offsetHeight];
    const p = at.get(m)!, r = face(m), [w, h] = m.size;
    // Under the pin if it fits there, else to its right, its left, or above it.
    const spots: [string, number, number][] = [["", p.x - w / 2, p.y + r + 3], ["pin-east", p.x + r + 6, p.y - h / 2], ["pin-west", p.x - r - 6 - w, p.y - h / 2], ["pin-north", p.x - w / 2, p.y - r - 3 - h]];
    const fit = spots.find(([, x, y]) => !taken.some((t) => x - 3 < t[2] && x + w + 3 > t[0] && y - 1 < t[3] && y + h + 1 > t[1]));
    m.el.classList.toggle("pin-quiet", !fit);
    for (const side of ["pin-east", "pin-west", "pin-north"]) m.el.classList.toggle(side, fit?.[0] === side);
    if (fit) taken.push([fit[1] - 3, fit[2] - 1, fit[1] + w + 3, fit[2] + h + 1]);
  }
}

const PIN_STATE: Record<string, string> = { ready: "pin-done", shown: "pin-done", opened: "pin-done", interested: "pin-done", failed: "pin-bad", thin: "pin-bad" };

/**
 * The area as a map, drawn the way a maps app draws places: each lead is a mark with its name by
 * it, and the mark says how much the visit is worth (high: a large solid pin; medium: a smaller
 * outlined one; low: a small dot; the number in a pin is the rank; marigold: researched; red with a flag: research failed). Faint green dots are restaurants
 * already on Bilt, and the blue dot is where the rep stands; the map opens there.
 */
export function LeadMap({ data, me, selected, onSelect }: { data: Leads; me: LatLng; selected: string | null; onSelect: (id: string | null) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const ctx = useRef<Ctx | null>(null);
  // Counts the maps built. Going to another page and back keeps this component's state but tears the
  // map down and builds a new one, so the pins must be redrawn for each map, not just the first.
  const [built, setBuilt] = useState(0);
  // Why the streets are missing, when they are. Pins without streets must never pass for a working map.
  const [problem, setProblem] = useState("");
  const handlers = useRef({ onSelect });
  useEffect(() => { handlers.current = { onSelect }; });

  const start = useRef(me);
  const draw = useRef(() => {});
  useEffect(() => {
    let live = true;
    import("maplibre-gl").then((gl) => {
      if (!live || !el.current) return;
      // The map's background worker is served from public/ (copied there by `npm run map:worker`).
      gl.setWorkerUrl(new URL("/maplibre-gl-worker.mjs", window.location.origin).href); // absolute: the bundler rewrites relative ones
      const map = new gl.Map({
        container: el.current,
        style: STYLE,
        center: [start.current.lng, start.current.lat],
        zoom: OPENING_ZOOM,
        attributionControl: { compact: true },
        dragRotate: false,
        pitchWithRotate: false,
      });
      map.touchZoomRotate.disableRotation();
      const c: Ctx = { gl, map, marks: new Map(), you: null, dots: { type: "FeatureCollection", features: [] }, styled: false };
      // The page may not have had its final size when the map was made.
      map.once("load", () => map.resize());
      map.on("style.load", () => {
        for (const layer of map.getStyle().layers) if (HIDDEN.test(layer.id)) map.setLayoutProperty(layer.id, "visibility", "none");
        for (const [id, prop, value] of TINT) if (map.getLayer(id)) map.setPaintProperty(id, prop, value);
        c.styled = true;
        syncDots(c);
      });
      map.on("error", (e) => setProblem(e.error?.message || "The street map reported an error."));
      const slow = window.setTimeout(() => setProblem((p) => p || "The street map has not loaded after 10 seconds (OpenFreeMap)."), 10_000);
      map.once("idle", () => { window.clearTimeout(slow); setProblem(""); });
      map.on("remove", () => window.clearTimeout(slow));
      // Zooming moves the pins apart or together, so which names fit changes; panning does not.
      let queued = 0;
      const refit = () => { queued ||= requestAnimationFrame(() => { queued = 0; declutter(c); }); };
      map.on("zoom", refit);
      map.on("resize", refit);
      // Which restaurants get full pins depends on what is in view.
      map.on("moveend", () => draw.current());
      // A tap on a dot selects it; a tap on bare map closes the card.
      map.on("click", (e) => {
        const near = map.getLayer(DOTS) ? map.queryRenderedFeatures([[e.point.x - 9, e.point.y - 9], [e.point.x + 9, e.point.y + 9]], { layers: [DOTS] }) : [];
        handlers.current.onSelect(near.length ? String(near[0].properties.key) : null);
      });
      ctx.current = c;
      setBuilt((n) => n + 1);
    });
    return () => { live = false; ctx.current?.map.remove(); ctx.current = null; };
  }, []);

  // Redraw only when something a mark shows has changed, not on every poll. Pins are kept and
  // changed in place while they stay in view, so selecting one or finishing its research animates.
  // A restaurant on Bilt is selected as "bilt:<name>", so one selection covers both kinds of mark.
  const drawn = JSON.stringify([data.leads.map((l) => [l.id, l.rank, l.priority, l.status]), data.onBilt.map((v) => v.name), selected]);
  useEffect(() => {
    const c = ctx.current;
    if (!c) return;
    const point = (key: string, at: LatLng, kind: string, state = "") => ({ type: "Feature" as const, geometry: { type: "Point" as const, coordinates: [at.lng, at.lat] as [number, number] }, properties: { key, kind, state } });
    c.dots = { type: "FeatureCollection", features: [
      ...data.onBilt.map((v) => point(biltKey(v.name), v.location, "bilt")),
      // Worst first, so the best is drawn on top where dots overlap.
      ...[...data.leads].reverse().map((l) => point(l.id, l.location, l.priority, PIN_STATE[l.status]?.slice(4) ?? "")),
    ] };
    syncDots(c);

    draw.current = () => {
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
          m = { el, marker: new c.gl.Marker({ element: el }).setLngLat([at.lng, at.lat]).addTo(c.map), order: 0 };
          c.marks.set(key, m);
        }
        m.el.setAttribute("aria-label", label);
        return m;
      };

      // The selected restaurant on Bilt gets a ring; the rest are dots only.
      const v = data.onBilt.find((x) => biltKey(x.name) === selected);
      if (v) mark(selected!, v.location, "dot-bilt dot-bilt-selected", `${v.name}, on Bilt`);

      const zoom = c.map.getZoom(), view = c.map.getBounds();
      const pinned = data.leads.filter((l) => {
        if (l.id === selected) return true;
        if (!view.contains([l.location.lng, l.location.lat])) return false;
        return l.priority === "high" || l.status !== "new" || zoom >= (l.priority === "medium" ? MEDIUM_ZOOM : LOW_ZOOM);
      });
      // `data.leads` is best first, so the cut keeps the best in view.
      const pins = pinned.slice(0, zoom < FAR_ZOOM ? MAX_PINS.far : MAX_PINS.near);
      const chosen = pinned.find((l) => l.id === selected);
      if (chosen && !pins.includes(chosen)) pins.push(chosen);
      pins.forEach((lead, i) => {
        const m = mark(lead.id, lead.location, "pin", `${lead.rank}. ${lead.name}, ${lead.priority} priority`);
        // On the first draw the pins arrive best first, one after another.
        if (first) m.el.style.setProperty("--delay", `${Math.min(i, 12) * 35}ms`);
        const on: Record<string, boolean> = { "pin-high": lead.priority === "high", "pin-low": lead.priority === "low", "pin-selected": lead.id === selected };
        for (const state of new Set(Object.values(PIN_STATE))) on[state] = PIN_STATE[lead.status] === state;
        for (const [name, yes] of Object.entries(on)) m.el.classList.toggle(name, yes);
        if (!m.name) {
          // The face holds the rank; the name hangs by it and stays out of the pin's size.
          m.name = m.el.appendChild(document.createElement("em"));
          m.name.textContent = lead.name;
        }
        m.el.firstElementChild!.textContent = lead.priority === "low" ? "" : String(lead.rank);
        m.order = lead.id === selected ? 0 : lead.rank;
        // The best-ranked pin sits on top where pins overlap, and the selected one above all.
        m.el.style.zIndex = String(lead.id === selected ? 5000 : 4000 - lead.rank);
      });
      for (const [key, m] of c.marks) if (!seen.has(key)) { m.marker.remove(); c.marks.delete(key); }
      declutter(c);
    };
    draw.current();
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
        <p role="alert" className="tag-card absolute left-1/2 top-1/2 z-10 w-72 -translate-x-1/2 -translate-y-1/2 rounded-2xl p-4 text-sm">
          <span className="block font-display text-lg font-bold leading-snug text-bad">Streets are not showing.</span>
          <span className="mt-1 block text-muted">{problem}</span>
          <button type="button" onClick={() => window.location.reload()} className="mt-1 inline-flex min-h-11 items-center underline decoration-2 underline-offset-4">Reload</button>
        </p>
      )}
    </div>
  );
}
