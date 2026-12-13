"use client";
import "maplibre-gl/dist/maplibre-gl.css";
import type * as MapLibre from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import type { BiltVenue, LatLng, Lead } from "@/lib/backend";

/** A pale street map with no key or account. The street data is OpenStreetMap's; the drawing is not. */
const STYLE = "https://tiles.openfreemap.org/styles/positron";
/** Layers of that style a rep has no use for. What is left: land, water, parks, streets and street names. */
const HIDDEN = /^(building|railway|aeroway|boundary|landuse|landcover|road_area_pier|road_pier|highway_path|highway-name-path|highway-shield|road_shield|airport|label_|waterway_line_label|water_name)/;

/**
 * That style, re-inked to sit with the rest of the app: the same warm off-white as every other
 * screen for land, white streets, parks and water barely tinted, and street names in grey with a
 * white halo. The map is the ground the pills sit on, so it stays quiet.
 */
const TINT: [layer: string, property: Parameters<MapLibre.Map["setPaintProperty"]>[1], value: string | number][] = [
  ["background", "background-color", "#f7f6f3"],
  ["park", "fill-color", "#e6ecdd"],
  ["water", "fill-color", "#dbe6ea"],
  ["highway_minor", "line-color", "#ffffff"],
  ["highway_major_casing", "line-color", "#e4e1d9"],
  ["highway_major_inner", "line-color", "#ffffff"],
  ["highway_major_subtle", "line-color", "#eceae4"],
  ["highway_motorway_casing", "line-color", "#e4e1d9"],
  ["highway-name-minor", "text-color", "#7a776f"],
  ["highway-name-minor", "text-halo-color", "#ffffff"],
  ["highway-name-minor", "text-halo-width", 1.5],
  ["highway-name-major", "text-color", "#65625c"],
  ["highway-name-major", "text-halo-color", "#ffffff"],
  ["highway-name-major", "text-halo-width", 1.5],
];

/** How a restaurant already on Bilt is named in the map's selection. */
export const biltKey = (name: string) => `bilt:${name}`;

/** The opening view: a few blocks around the rep. */
const OPENING_ZOOM = 15.3;
/**
 * Every restaurant is always on the map as a small dot. The ones in view are also drawn as pills,
 * best first, as far as the zoom allows: high priority at any zoom, medium from MEDIUM_ZOOM, low
 * from LOW_ZOOM. Never more than MAX_PINS at once, so a phone stays smooth.
 */
const MEDIUM_ZOOM = 15.2;
const LOW_ZOOM = 16.3;
const FAR_ZOOM = 14.5;
const MAX_PINS = { far: 24, near: 70 };
const DOTS = "dots";
const RING = "ring";
const ROUTE = "route";
/** What the team knows about a lead beyond its research: who holds the visit, how the last one went, and its place on today's plan. */
export interface LeadMark { who?: "mine" | "taken" | "visited" | "declined"; rep?: string; step?: number }
type Line = { type: "Feature"; geometry: { type: "LineString"; coordinates: [number, number][] }; properties: Record<string, never> };
const line = (coordinates: [number, number][]): Line => ({ type: "Feature", geometry: { type: "LineString", coordinates }, properties: {} });
type Area = { type: "Feature"; geometry: { type: "Polygon"; coordinates: [number, number][][] }; properties: Record<string, never> };
const area = (ring: [number, number][]): Area => ({ type: "Feature", geometry: { type: "Polygon", coordinates: ring.length ? [ring] : [] }, properties: {} });
/** A circle of `metres` around a point. */
function circle(at: LatLng, metres: number) {
  const out: [number, number][] = [];
  for (let i = 0; i <= 72; i++) {
    const a = (i / 72) * 2 * Math.PI;
    out.push([at.lng + (metres * Math.cos(a)) / (111_320 * Math.cos((at.lat * Math.PI) / 180)), at.lat + (metres * Math.sin(a)) / 111_320]);
  }
  return area(out);
}
type Mark = { el: HTMLElement; marker: MapLibre.Marker; name?: HTMLElement; order: number; size?: [number, number] };
type Dots = { type: "FeatureCollection"; features: Array<{ type: "Feature"; geometry: { type: "Point"; coordinates: [number, number] }; properties: { key: string; kind: string; state: string; who: string } }> };
type Ctx = { gl: typeof MapLibre; map: MapLibre.Map; marks: Map<string, Mark>; you: MapLibre.Marker | null; dots: Dots; ring: Area; route: Line; styled: boolean };

/** Hand the dots to the map, once its style is ready to take them. */
function syncDots(c: Ctx) {
  if (!c.styled) return;
  const source = c.map.getSource(DOTS) as MapLibre.GeoJSONSource | undefined;
  if (source) {
    source.setData(c.dots);
    (c.map.getSource(RING) as MapLibre.GeoJSONSource).setData(c.ring);
    (c.map.getSource(ROUTE) as MapLibre.GeoJSONSource).setData(c.route);
    return;
  }
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(`--color-${name}`).trim();
  const ink = v("ink"), accent = v("accent"), bad = v("bad"), mark = v("mark"), sheet = v("sheet"), faint = v("faint"), line = v("bar");
  const taken = v("taken"), visited = v("visited"), you = v("you");
  const bilt: MapLibre.ExpressionSpecification = ["==", ["get", "kind"], "bilt"];
  // How far the rep is willing to walk, and the order of today's stops, under the dots.
  c.map.addSource(RING, { type: "geojson", data: c.ring });
  c.map.addLayer({ id: RING, type: "line", source: RING, paint: { "line-color": you, "line-opacity": 0.45, "line-width": 1.5, "line-dasharray": [2, 3] } });
  c.map.addSource(ROUTE, { type: "geojson", data: c.route });
  c.map.addLayer({ id: ROUTE, type: "line", source: ROUTE, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": ink, "line-opacity": 0.7, "line-width": 2.5, "line-dasharray": [0.5, 2] } });
  c.map.addSource(DOTS, { type: "geojson", data: c.dots });
  c.map.addLayer({
    id: DOTS, type: "circle", source: DOTS,
    paint: {
      "circle-radius": ["case", ["==", ["get", "who"], "mine"], 7, ["match", ["get", "kind"], "high", 5.5, "medium", 4, "low", 3.2, 4]],
      // Researched is amber at every priority; failed is red; the rest say only how much the visit is worth:
      // high is solid ink, medium a white dot with a grey edge, low a pale grey one.
      // Held by another rep is brown, held by this one a large ink dot; a place the team has visited keeps its
      // own look inside a violet edge, and one that said no is faded.
      "circle-color": ["match", ["get", "who"], "taken", taken, "mine", ink, ["match", ["get", "state"], "done", mark, "bad", bad, ["match", ["get", "kind"], "high", ink, "medium", sheet, "bilt", accent, line]]],
      "circle-stroke-color": ["match", ["get", "who"], "visited", visited, "mine", sheet, "taken", sheet, ["case", ["==", ["get", "state"], ""], ["match", ["get", "kind"], "medium", faint, "low", faint, sheet], sheet]],
      "circle-stroke-width": ["case", bilt, 0, ["==", ["get", "who"], "visited"], 2, ["==", ["get", "who"], "mine"], 2.5, ["==", ["get", "kind"], "low"], 1, 1.5],
      "circle-opacity": ["case", bilt, 0.5, ["==", ["get", "who"], "declined"], 0.35, 1],
      "circle-stroke-opacity": ["case", ["==", ["get", "who"], "declined"], 0.35, 1],
    },
  });
}

/**
 * Show a restaurant's pill only where it fits. Pills are placed best lead first (the selected one
 * before all), and one that would cover a pill already placed is left out: its dot stays on the map.
 */
function declutter(c: Ctx) {
  const pills = [...c.marks.values()].filter((m) => m.name).sort((a, b) => a.order - b.order);
  // [left, top, right, bottom] of each pill placed so far.
  const taken: number[][] = [];
  for (const m of pills) {
    m.size ??= [m.name!.offsetWidth, m.name!.offsetHeight];
    const p = c.map.project(m.marker.getLngLat()), [w, h] = m.size;
    const box = [p.x - w / 2 - 3, p.y - h / 2 - 3, p.x + w / 2 + 3, p.y + h / 2 + 3];
    const fits = !taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1]);
    m.el.classList.toggle("pill-quiet", !fits);
    m.el.tabIndex = fits ? 0 : -1;
    m.el.setAttribute("aria-hidden", String(!fits));
    if (fits) taken.push(box);
  }
}

/** Research is not marked on the map: a pin says what the visit is worth and who holds it, nothing else. */
const PILL_STATE: Record<string, string> = {};

const svg = (body: string) => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const ICON = {
  star: svg('<path d="m12 3 2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.9 6.6 19.8l1.1-6.1L3.2 9.4l6.1-.8L12 3Z" fill="currentColor" stroke="none"/>'),
  home: svg('<path d="M4 11 12 4l8 7v9h-5v-6H9v6H4v-9Z"/>'),
  walk: svg('<circle cx="13" cy="4.5" r="1.6"/><path d="m7 21 3-7-1-4 4-2 2 4 3 1M10 10l-3 2v3M13 14l2 3v4"/>'),
};
/** 15,513 as "15.5k", to fit a pill. */
const short = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));
/** Minutes on foot between two points, in a straight line at an easy pace (80 m a minute): an estimate, not a route. */
export function walkMinutes(from: LatLng, to: LatLng) {
  const rad = Math.PI / 180;
  const x = (to.lng - from.lng) * rad * Math.cos(((from.lat + to.lat) / 2) * rad), y = (to.lat - from.lat) * rad;
  return Math.max(1, Math.ceil((Math.hypot(x, y) * 6_371_000) / 80));
}

/**
 * The area as a map. Each lead in view is a pill: its name over its rating, the homes within a
 * five-minute walk, and the minutes on foot from the rep (an amber dot before the name: researched;
 * a red flag: research failed). Every lead is also a small dot underneath, which is all that shows
 * of one whose pill has no room: solid for high priority, outlined for medium, pale for low. Faint
 * green dots are restaurants already on Bilt, and the blue dot is where the rep stands; the map opens there.
 */
export function LeadMap({ areaName, leads, onBilt, me, live = false, selected, onSelect, marks, route = [], radiusM, focus = false }: {
  areaName: string;
  /** The leads to draw, best first. Whatever is filtered out is simply not here. */
  leads: Lead[];
  onBilt: BiltVenue[];
  me: LatLng;
  /** `me` is the phone's real position, so the map moves there once. */
  live?: boolean;
  selected: string | null;
  onSelect: (id: string | null) => void;
  marks?: ReadonlyMap<string, LeadMark>;
  /** Today's plan, in order, starting from the rep. */
  route?: LatLng[];
  /** Draws the walking radius around the rep. */
  radiusM?: number;
  /** One restaurant or a plan has the rep's attention: the other pills step back. */
  focus?: boolean;
}) {
  const data = { leads, onBilt };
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
      const c: Ctx = { gl, map, marks: new Map(), you: null, dots: { type: "FeatureCollection", features: [] }, ring: area([]), route: line([]), styled: false };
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
      // Zooming moves the pills apart or together, so which of them fit changes; panning does not.
      let queued = 0;
      const refit = () => { queued ||= requestAnimationFrame(() => { queued = 0; declutter(c); }); };
      map.on("zoom", refit);
      map.on("resize", refit);
      // Which restaurants get pills depends on what is in view.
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
  const at = `${me.lat.toFixed(4)},${me.lng.toFixed(4)}`;
  const drawn = JSON.stringify([data.leads.map((l) => [l.id, l.priority, l.status, marks?.get(l.id)]), data.onBilt.map((v) => v.name), selected, at, radiusM, route]);
  useEffect(() => {
    const c = ctx.current;
    if (!c) return;
    const point = (key: string, at: LatLng, kind: string, state = "", who = "") => ({ type: "Feature" as const, geometry: { type: "Point" as const, coordinates: [at.lng, at.lat] as [number, number] }, properties: { key, kind, state, who } });
    c.ring = radiusM ? circle(me, radiusM) : area([]);
    c.route = line(route.map((p) => [p.lng, p.lat]));
    c.dots = { type: "FeatureCollection", features: [
      ...data.onBilt.map((v) => point(biltKey(v.name), v.location, "bilt")),
      // Worst first, so the best is drawn on top where dots overlap.
      ...[...data.leads].reverse().map((l) => point(l.id, l.location, l.priority, PILL_STATE[l.status] ?? "", marks?.get(l.id)?.who)),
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
        const k = marks?.get(l.id);
        if (l.id === selected || k?.step || k?.who === "mine") return true;
        if (!view.contains([l.location.lng, l.location.lat])) return false;
        return l.priority === "high" || l.status !== "new" || k?.who === "taken" || zoom >= (l.priority === "medium" ? MEDIUM_ZOOM : LOW_ZOOM);
      });
      // Today's stops and the rep's own visit come first, then anything already researched, then `data.leads`
      // order, which is best first: the cut keeps those in view.
      const first3 = (l: Lead) => { const k = marks?.get(l.id); return k?.step || k?.who === "mine" ? 0 : l.status !== "new" ? 1 : 2; };
      const ranked = [0, 1, 2].flatMap((n) => pinned.filter((l) => first3(l) === n));
      const pins = ranked.slice(0, zoom < FAR_ZOOM ? MAX_PINS.far : MAX_PINS.near);
      const chosen = pinned.find((l) => l.id === selected);
      if (chosen && !pins.includes(chosen)) pins.push(chosen);
      pins.forEach((lead, i) => {
        const mins = walkMinutes(me, lead.location);
        const facts = [lead.rating !== undefined && `${lead.rating.toFixed(1)} stars`, lead.city && `${lead.city.homes.units.toLocaleString("en-US")} homes nearby`, `about ${mins} minute${mins === 1 ? "" : "s"} on foot`].filter(Boolean);
        const k0 = marks?.get(lead.id);
        const held = k0?.who === "mine" ? ", your visit" : k0?.who === "taken" ? `, ${k0.rep ?? "another rep"} is visiting` : k0?.who === "declined" ? ", declined last visit" : k0?.who === "visited" ? ", visited before" : "";
        const m = mark(lead.id, lead.location, "pill", `${k0?.step ? `Stop ${k0.step}: ` : ""}${lead.name}, ${lead.priority} priority, ${facts.join(", ")}${held}`);
        // On the first draw the pills arrive best first, one after another.
        if (first) m.el.style.setProperty("--delay", `${Math.min(i, 12) * 35}ms`);
        const state = PILL_STATE[lead.status], k = marks?.get(lead.id);
        // One mark before the name: the stop number, else the research state, else that the team has been here.
        const on: Record<string, boolean> = {
          "pill-selected": lead.id === selected, "pill-step": Boolean(k?.step), "pill-done": !k?.step && state === "done", "pill-bad": !k?.step && state === "bad",
          "pill-visited": !k?.step && !state && k?.who === "visited", "pill-declined": k?.who === "declined", "pill-mine": k?.who === "mine", "pill-taken": k?.who === "taken",
        };
        for (const [name, yes] of Object.entries(on)) m.el.classList.toggle(name, yes);
        if (!m.name) {
          // The name is set as text; the row under it is numbers and our own icons only.
          m.name = m.el.firstElementChild as HTMLElement;
          const name = document.createElement("span");
          name.textContent = lead.name;
          m.name.appendChild(document.createElement("b")).append(name);
          m.name.appendChild(document.createElement("i"));
        }
        const b = m.name.firstElementChild as HTMLElement;
        b.dataset.step = k?.step ? String(k.step) : "";
        b.dataset.rep = k?.who === "taken" ? k.rep ?? "" : "";
        (m.name.lastElementChild as HTMLElement).innerHTML = [
          lead.rating !== undefined && `<span>${ICON.star}${lead.rating.toFixed(1)}</span>`,
          lead.city && `<span>${ICON.home}${short(lead.city.homes.units)}</span>`,
          `<span>${ICON.walk}${mins} min</span>`,
        ].filter(Boolean).join("");
        // A status mark changes a pill's width, so it is measured again.
        m.size = undefined;
        // `pins` is best first: the best pill is placed first, and the selected one before all.
        m.order = lead.id === selected ? -1 : i;
        m.el.style.zIndex = String(lead.id === selected ? 5000 : 4000 - i);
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
    // Above every pill, the selected one included: the rep can always see where they stand.
    dot.style.zIndex = "6000";
    c.you = new c.gl.Marker({ element: dot }).setLngLat([me.lng, me.lat]).addTo(c.map);
    // `at` stands for `me`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [built, at]);

  // The first real position from the phone moves the map there; after that the rep pans as they like.
  const followed = useRef(false);
  useEffect(() => {
    const c = ctx.current;
    if (!c || !live || followed.current) return;
    followed.current = true;
    c.map.easeTo({ center: [me.lng, me.lat], duration: 600 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [built, live]);

  // The map library sets its own positioning on its element, so the sizing lives on a wrapper.
  return (
    <div className={`absolute inset-0 z-0 ${focus ? "has-focus" : ""}`}>
      <div ref={el} className="size-full" role="application" aria-label={`Map of ${areaName}`} />
      {problem && (
        <p role="alert" className="tag-card absolute left-1/2 top-1/2 z-10 w-72 -translate-x-1/2 -translate-y-1/2 rounded-3xl p-5 text-sm">
          <span className="block text-base font-semibold leading-snug text-bad">Streets are not showing.</span>
          <span className="mt-1 block text-muted">{problem}</span>
          <button type="button" onClick={() => window.location.reload()} className="mt-1 inline-flex min-h-11 items-center underline decoration-2 underline-offset-4">Reload</button>
        </p>
      )}
    </div>
  );
}
