"use client";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useSyncExternalStore, ViewTransition } from "react";
import { EASE, PILL, Reveal, SPRING, StatusChip, TopBar } from "@/components/app/shared";
import { StreetLines } from "@/components/app/street-lines";
import { getSpot } from "@/lib/data";
import { usePilot } from "@/lib/pilot";
import { STAGES, type Stage } from "@/lib/stages";

const STEPS: Record<Stage, string> = { pitched: "QR shown", opened: "Report opened", accepted: "Pilot accepted", ordered: "Member ordered", graduated: "Sent to onboarding" };
const noop = () => () => {};

export default function Pitch() {
  const { id } = useParams<{ id: string }>();
  const spot = getSpot(id);
  const { pilot, reset, reached } = usePilot(id);
  const origin = useSyncExternalStore(noop, () => window.location.origin, () => "");
  if (!spot) return <><TopBar /><p className="p-6">No restaurant with that ID. <Link href="/" className="underline">Back to the map</Link></p></>;
  const local = /localhost|127\.0\.0\.1/.test(origin);
  const at = pilot ? STAGES.indexOf(pilot.stage) : 0;

  return (
    <>
      <TopBar links={[{ href: "/", label: "Map" }, { href: `/brief/${spot.id}`, label: "Brief" }]} />
      <main className="relative isolate mx-auto grid w-full max-w-5xl flex-1 content-center gap-6 px-4 py-10 lg:grid-cols-[1.2fr_1fr]">
        <StreetLines />
        <Reveal className="flex flex-col items-center rounded-[2.5rem] bg-white p-8 text-center">
          <ViewTransition name={`spot-${spot.id}`} share="morph" default="none"><h1 className="text-4xl">{spot.name}</h1></ViewTransition>
          <p className="mt-2 text-[var(--muted-ink)]">Scan to see your counter.</p>
          <motion.div className="mt-7" initial={{ clipPath: "inset(0 0 100% 0)" }} animate={{ clipPath: "inset(0 0 0% 0)" }} transition={{ duration: 1.4, delay: 0.3, ease: EASE }}>
            {origin ? <QRCodeSVG value={`${origin}/report/${spot.id}`} size={232} fgColor="#1f2123" title={`Report link for ${spot.name}`} /> : <div className="size-58" />}
          </motion.div>
          <a href={`/report/${spot.id}`} target="_blank" rel="noreferrer" className={`${PILL} mt-7 bg-[var(--ink)] text-white`}>Open the owner’s view</a>
          {local && <p className="mt-3 max-w-xs text-xs text-[var(--muted-ink)]">For a real phone, open this page at your computer’s network address.</p>}
        </Reveal>

        <Reveal delay={0.15} className="flex flex-col rounded-[2.5rem] bg-white p-8">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-2xl">From the owner</h2><StatusChip status={spot.status} /></div>
          <ol className="mt-6 flex-1">
            {STAGES.map((s, i) => (
              <li key={s} className="flex gap-4">
                <span className="flex flex-col items-center">
                  <motion.span className="mt-1 size-3 rounded-full" animate={{ backgroundColor: i <= at ? "#0d7268" : "#d5e2e0", scale: i === at ? 1.5 : 1 }} transition={SPRING} />
                  {i < STAGES.length - 1 && <span className="relative my-1 w-px flex-1 bg-[var(--line)]"><motion.span className="absolute inset-0 origin-top bg-[var(--teal)]" initial={{ scaleY: 0 }} animate={{ scaleY: i < at ? 1 : 0 }} transition={{ duration: 1, ease: EASE }} /></span>}
                </span>
                <p className={`pb-6 ${i <= at ? "" : "text-[var(--muted-ink)]"}`}>{STEPS[s]}</p>
              </li>
            ))}
          </ol>
          <AnimatePresence>
            {pilot?.order && (
              <motion.p initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mb-3 rounded-2xl bg-[var(--wash)] p-4">Member order: ${pilot.order.total.toFixed(2)}</motion.p>
            )}
          </AnimatePresence>
          {reached("accepted") && <Link href={`/graduate/${spot.id}`} className={`${PILL} bg-[var(--ink)] text-white`}>Hand off to onboarding</Link>}
          <button onClick={reset} className="mt-3 self-center text-xs text-[var(--muted-ink)] underline">Reset demo</button>
        </Reveal>
      </main>
    </>
  );
}
