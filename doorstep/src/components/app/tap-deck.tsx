"use client";
import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion } from "motion/react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import type { Spot } from "@/lib/data";
import { LoadingScreen } from "./loading-screen";
import { EASE, PILL } from "./shared";

const BlockScene = dynamic(() => import("./block-scene").then((m) => m.BlockScene), { ssr: false });
const NAMES = ["Members", "Restaurants", "Join"];
/** Where the camera rests on each card. */
const CAMERA = [0, 0.3, 1];
const SECONDS = 9; // per card: the whole pitch reads in about thirty
export const LAST_STEP = NAMES.length - 1;

/** A three-card pitch over the neighbourhood. It moves on by itself; a tap skips ahead. */
export function TapDeck({ spot, step, go, cards }: { spot: Spot; step: number; go: (step: number) => void; cards: React.ReactNode[] }) {
  const reduce = useReducedMotion();
  const progress = useMotionValue(0);
  const [held, setHeld] = useState(false); // going back stops the clock
  const [mount, setMount] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const [ready, setReady] = useState(false);
  const done = useCallback(() => setDrawn(true), []);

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

  useEffect(() => {
    const flight = animate(progress, CAMERA[step], { duration: reduce ? 0 : 2.2, ease: [0.65, 0, 0.35, 1] });
    return () => flight.stop();
  }, [step, progress, reduce]);

  const timed = ready && !held && !reduce && step < LAST_STEP;
  useEffect(() => {
    if (!timed) return;
    const next = setTimeout(() => go(step + 1), SECONDS * 1000);
    return () => clearTimeout(next);
  }, [timed, step, go]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!ready) return;
      if ((e.target as HTMLElement).closest("a,button,input")) return;
      if (e.key === "ArrowRight" || e.key === " " || e.key === "Enter") { e.preventDefault(); go(Math.min(LAST_STEP, step + 1)); }
      if (e.key === "ArrowLeft") go(Math.max(0, step - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, go, ready]);

  // A tap anywhere that isn't a control moves the story on.
  const tap = (e: React.MouseEvent) => {
    if (step < LAST_STEP && !(e.target as HTMLElement).closest("a,button,input,label,[data-stop]")) go(step + 1);
  };

  return (
    <div onClick={tap} className="relative -mt-16 h-svh touch-manipulation overflow-hidden select-none">
      {mount && <BlockScene spot={spot} progress={progress} onReady={done} />}

      <AnimatePresence>
        {!ready && (
          <motion.div key="loading" data-stop role="status" exit={{ opacity: 0 }} transition={{ duration: 0.9, ease: EASE }} className="absolute inset-0 z-50 grid place-items-center bg-[var(--paper)] px-6 text-center">
            <LoadingScreen name={spot.name} drawn={drawn} />
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">
        {ready && (
          <motion.div key={step} initial={{ opacity: 0, y: 70, filter: "blur(12px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0, y: -50, filter: "blur(10px)" }} transition={{ duration: 0.6, ease: EASE }}
            className="pointer-events-none absolute inset-x-0 top-16 bottom-20 z-20 flex flex-col items-center justify-end overflow-y-auto px-4 lg:items-start lg:justify-center lg:px-8">
            <div className="pointer-events-auto w-full max-w-lg">{cards[step]}</div>
          </motion.div>
        )}
      </AnimatePresence>

      <nav data-stop aria-label="Pitch steps" className="absolute bottom-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full bg-[var(--surface)] p-1.5 shadow-[0_8px_30px_-12px_rgba(31,33,35,0.35)]">
        <button type="button" onClick={() => { setHeld(true); go(step - 1); }} disabled={step === 0} className="rounded-full px-3 py-2 text-sm whitespace-nowrap disabled:opacity-30">Back</button>
        <div className="flex items-center">
          {NAMES.map((name, i) => (
            <button key={name} type="button" onClick={() => go(i)} aria-label={name} aria-current={i === step ? "step" : undefined} className="grid h-8 place-items-center px-1">
              <span className="block h-2 w-10 overflow-hidden rounded-full bg-[var(--line)]">
                {i < step && <span className="block h-full bg-[var(--teal)]" />}
                {i === step && <motion.span key={`${timed}`} className="block h-full origin-left bg-[var(--teal)]" initial={{ scaleX: timed ? 0 : 1 }} animate={{ scaleX: 1 }} transition={{ duration: timed ? SECONDS : 0, ease: "linear" }} />}
              </span>
            </button>
          ))}
        </div>
        <button type="button" onClick={() => go(step === LAST_STEP ? 0 : step + 1)} className={`${PILL} !px-5 !py-2 whitespace-nowrap bg-[var(--ink)] text-[var(--paper)]`}>
          {step === LAST_STEP ? "Replay" : "Next"}
        </button>
      </nav>
    </div>
  );
}
