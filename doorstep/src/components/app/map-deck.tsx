"use client";
import "maplibre-gl/dist/maplibre-gl.css";
import { Map as MapLibre, Marker, setWorkerUrl, type LngLatLike } from "maplibre-gl";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { SPOTS, type Spot } from "@/lib/data";
import { OUT } from "./text-fx";

// Dark street map with no key needed. Map data © OpenStreetMap contributors, served by OpenFreeMap.
const STYLE = "https://tiles.openfreemap.org/styles/dark";
const STUYTOWN: [number, number] = [-73.9778, 40.7335];
const GRID = -29; // Manhattan's avenues, turned to run up the screen
setWorkerUrl("/maplibre-gl-worker.mjs"); // copied into public/ by scripts/copy-map-worker.cjs

interface View { center: LngLatLike; zoom: number; pitch: number; bearing: number }
const viewsFor = (s: Spot): View[] => [
  { center: [-73.975, 40.742], zoom: 11.1, pitch: 0, bearing: 0 }, // New York
  { center: STUYTOWN, zoom: 14.9, pitch: 35, bearing: GRID }, // the neighbourhood
  { center: [s.lng, s.lat], zoom: 17.4, pitch: 55, bearing: GRID }, // the restaurant
  { center: [s.lng, s.lat], zoom: 16.6, pitch: 45, bearing: GRID + 12 }, // the pilot
  { center: [s.lng, s.lat], zoom: 16.2, pitch: 40, bearing: GRID + 24 }, // join
];

/** A pitch told over a real map of New York. Each tap flies the camera in closer, from the city to the restaurant. */
export function MapDeck({ spot, step, go, names, cards }: { spot: Spot; step: number; go: (step: number) => void; names: string[]; cards: React.ReactNode[] }) {
  const reduce = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibre | null>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const last = names.length - 1;

  useEffect(() => {
    if (!box.current) return;
    const m = new MapLibre({ container: box.current, style: STYLE, ...viewsFor(spot)[0], interactive: false, attributionControl: { compact: true }, fadeDuration: 0 });
    map.current = m;
    m.on("load", () => { m.resize(); setLoaded(true); }); // resize: the first frame can be measured before the page settles
    m.on("error", () => { if (!m.isStyleLoaded()) setFailed(true); });
    m.on("load", () => setFailed(false));

    // Gold pins: restaurants nearby already on Bilt. Black pin: the one being pitched.
    const pins = SPOTS.filter((s) => s.status !== "missing" && s.id !== spot.id).map((s, i) => {
      const el = document.createElement("div");
      el.className = "pin-bilt";
      el.style.setProperty("--i", String(i));
      el.setAttribute("aria-hidden", "true");
      el.innerHTML = "<span></span>";
      return new Marker({ element: el }).setLngLat([s.lng, s.lat]).addTo(m);
    });
    const el = document.createElement("div");
    el.className = "pin-target";
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = `<span class="pin-dot"></span><span class="pin-label"></span>`;
    el.querySelector(".pin-label")!.textContent = spot.name;
    const target = new Marker({ element: el, anchor: "bottom" }).setLngLat([spot.lng, spot.lat]).addTo(m);

    // The rep's own position, when the phone shares it and they are nearby.
    let you: Marker | null = null;
    navigator.geolocation?.getCurrentPosition((p) => {
      const near = Math.abs(p.coords.latitude - STUYTOWN[1]) < 0.03 && Math.abs(p.coords.longitude - STUYTOWN[0]) < 0.04;
      if (!near || !map.current) return;
      const dot = document.createElement("div");
      dot.className = "pin-you";
      dot.setAttribute("aria-hidden", "true");
      you = new Marker({ element: dot }).setLngLat([p.coords.longitude, p.coords.latitude]).addTo(map.current);
    }, () => {}, { maximumAge: 60000, timeout: 8000 });

    return () => { pins.forEach((p) => p.remove()); target.remove(); you?.remove(); m.remove(); map.current = null; };
  }, [spot]);

  // Fly to the step's view, leaving room for the card at the bottom of a phone.
  useEffect(() => {
    const m = map.current;
    if (!m || !loaded) return;
    const h = box.current?.clientHeight ?? 800;
    const wide = window.innerWidth >= 1024;
    const card = sheet.current?.offsetHeight ?? h * 0.45;
    const padding = wide ? { top: 40, bottom: 40, left: 460, right: 40 } : { top: 70, bottom: Math.min(card, h * 0.62), left: 20, right: 20 };
    m.resize();
    let v = viewsFor(spot)[step];
    if (step === 1) {
      // Frame every gold pin and the restaurant, whatever the screen size.
      const pts = SPOTS.filter((s) => s.status !== "missing" || s.id === spot.id);
      const bounds: [[number, number], [number, number]] = [
        [Math.min(...pts.map((s) => s.lng)), Math.min(...pts.map((s) => s.lat))],
        [Math.max(...pts.map((s) => s.lng)), Math.max(...pts.map((s) => s.lat))],
      ];
      const fit = m.cameraForBounds(bounds, { padding: { ...padding, top: padding.top + 30, left: padding.left + 20, right: padding.right + 20, bottom: padding.bottom + 20 }, bearing: GRID });
      // Zoom from the fit; centre on the middle of the pins, and let flyTo's padding move it clear of the card.
      if (fit?.zoom != null) v = { ...v, center: [(bounds[0][0] + bounds[1][0]) / 2, (bounds[0][1] + bounds[1][1]) / 2], zoom: fit.zoom };
    }
    if (reduce) m.jumpTo({ ...v, padding });
    else m.flyTo({ ...v, padding, duration: step === 0 ? 1200 : 2400, curve: 1.3, essential: true });
  }, [step, loaded, spot, reduce]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("a,button,input")) return;
      if (e.key === "ArrowRight" || e.key === " " || e.key === "Enter") { e.preventDefault(); go(Math.min(last, step + 1)); }
      if (e.key === "ArrowLeft") go(Math.max(0, step - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, go, last]);

  // A tap anywhere that isn't a control moves the story on.
  const tap = (e: React.MouseEvent) => {
    if (step < last && !(e.target as HTMLElement).closest("a,button,input,label,[data-stop]")) go(step + 1);
  };

  return (
    <div onClick={tap} data-step={step} className="map-deck relative h-svh touch-manipulation overflow-hidden bg-[var(--paper)] select-none">
      <div className="absolute inset-0"><div ref={box} className="h-full w-full" /></div>
      {failed && (
        <p data-stop className="absolute inset-x-4 top-20 z-10 rounded-2xl bg-[var(--surface)] px-4 py-3 text-sm text-[var(--miss)] shadow">
          The map couldn’t load (no connection to the map server). The pitch still works without it.
        </p>
      )}

      <div ref={sheet} className="absolute inset-x-0 bottom-0 z-20 lg:inset-y-0 lg:right-auto lg:left-6 lg:flex lg:w-[420px] lg:items-center">
        <div className="relative max-h-[64svh] overflow-hidden rounded-t-[28px] bg-[var(--surface)] shadow-[0_-12px_40px_-18px_rgba(17,17,17,0.35)] lg:max-h-[86svh] lg:w-full lg:rounded-[28px] lg:shadow-[0_24px_60px_-24px_rgba(17,17,17,0.4)]">
          <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[var(--line)] lg:hidden" />
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={step} className="max-h-[calc(64svh-5.5rem)] overflow-y-auto px-6 pt-5 pb-2 lg:max-h-[calc(86svh-5.5rem)] lg:px-8 lg:pt-8"
              initial={reduce ? false : { opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0, y: -16, transition: { duration: 0.25, ease: [0.7, 0, 0.84, 0] } }}
              transition={{ duration: 0.5, ease: OUT }}>
              {cards[step]}
            </motion.div>
          </AnimatePresence>

          <nav data-stop aria-label="Pitch steps" className="flex items-center gap-3 border-t border-[var(--line)] px-4 py-3">
            <button type="button" onClick={() => go(step - 1)} disabled={step === 0} className="rounded-full px-3 py-2 text-sm disabled:opacity-30">Back</button>
            <div className="flex flex-1 items-center gap-1">
              {names.map((name, i) => (
                <button key={name} type="button" onClick={() => go(i)} aria-label={name} aria-current={i === step ? "step" : undefined} className="grid h-8 flex-1 place-items-center">
                  <span className={`block h-1 w-full rounded-full transition-colors duration-500 ${i <= step ? "bg-[var(--ink)]" : "bg-[var(--line)]"}`} />
                </button>
              ))}
            </div>
            <button type="button" onClick={() => go(step === last ? 0 : step + 1)} className="rounded-full bg-[var(--ink)] px-5 py-2.5 text-sm font-medium text-[var(--paper)] active:scale-[0.97]">
              {step === last ? "Replay" : "Next"}
            </button>
          </nav>
        </div>
      </div>

      <AnimatePresence>
        {step < last && (
          <motion.p data-stop key="hint" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 2.6 } }} exit={{ opacity: 0 }}
            className="mono pointer-events-none absolute top-16 left-1/2 z-10 -translate-x-1/2 rounded-full bg-[var(--surface)]/85 px-3 py-1 text-[11px] tracking-wider whitespace-nowrap text-[var(--muted-ink)] uppercase backdrop-blur lg:hidden">
            Tap the map to continue
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
