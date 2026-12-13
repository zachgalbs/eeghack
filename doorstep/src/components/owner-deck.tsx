"use client";
// The owner's pitch as a deck: one card at a time, a bar along the top that fills and moves it on,
// and a tap anywhere to go on sooner. The idea is Kate's (branch kate-storeowner-view); the look is
// this app's. Every figure is from the research or a published source, apart from the two the owner
// sets with the sliders.
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Handoff } from "@/components/handoff";
import { PRIMARY, SECONDARY, Sources } from "@/components/ui";
import { COSTS, payoff, PRICING, type Cite } from "@/lib/bilt-facts";
import { count, dateTime, type OwnerPitch } from "@/lib/backend";

/** How long a card stays before the deck moves on. */
const SECONDS = 7;
const LINK = "underline decoration-faint decoration-1 underline-offset-4";
const HUGE = "text-[5.5rem] font-bold leading-none tracking-tight tabular-nums";
const TITLE = "text-[1.75rem] leading-tight";
const usd = (n: number) => `${n < 0 ? "−" : ""}$${Math.abs(n).toLocaleString("en-US")}`;
const Cited = ({ of: [label, url] }: { of: Cite }) => <a className={LINK} href={url} target="_blank" rel="noreferrer">{label}</a>;

interface Slide {
  name: string;
  content: React.ReactNode;
  /** Stays until the owner moves on: it has something to read closely or to play with. */
  stays?: boolean;
}

const QUERY = "(prefers-reduced-motion: reduce)";
const useReducedMotion = () => useSyncExternalStore(
  (fn) => { const m = matchMedia(QUERY); m.addEventListener("change", fn); return () => m.removeEventListener("change", fn); },
  () => matchMedia(QUERY).matches,
  () => false,
);

export function OwnerDeck({ id, pitch }: { id: string; pitch: OwnerPitch }) {
  const slides = slidesFor(id, pitch);
  const last = slides.length - 1;
  // Someone who has already sent their details comes back to the last card, not the start.
  const [step, setStep] = useState(pitch.interested ? last : 0);
  const [held, setHeld] = useState(false); // going back, or touching a control, stops the clock
  const reduce = useReducedMotion();
  const go = useCallback((n: number) => setStep(Math.max(0, Math.min(last, n))), [last]);
  const slide = slides[step];

  const timed = !held && !reduce && !slide.stays && step < last;
  useEffect(() => {
    if (!timed) return;
    const next = setTimeout(() => go(step + 1), SECONDS * 1000);
    return () => clearTimeout(next);
  }, [timed, step, go]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("a,button,input,select,textarea")) return;
      if (e.key === "ArrowRight") go(step + 1);
      if (e.key === "ArrowLeft") { setHeld(true); go(step - 1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, go]);

  const CONTROL = "a,button,input,select,textarea,label,summary,[data-stop]";
  // Someone playing with a slider shouldn't have the card taken away.
  const hold = (e: React.PointerEvent) => { if ((e.target as HTMLElement).closest(CONTROL)) setHeld(true); };
  // A tap anywhere that isn't a control moves the story on.
  const tap = (e: React.MouseEvent) => { if (step < last && !(e.target as HTMLElement).closest(CONTROL)) go(step + 1); };

  return (
    <main className="fixed inset-0 mx-auto flex w-full max-w-md flex-col">
      <header className="px-4 pt-4">
        <div className="flex gap-1.5" role="progressbar" aria-label="Where you are in this page" aria-valuemin={1} aria-valuemax={slides.length} aria-valuenow={step + 1}>
          {slides.map(({ name }, i) => (
            <span key={name} className="deck-bar">
              {i < step && <span />}
              {i === step && <span key={`${step}-${timed}`} data-run={timed || undefined} style={{ animationDuration: `${SECONDS}s` }} />}
            </span>
          ))}
        </div>
        <p className="label mt-3 flex justify-between gap-3 px-1"><span className="truncate">Bilt, for {pitch.name}</span><span className="shrink-0 tabular-nums">{step + 1} of {slides.length}</span></p>
      </header>

      <div onClick={tap} onPointerDown={hold} className="flex flex-1 flex-col overflow-y-auto px-4 py-4">
        <section key={step} aria-label={slide.name} className="feed my-auto flex w-full flex-col">{slide.content}</section>
      </div>

      {step < last && (
        <nav aria-label="Pages" className="flex gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2">
          {step > 0 && <button type="button" onClick={() => { setHeld(true); go(step - 1); }} className={`${SECONDARY} !w-auto`}>Back</button>}
          <button type="button" onClick={() => go(step + 1)} className={PRIMARY}>{step === last - 1 ? "How to join" : "Next"}</button>
        </nav>
      )}
    </main>
  );
}

/** The cards, in order. One is left out when the research has nothing for it. */
function slidesFor(id: string, pitch: OwnerPitch): Slide[] {
  const { reputation, homesNearby, neighbors } = pitch;
  const slides: (Slide | false | undefined)[] = [
    { name: "Hello", content: <Hello pitch={pitch} /> },
    reputation && { name: "Your customers", content: <Customers {...reputation} /> },
    homesNearby !== undefined && { name: "Your street", content: <Homes homes={homesNearby} /> },
    neighbors.length > 0 && { name: "Your neighbours", content: <Neighbours pitch={pitch} /> },
    { name: "Does it pay?", stays: true, content: <Payoff /> },
    { name: "How it works", stays: true, content: <HowItWorks pitch={pitch} /> },
    { name: "Join", stays: true, content: <Join id={id} pitch={pitch} /> },
  ];
  return slides.filter((s): s is Slide => Boolean(s));
}

function Hello({ pitch }: { pitch: OwnerPitch }) {
  return (
    <>
      <p className="chip self-start">For {pitch.name}</p>
      <h1 className="mt-4 px-1 text-[2.25rem] leading-[1.1]">{pitch.headline}</h1>
      <p className="mt-6 px-1 text-muted">A minute on what Bilt could do for you. Tap to go on.</p>
    </>
  );
}

function Customers({ rating, reviewCount, quote }: NonNullable<OwnerPitch["reputation"]>) {
  return (
    <>
      <p className="label px-1">What your customers say</p>
      <p className={`${HUGE} mt-3 px-1`}>{rating.toFixed(1)}</p>
      <p className="mt-3 px-1 text-lg text-muted">stars from {reviewCount.toLocaleString("en-US")} Google reviews</p>
      {quote && <blockquote className="card mt-6 text-base leading-snug">“{quote}”</blockquote>}
    </>
  );
}

/** One dot for every hundred homes, so the number can be seen as well as read. */
function Homes({ homes }: { homes: number }) {
  const dots = Math.min(240, Math.round(homes / 100));
  return (
    <>
      <p className="label px-1">Who lives near you</p>
      <p className={`${HUGE} mt-3 px-1`}>{count(homes)}</p>
      <p className="mt-3 px-1 text-lg text-muted">homes within a 5 minute walk of your door</p>
      {dots > 0 && (
        <div className="card mt-6">
          <div aria-hidden className="flex flex-wrap gap-[7px]">
            {Array.from({ length: dots }, (_, i) => <span key={i} className="deck-dot" style={{ animationDelay: `${300 + i * 9}ms` }} />)}
          </div>
          <p className="mt-4 text-sm text-muted">Each dot is 100 homes, counted from New York City property records. They are homes, not Bilt members.</p>
        </div>
      )}
    </>
  );
}

function Neighbours({ pitch }: { pitch: OwnerPitch }) {
  return (
    <>
      <p className="label px-1">Already on Bilt near you</p>
      <h2 className={`${TITLE} mt-2 px-1`}>Your neighbours are already on Bilt.</h2>
      <div className="card mt-5">
        <ul className="space-y-4">
          {pitch.neighbors.map((n) => (
            <li key={n.name} className="flex items-baseline gap-3">
              <span className="min-w-0"><span className="block truncate text-base font-semibold">{n.name}</span><span className="text-sm text-muted">{n.category}</span></span>
              <span aria-hidden className="leader" />
              <span className="shrink-0 text-xs font-medium tabular-nums text-ink">{n.walkMinutes} min walk</span>
            </li>
          ))}
        </ul>
        {pitch.onlyNearby && <p className="mt-4 border-t border-line pt-4 font-semibold">None of the {pitch.onlyNearby.biltWithinTenMin} on Bilt within a 10 minute walk is a {pitch.onlyNearby.tags.join(" or ").toLowerCase()} restaurant.</p>}
      </div>
    </>
  );
}

const MOST_GUESTS = 60;

/** What is left each month against extra guests a week. The owner sets both numbers: nothing here is a forecast. */
function Payoff() {
  const [guests, setGuests] = useState(20);
  const [check, setCheck] = useState(30);
  const { left, breakEven } = payoff(check, guests);
  return (
    <>
      <p className="label px-1">Does it pay?</p>
      <h2 className={`${TITLE} mt-2 px-1`}>It pays for itself at {breakEven} extra {breakEven === 1 ? "guest" : "guests"} a week.</h2>
      <div className="card mt-5">
        <div className="grid grid-cols-2 gap-3">
          <Tile label="Bilt costs" value={usd(PRICING.monthly)} note="a month" />
          <Tile label="You’d have left" value={usd(left)} note={`a month, at ${guests} a week`} bad={left < 0} />
        </div>
        <PayoffChart check={check} guests={guests} />
        <Slider label="Extra guests a week" value={guests} min={0} max={MOST_GUESTS} onChange={setGuests} show={`${guests}`} />
        <Slider label="Your average check" value={check} min={8} max={150} onChange={setCheck} show={`$${check}`} />
      </div>
      <p className="mt-3 px-1 text-xs leading-snug text-muted">
        Move both to your own numbers: this is arithmetic, not a forecast. Food is taken off at a third of sales (<Cited of={COSTS.source} />), then Bilt’s {usd(PRICING.monthly)} a month (<Cited of={PRICING.source} />). Not counted: extra staff time, or any per-order fee.
      </p>
    </>
  );
}

function Tile({ label, value, note, bad = false }: { label: string; value: string; note: string; bad?: boolean }) {
  return (
    <div className="rounded-2xl bg-wash px-4 py-3">
      <p className="text-xs font-semibold text-muted">{label}</p>
      <p className={`mt-1 text-3xl font-bold leading-none tracking-tight tabular-nums ${bad ? "text-bad" : ""}`}>{value}</p>
      <p className="mt-1.5 text-xs text-muted">{note}</p>
    </div>
  );
}

/** A straight line: what is left each month as the guests go up, with a mark where the owner has the slider. */
function PayoffChart({ check, guests }: { check: number; guests: number }) {
  const W = 320, H = 132, pad = 6;
  const top = Math.max(payoff(check, MOST_GUESTS).left, 1), low = -PRICING.monthly;
  const x = (g: number) => pad + (g / MOST_GUESTS) * (W - 2 * pad);
  const y = (v: number) => pad + ((top - v) / (top - low)) * (H - 2 * pad);
  const here = payoff(check, guests).left;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-5 w-full" role="img" aria-label={`At ${guests} extra guests a week you would have ${usd(here)} left a month.`}>
      <line x1={pad} x2={W - pad} y1={y(0)} y2={y(0)} stroke="var(--color-faint)" strokeDasharray="2 4" />
      <text x={W - pad} y={y(0) - 6} textAnchor="end" fontSize="10" fill="var(--color-muted)">Breaks even</text>
      <line x1={x(0)} y1={y(low)} x2={x(MOST_GUESTS)} y2={y(top)} stroke="var(--color-ink)" strokeWidth="2.5" strokeLinecap="round" />
      <line x1={x(guests)} x2={x(guests)} y1={y(0)} y2={y(here)} stroke={here < 0 ? "var(--color-bad)" : "var(--color-accent)"} strokeWidth="2.5" />
      <circle cx={x(guests)} cy={y(here)} r="6.5" fill={here < 0 ? "var(--color-bad)" : "var(--color-accent)"} stroke="var(--color-sheet)" strokeWidth="2.5" />
    </svg>
  );
}

function Slider({ label, value, min, max, onChange, show }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void; show: string }) {
  return (
    <label className="mt-4 block">
      <span className="flex items-baseline justify-between gap-3"><span className="text-sm font-semibold text-muted">{label}</span><span className="text-xl font-bold tabular-nums">{show}</span></span>
      <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} className="deck-range mt-2 w-full" />
    </label>
  );
}

function HowItWorks({ pitch }: { pitch: OwnerPitch }) {
  return (
    <>
      <p className="label px-1">How Bilt works for a restaurant</p>
      <h2 className={`${TITLE} mt-2 px-1`}>Members who live nearby earn points when they eat with you.</h2>
      <div className="card mt-5">
        <ul className="space-y-3">
          <li>You apply on Bilt’s own site, and its team reviews it before anything goes live.</li>
          <li>Bilt’s <a className={LINK} href="https://www.bilt.com/terms/OS-merchant-terms" target="_blank" rel="noreferrer">merchant terms</a> say Bilt funds the rewards, and you can cancel at any time in writing, with no refund for that month.</li>
          <li>The price is Bilt’s to set: check it on <a className={LINK} href="https://business.bilt.com/dining" target="_blank" rel="noreferrer">its own site</a> before you apply.</li>
          {pitch.biltSystems.map((x) => (
            <li key={x.provider}><span className="font-semibold">You use {x.provider}.</span> {x.bilt === "partner" ? "Bilt has announced it as a partner." : "Bilt lists it among the systems it connects to."}</li>
          ))}
          {pitch.biltSystems.length > 0 && <li className="text-sm text-muted">Bilt says these connections arrive in phases from 2027.</li>}
        </ul>
      </div>
    </>
  );
}

function Join({ id, pitch }: { id: string; pitch: OwnerPitch }) {
  return (
    <>
      <Handoff id={id} pitch={pitch} />
      <div className="mt-4 px-1">
        <Sources checks={pitch.checks.filter((c) => c.part !== "bilt")} note={pitch.gatheredAt && `Gathered ${dateTime(pitch.gatheredAt)} from public sources. Homes nearby are from city property records, and are not a count of Bilt members. The headline was written by AI from these facts.`} />
      </div>
    </>
  );
}
