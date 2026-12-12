"use client";
import { motion } from "motion/react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState, useSyncExternalStore } from "react";
import HoldButton from "@/components/kokonutui/hold-button";
import { LAST_STEP, TapDeck } from "@/components/app/tap-deck";
import { EASE, PILL, Roll, SPRING, TopBar } from "@/components/app/shared";
import { getSpot, type Spot } from "@/lib/data";
import { usePilot } from "@/lib/pilot";
import { MEMBERS, NEARBY_JOINED, NYC_JOINED, PRICING, RESTAURANTS } from "@/lib/pitch";

const noop = () => () => {};

export default function ReportPage() {
  const spot = getSpot(useParams<{ id: string }>().id);
  return spot ? <Report spot={spot} /> : <p className="p-6">This report link doesn’t match a restaurant. Ask your rep for a new QR code.</p>;
}

const CARD = "rounded-[2rem] bg-white/95 p-7 shadow-[0_20px_60px_-24px_rgba(4,38,32,0.45)] backdrop-blur-md sm:p-10";
const BIG = "display text-7xl leading-none tracking-tight tabular-nums text-[var(--ink)] sm:text-8xl";
const RULE = "mt-6 border-t border-[var(--line)] pt-6";
const STEPS = ["Accept the free-to-set-up pilot.", "Put your code on the counter.", "Members scan it, order and pay."];

function Source({ of: [label, url] }: { of: readonly [string, string] }) {
  return <a href={url} target="_blank" rel="noreferrer" className="underline underline-offset-2">{label}</a>;
}

function Report({ spot }: { spot: Spot }) {
  const { advance, reached } = usePilot(spot.id);
  const origin = useSyncExternalStore(noop, () => window.location.origin, () => "");
  const [step, setStep] = useState(0);
  useEffect(() => { advance("opened"); }, [advance]);
  const accepted = reached("accepted");

  const members = (
    <section className={CARD}>
      <p className="mono text-xs text-[var(--teal)]">{spot.name}</p>
      <p className={`${BIG} mt-6`}><Roll value={MEMBERS.millions} />M+</p>
      <h1 className="mt-4 text-3xl leading-tight sm:text-4xl">people are already Bilt members.</h1>
      <p className={`${RULE} leading-relaxed text-[var(--muted-ink)]`}>And 11,200+ apartments in StuyTown and Peter Cooper Village are your neighbors.</p>
      <p className="mt-6 text-xs text-[var(--muted-ink)]">Sources: <Source of={MEMBERS.source} />, <Source of={["StuyTown", "https://www.stuytown.com/llms.txt"]} /></p>
    </section>
  );
  const restaurants = (
    <section className={CARD}>
      <p className={BIG}><Roll value={RESTAURANTS.count} />+</p>
      <h2 className="mt-4 text-3xl leading-tight sm:text-4xl">restaurants have joined.</h2>
      {NEARBY_JOINED !== null && <p className="mt-3 text-xl"><Roll value={NEARBY_JOINED} /> of them are near you.</p>}
      <p className={`${RULE} text-sm text-[var(--muted-ink)]`}>Signing on in New York this November:</p>
      <ul className="mt-4 flex flex-wrap gap-2.5">
        {NYC_JOINED.map(([name, url], i) => (
          <motion.li key={name} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ ...SPRING, delay: 0.3 + i * 0.12 }}>
            <a href={url} target="_blank" rel="noreferrer" className="inline-block rounded-full bg-[var(--teal-light)] px-4 py-2 text-sm">{name}</a>
          </motion.li>
        ))}
      </ul>
      <p className="mt-6 text-xs text-[var(--muted-ink)]">Sources: <Source of={RESTAURANTS.source} />; each name links to its announcement.</p>
    </section>
  );
  const join = (
    <section className={CARD}>
      {!accepted ? (
        <>
          <h2 className="text-3xl leading-tight sm:text-4xl">Starting is simple.</h2>
          <ol className="mt-5 space-y-3">
            {STEPS.map((t, i) => (
              <motion.li key={t} className="flex items-center gap-3" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + i * 0.18, ease: EASE, duration: 0.8 }}>
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--teal)] text-sm text-white">{i + 1}</span>{t}
              </motion.li>
            ))}
          </ol>
          <p className="mt-5 rounded-2xl bg-[var(--teal-light)] px-4 py-3">
            <strong>$0 setup</strong> through {PRICING.waivedThrough} (normally ${PRICING.setup.toLocaleString("en-US")}), then ${PRICING.monthly} a month.
          </p>
          <HoldButton variant="grey" holdDuration={1000} resetAfter={0} completeLabel="Pilot accepted" onHoldComplete={() => advance("accepted")} className="mt-4 h-14 w-full rounded-full text-base">
            Hold to start the pilot
          </HoldButton>
          <p className="mt-3 text-xs text-[var(--muted-ink)]">Works with your current sales and reservation systems, Bilt says. Demo button: nothing is signed or charged. Source: <Source of={PRICING.source} /></p>
        </>
      ) : (
        <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, ease: EASE }} className="text-center">
          <h2 className="text-3xl">You’re in.</h2>
          <p className="mt-1 text-[var(--muted-ink)]">This is your counter code. A member scans it to order.</p>
          <div className="mx-auto mt-4 w-fit">{origin && <QRCodeSVG value={`${origin}/order/${spot.id}`} size={160} fgColor="#1f2123" title="Member order link" />}</div>
          <a href={`/order/${spot.id}`} target="_blank" rel="noreferrer" className={`${PILL} mt-4 w-full bg-[var(--ink)] text-white`}>Try a member order</a>
          <Link href={`/counter/${spot.id}`} className={`${PILL} mt-2 w-full bg-[var(--wash)]`}>Open the counter screen</Link>
        </motion.div>
      )}
    </section>
  );
  return (
    <>
      <TopBar links={[{ label: "Join", onClick: () => setStep(LAST_STEP) }]} />
      <TapDeck spot={spot} step={step} go={setStep} cards={[members, restaurants, join]} />
    </>
  );
}
