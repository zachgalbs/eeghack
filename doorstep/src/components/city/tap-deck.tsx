"use client";
// The pitch's deck: cards over the 3D neighbourhood, graphs that open out to the whole screen, and it moves on by itself.
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import type { Lights } from "./block-scene";
import { LoadingScreen } from "./loading-screen";
import type { Spot } from "./place";

const BlockScene = dynamic(() => import("./block-scene").then((m) => m.BlockScene), { ssr: false });

export const EASE = [0.19, 1, 0.22, 1] as const; // long, soft landing
const PILL = "inline-flex items-center justify-center rounded-full px-5 py-2 text-sm font-medium transition-transform hover:-translate-y-0.5 active:scale-[0.97]";
const SECONDS = 7; // per card
// A card-shaped window that opens out to the edges as --open goes from 0 to 1.
const WINDOW = "inset(calc((1 - var(--open)) * 42%) calc((1 - var(--open)) * 6%) calc((1 - var(--open)) * 12%) round calc((1 - var(--open)) * 32px))";

export interface Slide {
  name: string;
  content: React.ReactNode;
  /** Takes the whole screen: graphs need the room. */
  full?: boolean;
  /** What glows on the map behind the card. */
  lights?: Exclude<Lights, null>;
}

export function TapDeck({ slides, step, go, scene, finish }: {
  slides: Slide[];
  step: number;
  go: (step: number) => void;
  scene: { spot: Spot; members: { total: number; lit: number }; partners: [number, number][] };
  /** The button on the last card. */
  finish: { label: string; run: () => void };
}) {
  const reduce = useReducedMotion();
  const [held, setHeld] = useState(false); // going back stops the clock
  const [mount, setMount] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const [ready, setReady] = useState(false);
  const done = useCallback(() => setDrawn(true), []);
  const last = slides.length - 1;
  const slide = slides[step];

  // Let the bar run to the end before the board lifts.
  useEffect(() => {
    if (!drawn) return;
    const lift = setTimeout(() => setReady(true), 600);
    return () => clearTimeout(lift);
  }, [drawn]);

  // Let the loading screen paint before the heavy work of building the city starts.
  useEffect(() => {
    let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => setMount(true)); });
    const giveUp = setTimeout(done, 30000); // never trap anyone behind the loading screen
    return () => { cancelAnimationFrame(frame); clearTimeout(giveUp); };
  }, [done]);

  const timed = ready && !held && !reduce && step < last;
  useEffect(() => {
    if (!timed) return;
    const next = setTimeout(() => go(step + 1), SECONDS * 1000);
    return () => clearTimeout(next);
  }, [timed, step, go]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!ready) return;
      if ((e.target as HTMLElement).closest("a,button,input")) return;
      if (e.key === "ArrowRight" || e.key === " " || e.key === "Enter") { e.preventDefault(); go(step + 1); }
      if (e.key === "ArrowLeft") go(step - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, go, ready]);

  // Someone playing with a graph or slider shouldn't have it taken away.
  const hold = (e: React.PointerEvent) => { if ((e.target as HTMLElement).closest("input,[data-stop]")) setHeld(true); };

  // A tap anywhere that isn't a control moves the story on.
  const tap = (e: React.MouseEvent) => {
    if (step < last && !(e.target as HTMLElement).closest("a,button,input,label,[data-stop]")) go(step + 1);
  };

  return (
    <div onClick={tap} className="relative flex-1 touch-manipulation overflow-hidden">
      {mount && <BlockScene {...scene} lights={slide.lights ?? null} onReady={done} />}

      <AnimatePresence>
        {!ready && (
          <motion.div key="loading" data-stop role="status" exit={{ opacity: 0 }} transition={{ duration: 0.9, ease: EASE }} className="absolute inset-0 z-50 grid place-items-center bg-[var(--paper)] px-6 text-center">
            <LoadingScreen name={scene.spot.name} drawn={drawn} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Both move at once, so a card flows straight into a full screen and back. */}
      <AnimatePresence>
        {ready && (slide.full ? (
          <motion.section key={step} aria-label={`${step + 1} of ${slides.length}: ${slide.name}`} style={{ clipPath: WINDOW }} initial={reduce ? false : { "--open": 0, opacity: 0 }} animate={{ "--open": 1, opacity: 1 }} exit={{ "--open": 0, opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.85, ease: [0.65, 0, 0.35, 1], opacity: { duration: reduce ? 0 : 0.4 } }}
            onPointerDown={hold} className="absolute inset-0 z-20 overflow-y-auto bg-white">
            {slide.content}
          </motion.section>
        ) : (
          <motion.section key={step} aria-label={`${step + 1} of ${slides.length}: ${slide.name}`} initial={{ opacity: 0, y: 70, filter: "blur(12px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0, y: -50, filter: "blur(10px)" }} transition={{ duration: 0.6, ease: EASE }}
            className="pointer-events-none absolute inset-x-0 top-0 bottom-20 z-20 flex flex-col items-center overflow-y-auto px-4">
            {/* Auto margins, not justify, so a card taller than the screen can still be scrolled to its top. */}
            <div onPointerDown={hold} className="pointer-events-auto mt-auto w-full">{slide.content}</div>
          </motion.section>
        ))}
      </AnimatePresence>

      <nav data-stop aria-label="Pitch steps" className="absolute bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full bg-white p-1.5 shadow-[0_8px_30px_-12px_rgba(31,33,35,0.35)]">
        <button type="button" onClick={() => { setHeld(true); go(step - 1); }} disabled={step === 0} className="rounded-full px-3 py-2 text-sm whitespace-nowrap disabled:opacity-30">Back</button>
        <div className="flex items-center">
          {slides.map(({ name }, i) => (
            <button key={name} type="button" onClick={() => go(i)} aria-label={name} aria-current={i === step ? "step" : undefined} className="grid h-8 place-items-center px-0.5">
              <span className="block h-2 w-4 overflow-hidden rounded-full bg-[var(--line)]">
                {i < step && <span className="block h-full bg-[var(--teal)]" />}
                {i === step && <motion.span key={`${timed}`} className="block h-full origin-left bg-[var(--teal)]" initial={{ scaleX: timed ? 0 : 1 }} animate={{ scaleX: 1 }} transition={{ duration: timed ? SECONDS : 0, ease: "linear" }} />}
              </span>
            </button>
          ))}
        </div>
        <button type="button" onClick={() => (step === last ? finish.run() : go(step + 1))} className={`${PILL} whitespace-nowrap bg-[var(--ink)] text-white`}>
          {step === last ? finish.label : "Next"}
        </button>
      </nav>
    </div>
  );
}
