"use client";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useSyncExternalStore, ViewTransition } from "react";
import { EASE, PILL, Reveal, SPRING, StatusChip, TopBar } from "@/components/app/shared";
import { StreetLines } from "@/components/app/street-lines";
import { VisitLog } from "@/components/app/visit-log";
import { useBiltCheck, useResearch } from "@/lib/backend";
import { ResearchChecks } from "@/components/app/data-sources";
import { getSpot } from "@/lib/data";
import { usePilot } from "@/lib/pilot";
import { STAGES, type Stage } from "@/lib/stages";

const STEPS: Record<Stage, string> = { pitched: "QR shown", opened: "Report opened", accepted: "Pilot accepted", ordered: "Member ordered", graduated: "Sent to onboarding" };
const noop = () => () => {};

export default function Pitch() {
  const { id } = useParams<{ id: string }>();
  const spot = getSpot(id);
  const { pilot, reset, reached } = usePilot(id);
  const { research, error: researchError } = useResearch(id, true);
  const { data: bilt, error: biltError } = useBiltCheck(id);
  const origin = useSyncExternalStore(noop, () => window.location.origin, () => "");
  if (!spot) return <><TopBar /><p className="p-6">No restaurant with that ID. <Link href="/classic" className="underline">Back to the map</Link></p></>;
  const local = /localhost|127\.0\.0\.1/.test(origin);
  const at = pilot ? STAGES.indexOf(pilot.stage) : 0;

  return (
    <>
      <TopBar links={[{ href: "/classic", label: "Map" }, { href: `/brief/${spot.id}`, label: "Brief" }, { href: "/pipeline", label: "Pipeline" }]} />
      <main className="relative isolate mx-auto grid w-full max-w-5xl flex-1 content-center gap-6 px-4 py-10 lg:grid-cols-[1.2fr_1fr]">
        <StreetLines />
        <Reveal className="flex flex-col items-center rounded-[2.5rem] bg-[var(--surface)] p-8 text-center">
          <ViewTransition name={`spot-${spot.id}`} share="morph" default="none"><h1 className="text-4xl">{spot.name}</h1></ViewTransition>
          <p className="mt-2 text-[var(--muted-ink)]">Scan to see your counter.</p>
          <motion.div className="mt-7" initial={{ clipPath: "inset(0 0 100% 0)" }} animate={{ clipPath: "inset(0 0 0% 0)" }} transition={{ duration: 1.4, delay: 0.3, ease: EASE }}>
            {origin ? <QRCodeSVG value={`${origin}/report/${spot.id}`} size={232} marginSize={3} fgColor="#0c0c0d" bgColor="#ffffff" className="rounded-2xl" title={`Report link for ${spot.name}`} /> : <div className="size-58" />}
          </motion.div>
          <a href={`/report/${spot.id}`} target="_blank" rel="noreferrer" className={`${PILL} mt-7 bg-[var(--ink)] text-[var(--paper)]`}>Open the owner’s view</a>
          {local && <p className="mt-3 max-w-xs text-xs text-[var(--muted-ink)]">For a real phone, open this page at your computer’s network address.</p>}
        </Reveal>

        <Reveal delay={0.15} className="flex flex-col rounded-[2.5rem] bg-[var(--surface)] p-8">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-2xl">From the owner</h2><StatusChip status={spot.status} /></div>
          <p className="mt-2 text-xs text-[var(--muted-ink)]" aria-live="polite">
            {biltError ? <span role="alert" className="font-medium text-[var(--miss)]">LIVE BILT CHECK FAILED. {biltError} The status chip is from the saved list, not from now.</span>
              : !bilt ? "Checking Bilt live, through the Bilt Member MCP…" : !bilt.found ? "Bilt Member MCP, live just now: no listing matches this name."
              : <>Bilt Member MCP, live just now: listed{bilt.earnsPoints ? ", members earn points" : ", but members don’t earn points"}.{bilt.biltUrl && <> <a className="underline" href={bilt.biltUrl} target="_blank" rel="noreferrer">See it on Bilt</a></>}</>}
          </p>
          <div className="mt-5 rounded-2xl bg-[var(--wash)] p-4 text-sm" aria-live="polite">
            {research?.status === "ready" ? (
              <>
                <p className="mono text-xs text-[var(--teal)]">TALKING POINTS · RESEARCH READY</p>
                <p className="mt-1 font-medium">{research.summary?.headline ?? "No AI summary was written; see why below."}</p>
                {research.summary && <ul className="mt-2 list-disc space-y-1 pl-5 text-[var(--muted-ink)]">{research.summary.points.map((x) => <li key={x}>{x}</li>)}</ul>}
                <ResearchChecks checks={research.checks} className="mt-3 border-t border-[var(--line)] pt-3" />
              </>
            ) : research?.status === "failed" ? (
              <p role="alert" className="font-medium text-[var(--miss)]">RESEARCH FAILED. {research.error} The owner’s report will have no reviews, busy hours, menu or summary.</p>
            ) : researchError ? (
              <p role="alert" className="font-medium text-[var(--miss)]">RESEARCH NOT LOADING. {researchError}</p>
            ) : (
              <p className="text-[var(--muted-ink)]">Researching {spot.name}: reviews, busy hours and menu. Ready in about half a minute.</p>
            )}
          </div>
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
              <motion.p initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mb-3 rounded-2xl bg-[var(--wash)] p-4">Member order: ${pilot.order.total.toFixed(2)} <span className="text-sm text-[var(--muted-ink)]">paid through Bilt Checkout (staging), session {pilot.order.reference.slice(-8)}</span></motion.p>
            )}
          </AnimatePresence>
          {reached("accepted") && <Link href={`/graduate/${spot.id}`} className={`${PILL} bg-[var(--ink)] text-[var(--paper)]`}>Hand off to onboarding</Link>}
          <button onClick={reset} className="mt-3 self-center text-xs text-[var(--muted-ink)] underline">Reset this pitch</button>
        </Reveal>
        <VisitLog venueId={spot.id} name={spot.name} className="lg:col-span-2" />
      </main>
    </>
  );
}
