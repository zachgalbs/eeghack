"use client";
import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion } from "motion/react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import type { Spot } from "@/lib/data";
import type { Order } from "@/lib/stages";
import { CounterScreen } from "./counter-screen";
import { LoadingScreen } from "./loading-screen";
import { Rise } from "./rise";
import { EASE, PILL } from "./shared";

const BlockScene = dynamic(() => import("./block-scene").then((m) => m.BlockScene), { ssr: false });

const CHAPTERS = [
  { title: "Your neighbors are walking in with Bilt.", body: "" },
  { title: "Your block is already on it.", body: "These places nearby take Bilt members today." },
  { title: "A member heads your way.", body: "They scan your code at the register and order." },
  { title: "It arrives paid.", body: "The order, the fee and what you keep, on one screen." },
];
const NAMES = ["Start", "Your block", "A member", "Paid", "Neighbors", "About you", "Estimate", "Pilot"];
/** Where the camera rests on each step. */
const CAMERA = [0, 0.3, 0.64, 1, 1, 1, 1, 1];
export const LAST_STEP = NAMES.length - 1;

/** A full-screen story you tap through. Steps 4 and up are `panels` laid over the neighbourhood. */
/** `example` is an order built from the restaurant's real menu; without one, `exampleNote` says why none is shown. */
export function TapDeck({ spot, step, go, panels, example, exampleNote }: { spot: Spot; step: number; go: (step: number) => void; panels: React.ReactNode[]; example?: Order; exampleNote?: string }) {
  const reduce = useReducedMotion();
  const progress = useMotionValue(0);
  const [paid, setPaid] = useState(false);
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
    // the walk gets longer so you can follow the member the whole way
    const flight = animate(progress, CAMERA[step], { duration: reduce ? 0 : step === 2 ? 3.8 : 2.2, ease: [0.65, 0, 0.35, 1] });
    return () => flight.stop();
  }, [step, progress, reduce]);

  useEffect(() => {
    if (step !== 3) return;
    const ring = setTimeout(() => setPaid(true), 2200);
    return () => { clearTimeout(ring); setPaid(false); };
  }, [step]);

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

      <AnimatePresence>
        {step === 0 && ready && (
          <motion.div key="hero" exit={{ opacity: 0, y: -80, filter: "blur(12px)" }} transition={{ duration: 0.8, ease: EASE }} className="pointer-events-none absolute inset-0 z-20">
            <div className="bg-gradient-to-b from-[var(--paper)] via-[var(--paper)]/85 to-transparent px-5 pt-24 pb-24 text-center">
              <Rise text={CHAPTERS[0].title} className="mx-auto max-w-4xl text-5xl leading-[1.02] sm:text-7xl lg:text-8xl" />
              <motion.p initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9, duration: 1.2, ease: EASE }} className="mx-auto mt-4 max-w-md rounded-2xl bg-white/90 px-4 py-2 text-[var(--ink)] shadow-sm">
                {spot.name}, tap to follow one order from the block to your counter.
              </motion.p>
            </div>
            <motion.p aria-hidden initial={{ x: "12%", opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.4, duration: 1.8, ease: EASE }} className="poster absolute right-4 bottom-24 text-[11vw] sm:bottom-20 sm:text-[8vw] leading-none whitespace-nowrap text-[#7df5da] [text-shadow:0_2px_3px_rgba(4,38,32,0.9),0_0_28px_rgba(4,38,32,0.75)]">
              StuyTown
            </motion.p>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">
        {step >= 1 && step <= 3 && (
          <motion.div key={step} initial={{ opacity: 0, y: 70, filter: "blur(12px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0, y: -50, filter: "blur(10px)" }} transition={{ duration: 0.6, ease: EASE }}
            className={`absolute inset-x-4 z-20 max-w-lg rounded-[2rem] bg-[var(--teal-light)]/90 p-6 backdrop-blur-md sm:left-8 sm:p-8 ${step === 3 ? "top-20 sm:top-24" : "bottom-24"}`}>
            <p className="mono text-xs text-[var(--teal)]">0{step} / 03</p>
            <h2 className="mt-2 text-3xl leading-[1.05] sm:text-5xl">{CHAPTERS[step].title}</h2>
            <p className={`mt-3 text-[var(--muted-ink)] ${step === 3 ? "hidden sm:block" : ""}`}>{CHAPTERS[step].body}</p>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {step === 3 && (
          <motion.div key="counter" initial={{ opacity: 0, y: 120, rotate: 3 }} animate={{ opacity: 1, y: 0, rotate: 0 }} exit={{ opacity: 0, y: 120 }} transition={{ duration: 1.1, delay: reduce ? 0 : 0.5, ease: EASE }}
            className="absolute inset-x-4 bottom-20 z-20 mx-auto max-w-md lg:inset-x-auto lg:right-8 lg:bottom-1/2 lg:mx-0 lg:w-[26rem] lg:translate-y-1/2 [@media(max-height:640px)]:lg:scale-[0.78]">
            <CounterScreen name={spot.name} example scanning={!paid || !example} order={paid ? example : undefined} />
            {!example && <p data-stop className="mt-2 rounded-2xl bg-white p-3 text-sm text-[var(--miss)]">No example order shown: {exampleNote ?? "the menu has not loaded."}</p>}
          </motion.div>
        )}
      </AnimatePresence>

      {/* the later screens sit over the neighbourhood, softened */}
      <motion.div aria-hidden initial={false} animate={{ opacity: step >= 4 ? 1 : 0 }} transition={{ duration: 0.9 }} className="pointer-events-none absolute inset-0 z-20 bg-[var(--paper)]/80 backdrop-blur-lg" />
      <AnimatePresence mode="wait">
        {step >= 4 && (
          <motion.div key={step} initial={{ opacity: 0, y: 90, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -60, scale: 1.02 }} transition={{ duration: 0.6, ease: EASE }} className="absolute inset-0 z-20 overflow-y-auto">
            <div className="flex min-h-full flex-col justify-center pt-20 pb-24">{panels[step - 4]}</div>
          </motion.div>
        )}
      </AnimatePresence>

      <nav data-stop aria-label="Story steps" className="absolute bottom-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full bg-white p-1.5 shadow-[0_8px_30px_-12px_rgba(31,33,35,0.35)]">
        <button type="button" onClick={() => go(step - 1)} disabled={step === 0} className="rounded-full px-3 py-2 text-sm whitespace-nowrap disabled:opacity-30">Back</button>
        <div className="flex items-center">
          {NAMES.map((name, i) => (
            <button key={name} type="button" onClick={() => go(i)} aria-label={name} aria-current={i === step ? "step" : undefined} className="grid h-8 place-items-center px-1">
              <span className={`block h-2 rounded-full transition-all duration-500 ${i === step ? "w-6 bg-[var(--teal)]" : "w-2 bg-[var(--line)]"}`} />
            </button>
          ))}
        </div>
        <button type="button" onClick={() => go(step === LAST_STEP ? 0 : step + 1)} className={`${PILL} !px-5 !py-2 whitespace-nowrap bg-[var(--ink)] text-white`}>
          {step === LAST_STEP ? "Replay" : step === 0 ? "Tap to begin" : "Next"}
        </button>
      </nav>
    </div>
  );
}
