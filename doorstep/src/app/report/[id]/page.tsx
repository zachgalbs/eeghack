"use client";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState, useSyncExternalStore } from "react";
import HoldButton from "@/components/kokonutui/hold-button";
import { CounterScreen, FEE } from "@/components/app/counter-screen";
import { NeighborWall } from "@/components/app/neighbor-wall";
import { ResearchPanel } from "@/components/app/research-panel";
import { LAST_STEP, TapDeck } from "@/components/app/tap-deck";
import { EASE, PILL, Roll, SPRING, TopBar } from "@/components/app/shared";
import { useMenu, useResearch } from "@/lib/backend";
import { getSpot, type Spot } from "@/lib/data";
import { usePilot } from "@/lib/pilot";

const noop = () => () => {};

export default function ReportPage() {
  const spot = getSpot(useParams<{ id: string }>().id);
  return spot ? <Report spot={spot} /> : <p className="p-6">This report link doesn’t match a restaurant. Ask your rep for a new QR code.</p>;
}

function Slider({ label, value, set, min, max, step = 1, show }: { label: string; value: number; set: (n: number) => void; min: number; max: number; step?: number; show: string }) {
  return (
    <label className="block">
      <span className="flex justify-between text-sm"><span>{label}</span><span className="font-medium">{show}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => set(Number(e.target.value))} />
    </label>
  );
}

const TERMS = [
  "A counter QR code that Bilt members scan to order.",
  "No new hardware and no other payment provider.",
  "Bilt bills a percentage of member spend.",
  "Stop whenever you like. These are draft terms for this prototype.",
];

function Report({ spot }: { spot: Spot }) {
  const { pilot, advance, reached } = usePilot(spot.id);
  const origin = useSyncExternalStore(noop, () => window.location.origin, () => "");
  const [step, setStep] = useState(0);
  const [orders, setOrders] = useState(40);
  const { research, error: researchError } = useResearch(spot.id, true);
  // The example order in the walkthrough uses the first items of the restaurant's real menu, or is not shown.
  const { data: menu, error: menuError } = useMenu(spot.id, research?.status);
  const first = menu?.items.slice(0, 2).map((i) => ({ ...i, quantity: 1 })) ?? [];
  const example = first.length ? { items: first, total: first.reduce((t, i) => t + i.price, 0), payment: "bilt_checkout_staging" as const, reference: "" } : undefined;
  // Average check starts from the median price on the restaurant's own menu. With no menu it is the owner's to set.
  const menuCheck = research?.menu ? Math.max(5, Math.round(research.menu.medianPriceCents / 100)) : null;
  const [checkSet, setCheck] = useState<number | null>(null);
  const check = checkSet ?? menuCheck ?? 15;
  const [fee, setFee] = useState(FEE * 100);
  useEffect(() => { advance("opened"); }, [advance]);
  const gross = orders * check * 4;
  const cost = (gross * fee) / 100;
  const accepted = reached("accepted");

  const estimate = (
      <section className="mx-auto grid w-full max-w-5xl gap-6 px-5 lg:grid-cols-2 lg:gap-10">
        <div>
          <h2 className="text-3xl sm:text-4xl">What a month could look like.</h2>
          <p className="mt-3 text-[var(--muted-ink)]">Move the sliders. These are your assumptions, not a promise or a Bilt quote.</p>
          <div className="mt-5 space-y-3 sm:mt-8 sm:space-y-4">
            <Slider label="Member orders a week (your assumption)" value={orders} set={setOrders} min={5} max={200} step={5} show={`${orders}`} />
            <Slider label={checkSet !== null ? "Average check (set by you)" : menuCheck ? "Average check (median price on your menu)" : "Average check (no menu price found: your assumption)"} value={check} set={setCheck} min={5} max={80} show={`$${check}`} />
            <Slider label="Fee on member spend (assumed, not a Bilt rate)" value={fee} set={setFee} min={1} max={20} show={`${fee}%`} />
          </div>
        </div>
        <div className="self-end rounded-[2.5rem] bg-white p-6 sm:p-8">
          <p className="text-sm text-[var(--muted-ink)]">You keep, over four weeks</p>
          <p className="poster mt-2 text-6xl text-[var(--teal)] sm:text-8xl"><Roll value={gross - cost} prefix="$" /></p>
          <dl className="mt-4 space-y-2 border-t border-[var(--line)] pt-4 text-sm sm:mt-6">
            <div className="flex justify-between"><dt>Member sales</dt><dd><Roll value={gross} prefix="$" /></dd></div>
            <div className="flex justify-between text-[var(--muted-ink)]"><dt>Fee</dt><dd><Roll value={cost} prefix="$" /></dd></div>
          </dl>
        </div>
      </section>
  );
  const pilotPanel = (
      <section className="mx-auto w-full max-w-5xl px-5">
        <h2 className="text-center text-3xl sm:text-4xl">{accepted ? "Your counter is live." : "Try it before you sign up."}</h2>
        <AnimatePresence mode="wait" initial={false}>
          {!accepted ? (
            <motion.div key="terms" exit={{ opacity: 0, y: -30 }} transition={{ duration: 0.4 }} className="mx-auto mt-8 max-w-md rounded-[2.5rem] bg-white p-8">
              <ul className="space-y-3 text-sm">
                {TERMS.map((t, i) => (
                  <motion.li key={t} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1, ease: EASE, duration: 1 }} className="border-b border-[var(--line)] pb-3">{t}</motion.li>
                ))}
              </ul>
              <HoldButton variant="grey" holdDuration={1400} resetAfter={0} completeLabel="Pilot accepted" onHoldComplete={() => advance("accepted")} className="mt-6 h-14 w-full rounded-full text-base">
                Hold to accept the pilot
              </HoldButton>
            </motion.div>
          ) : (
            <motion.div key="live" initial={{ opacity: 0, y: 60 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1.3, ease: EASE }} className="mt-8 grid items-start gap-4 lg:grid-cols-[1.5fr_1fr]">
              <CounterScreen name={spot.name} order={pilot?.order} />
              <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ ...SPRING, delay: 0.3 }} className="rounded-[2.25rem] bg-white p-7 text-center">
                <p className="text-xl">Your counter code</p>
                <p className="text-sm text-[var(--muted-ink)]">A member scans this to order.</p>
                <div className="mx-auto mt-5 w-fit">{origin && <QRCodeSVG value={`${origin}/order/${spot.id}`} size={180} fgColor="#1f2123" title="Member order link" />}</div>
                <a href={`/order/${spot.id}`} target="_blank" rel="noreferrer" className={`${PILL} mt-5 w-full bg-[var(--ink)] text-white`}>Open the member’s view</a>
                <Link href={`/counter/${spot.id}`} className={`${PILL} mt-2 w-full bg-[var(--wash)]`}>Full-screen counter</Link>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
  );
  return (
    <>
      <TopBar links={[{ label: "How it works", onClick: () => setStep(1) }, { label: "Pilot", onClick: () => setStep(LAST_STEP) }]} />
      <TapDeck spot={spot} step={step} go={setStep} example={example} exampleNote={menuError || menu?.problem} panels={[<NeighborWall key="near" spot={spot} />, <ResearchPanel key="about" spot={spot} research={research} error={researchError} />, estimate, pilotPanel]} />
    </>
  );
}
