"use client";
import { motion, useReducedMotion } from "motion/react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState, useSyncExternalStore } from "react";
import HoldButton from "@/components/kokonutui/hold-button";
import { MaskRise, Odometer, OUT, StrikeReplace, WordStagger } from "@/components/app/text-fx";
import { BILT_CHECKED_AT, getSpot, SPOTS, type Spot } from "@/lib/data";
import { hourLabel, useResearch } from "@/lib/backend";
import { usePilot } from "@/lib/pilot";
import { MEMBERS, NYC_JOINED, PRICING, RESTAURANTS } from "@/lib/pitch";

// The map needs the browser, so it loads on the client only.
const MapDeck = dynamic(() => import("@/components/app/map-deck").then((m) => m.MapDeck), { ssr: false, loading: () => <div className="h-svh bg-[var(--paper)]" /> });

const noop = () => () => {};
const NAMES = ["New York", "Neighbourhood", "Restaurant", "Pilot", "Join"];
const STEPS = ["Accept the free-to-set-up pilot.", "Put your code on the counter.", "Members scan it, order and pay."];
const ON_BILT_NEARBY = SPOTS.filter((s) => s.status !== "missing").length;
const checkedOn = new Date(BILT_CHECKED_AT).toLocaleDateString("en-US", { month: "short", day: "numeric" });

export default function ReportPage() {
  const spot = getSpot(useParams<{ id: string }>().id);
  return spot ? <Report spot={spot} /> : <p className="p-6">This report link doesn’t match a restaurant. Ask your rep for a new QR code.</p>;
}

const EYEBROW = "mono text-[11px] tracking-[0.16em] text-[var(--muted-ink)] uppercase";
const H = "mt-2 text-[1.9rem] leading-[1.08] tracking-tight sm:text-4xl";
const NOTE = "mt-4 text-[11px] leading-relaxed text-[var(--muted-ink)]";

function Source({ of: [label, url] }: { of: readonly [string, string] }) {
  return <a href={url} target="_blank" rel="noreferrer" className="underline underline-offset-2">{label}</a>;
}

function Tile({ children, label, delay = 0 }: { children: React.ReactNode; label: string; delay?: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.div className="tile" initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: OUT, delay }}>
      <p className="tile-figure">{children}</p>
      <p className="mt-2 text-xs text-[var(--muted-ink)]">{label}</p>
    </motion.div>
  );
}

function Report({ spot }: { spot: Spot }) {
  const { advance, reached } = usePilot(spot.id);
  const origin = useSyncExternalStore(noop, () => window.location.origin, () => "");
  const { research } = useResearch(spot.id);
  const [step, setStep] = useState(0);
  useEffect(() => { advance("opened"); }, [advance]);
  const accepted = reached("accepted");
  const reduce = useReducedMotion();

  const city = (
    <section>
      <p className={EYEBROW}>Bilt · New York</p>
      <MaskRise as="h1" className={H} text="Bilt’s member network, in numbers." />
      <div className="mt-5 grid grid-cols-2 gap-2.5">
        <Tile label="Bilt members" delay={0.35}><Odometer value={MEMBERS.millions} suffix="M+" delay={0.4} /></Tile>
        <Tile label="restaurants have joined" delay={0.45}><Odometer value={RESTAURANTS.count} suffix="+" delay={0.5} /></Tile>
      </div>
      <p className="mt-5 text-sm text-[var(--muted-ink)]">Signing on in New York this November:</p>
      <ul className="mt-2.5 flex flex-wrap gap-2">
        {NYC_JOINED.map(([name, url], i) => (
          <motion.li key={name} initial={reduce ? false : { opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 300, damping: 24, delay: 0.9 + i * 0.09 }}>
            <a href={url} target="_blank" rel="noreferrer" className="inline-block rounded-full border border-[var(--line)] px-3.5 py-1.5 text-sm">{name}</a>
          </motion.li>
        ))}
      </ul>
      <p className={NOTE}>Sources: <Source of={MEMBERS.source} />, <Source of={RESTAURANTS.source} />; each name links to its announcement.</p>
    </section>
  );

  const block = (
    <section>
      <p className={EYEBROW}>Stuyvesant Town</p>
      <MaskRise className={H} text="Bilt is already around the corner." />
      <div className="mt-5 grid grid-cols-2 gap-2.5">
        <Tile label="restaurants nearby on Bilt (gold pins)" delay={0.35}><Odometer value={ON_BILT_NEARBY} delay={0.4} /></Tile>
        <Tile label="apartments in StuyTown and Peter Cooper Village" delay={0.45}><Odometer value={11200} suffix="+" delay={0.5} /></Tile>
      </div>
      <p className={NOTE}>Gold pins come from Bilt’s member app, checked {checkedOn}. Source for apartments: <Source of={["StuyTown", "https://www.stuytown.com/llms.txt"]} /></p>
    </section>
  );

  const quiet = research?.busyness?.quietWindows?.[0];
  const place = (
    <section>
      <p className={EYEBROW}>{spot.cuisine} · {spot.address}</p>
      <MaskRise className={H} text={spot.name} />
      {spot.rating != null && <p className="mt-2 text-sm">{spot.rating} ★ <span className="text-[var(--muted-ink)]">from {spot.reviews?.toLocaleString("en-US")} Google reviews</span></p>}
      {research?.summary?.headline && <WordStagger className="mt-4 rounded-2xl bg-[var(--teal-light)] px-4 py-3 text-[15px] leading-snug" text={research.summary.headline} delay={0.5} />}
      <ul className="mt-4 space-y-2.5">
        {(spot.reasons ?? []).map((r, i) => (
          <motion.li key={r} className="flex gap-3 text-[15px]" initial={reduce ? false : { opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.5, ease: OUT, delay: 0.8 + i * 0.13 }}>
            <span className="mt-2 size-1.5 shrink-0 rounded-full bg-[var(--gold)]" />{r}
          </motion.li>
        ))}
        {quiet && (
          <motion.li className="flex gap-3 text-[15px]" initial={reduce ? false : { opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.5, ease: OUT, delay: 1.2 }}>
            <span className="mt-2 size-1.5 shrink-0 rounded-full bg-[var(--gold)]" />Quietest: {quiet.days}, {hourLabel(quiet.startHour)} to {hourLabel(quiet.endHour)}.
          </motion.li>
        )}
      </ul>
      {research?.summary && <p className={NOTE}>Written by Claude from Google reviews, busy hours and the menu.</p>}
    </section>
  );

  const pilot = (
    <section>
      <p className={EYEBROW}>The pilot</p>
      <MaskRise className={H} text="Starting is simple." />
      <p className="mt-4 text-5xl leading-none tracking-tight"><StrikeReplace from={`$${PRICING.setup.toLocaleString("en-US")}`} to="$0" delay={0.7} /></p>
      <p className="mt-2 text-sm text-[var(--muted-ink)]">setup through {PRICING.waivedThrough}, then ${PRICING.monthly} a month.</p>
      <ol className="mt-5 space-y-2.5">
        {STEPS.map((t, i) => (
          <motion.li key={t} className="flex items-center gap-3 text-[15px]" initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: OUT, delay: 1.6 + i * 0.13 }}>
            <span className="mono grid size-7 shrink-0 place-items-center rounded-full border border-[var(--line)] text-xs">{i + 1}</span>{t}
          </motion.li>
        ))}
      </ol>
      <p className={NOTE}>Works with your current sales and reservation systems, Bilt says. Source: <Source of={PRICING.source} /></p>
    </section>
  );

  const join = (
    <section>
      {!accepted ? (
        <>
          <p className={EYEBROW}>{spot.name}</p>
          <MaskRise className={H} text="Ready when you are." />
          <p className="mt-3 text-[15px] text-[var(--muted-ink)]">Hold the button to start the pilot. Your counter code appears straight away.</p>
          <HoldButton variant="grey" holdDuration={1000} resetAfter={0} completeLabel="Pilot accepted" onHoldComplete={() => advance("accepted")} className="mt-5 h-14 w-full rounded-full text-base">
            Hold to start the pilot
          </HoldButton>
          <p className={NOTE}>Demo button: nothing is signed or charged.</p>
        </>
      ) : (
        <div className="text-center">
          <MaskRise className={H} text="You’re in." />
          <p className="mt-1 text-[15px] text-[var(--muted-ink)]">Your counter code. A member scans it to order.</p>
          <motion.div className="mx-auto mt-4 w-fit rounded-3xl border border-[var(--line)] p-4"
            initial={reduce ? false : { scale: 0.4, rotate: -8, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: 260, damping: 18, delay: 0.3 }}>
            {origin && <QRCodeSVG value={`${origin}/order/${spot.id}`} size={168} marginSize={3} fgColor="#0c0c0d" bgColor="#ffffff" className="rounded-xl" title="Member order link" />}
          </motion.div>
          <a href={`/order/${spot.id}`} target="_blank" rel="noreferrer" className="mt-4 flex h-12 w-full items-center justify-center rounded-full bg-[var(--ink)] text-sm font-medium text-[var(--paper)]">Try a member order</a>
          <Link href={`/counter/${spot.id}`} className="mt-2 flex h-12 w-full items-center justify-center rounded-full border border-[var(--line)] text-sm font-medium">Open the counter screen</Link>
        </div>
      )}
    </section>
  );

  return (
    <>
      <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between px-5 pt-4">
        <Link href="/classic" className="pointer-events-auto rounded-full bg-[var(--surface)]/90 px-3 py-1.5 text-sm font-semibold tracking-[0.22em] backdrop-blur">DOORSTEP</Link>
        <button type="button" onClick={() => setStep(NAMES.length - 1)} className="pointer-events-auto rounded-full bg-[var(--ink)] px-4 py-1.5 text-sm font-medium text-[var(--paper)]">Join</button>
      </header>
      <MapDeck spot={spot} step={step} go={setStep} names={NAMES} cards={[city, block, place, pilot, join]} />
    </>
  );
}
