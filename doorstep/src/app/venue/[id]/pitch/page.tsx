"use client";
// Pitch mode: full screen, large type, facing the owner. No rep notes, and members only as counts and shares.
import { AnimatePresence, motion, useReducedMotion, type PanInfo } from "motion/react";
import { useParams, useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { MaskRise, Odometer } from "@/components/rep/text-fx";
import { factsFor, pct, windowLabel, type Facts } from "@/components/rep/facts";
import { RepMap, type Pin } from "@/components/rep/rep-map";
import { cuisineWord, EASE_OUT, PILL, price, Tag, type Source } from "@/components/rep/ui";
import { releaseVenue, useKeepClaim, usePartners, useRep, type Loaded, type Partner } from "@/lib/rep";
import { ESTIMATE, ONBOARDING_URL } from "@/mock/config";
import { hourLabel, isOpen, venueById, type Venue } from "@/mock/data";

const SCENES = ["Neighbours", "Members", "Who", "When", "Estimate", "Join"] as const;

export default function Pitch() {
  const v = venueById(useParams<{ id: string }>().id);
  if (!v) return <main className="rep grid min-h-svh place-items-center">No venue with that ID.</main>;
  return <PitchBody v={v} />;
}

function PitchBody({ v }: { v: Venue }) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [rep] = useRep();
  useKeepClaim(v.id, rep);
  const f = useMemo(() => factsFor(v), [v]);
  const partners = usePartners(v, "", 0.6);
  const [[step, dir], setStep] = useState<[number, number]>([0, 1]);
  const go = useCallback((n: number) => setStep(([s]) => [Math.max(0, Math.min(SCENES.length - 1, n)), n > s ? 1 : -1]), []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") go(step + 1);
      if (e.key === "ArrowLeft") go(step - 1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [go, step]);

  function swipe(_: unknown, info: PanInfo) {
    if (info.offset.x < -60 || info.velocity.x < -400) go(step + 1);
    else if (info.offset.x > 60 || info.velocity.x > 400) go(step - 1);
  }

  async function endVisit() {
    if (rep) await releaseVenue(v.id, rep, "ended").catch(() => {});
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    router.push("/");
  }

  const scenes = [
    <Neighbours key="a" v={v} f={f} partners={partners} />,
    <Members key="b" f={f} />,
    <Who key="c" v={v} f={f} />,
    <When key="d" v={v} f={f} />,
    <Estimate key="e" v={v} f={f} />,
    <Join key="f" v={v} onEnd={endVisit} />,
  ];

  return (
    <main className="rep fixed inset-0 flex flex-col overflow-hidden select-none">
      <header className="flex items-center justify-between px-5 pt-[max(1rem,env(safe-area-inset-top))]">
        <span className="text-[13px] font-semibold tracking-[0.35em]">BILT</span>
        <span className="truncate pl-4 text-sm text-[var(--muted-ink)]">for {v.name}</span>
      </header>

      <motion.div className="relative flex-1 touch-pan-y" drag={step < SCENES.length - 1 ? "x" : false} dragConstraints={{ left: 0, right: 0 }} dragElastic={0.18} onDragEnd={swipe}>
        <AnimatePresence initial={false} custom={dir} mode="popLayout">
          <motion.section
            key={step}
            custom={dir}
            variants={{
              in: (d: number) => ({ opacity: 0, x: reduce ? 0 : d * 60, filter: reduce ? "none" : "blur(8px)" }),
              on: { opacity: 1, x: 0, filter: "blur(0px)" },
              out: (d: number) => ({ opacity: 0, x: reduce ? 0 : d * -60, filter: reduce ? "none" : "blur(8px)" }),
            }}
            initial="in" animate="on" exit="out"
            transition={{ duration: reduce ? 0.15 : 0.6, ease: EASE_OUT }}
            className="absolute inset-0 flex flex-col overflow-y-auto px-5 pb-4 pt-6 md:px-12 md:pt-10"
            aria-roledescription="slide" aria-label={`${step + 1} of ${SCENES.length}: ${SCENES[step]}`}
          >
            {scenes[step]}
          </motion.section>
        </AnimatePresence>
      </motion.div>

      <nav aria-label="Pitch" className="flex items-center gap-3 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <button onClick={() => go(step - 1)} disabled={step === 0} className="h-11 rounded-full px-4 text-[15px] text-[var(--muted-ink)] disabled:opacity-30">Back</button>
        <div className="flex flex-1 gap-1.5">
          {SCENES.map((s, i) => (
            <button key={s} onClick={() => go(i)} aria-label={s} aria-current={i === step || undefined} className="h-6 flex-1">
              <span className="block h-[3px] overflow-hidden rounded-full bg-[var(--line)]">
                <motion.span className="block h-full bg-[var(--gold)]" initial={false} animate={{ scaleX: i <= step ? 1 : 0 }} style={{ originX: 0 }} transition={{ duration: reduce ? 0 : 0.5, ease: EASE_OUT }} />
              </span>
            </button>
          ))}
        </div>
        {step < SCENES.length - 1
          ? <button onClick={() => go(step + 1)} className={`${PILL} h-11 bg-[var(--ink)] text-[var(--paper)]`}>Next</button>
          : <span className="w-[72px]" />}
      </nav>
    </main>
  );
}

// ---- shared scene parts ----
const H = ({ text, delay = 0 }: { text: string; delay?: number }) => (
  <MaskRise as="h2" text={text} delay={delay} className="font-[family-name:var(--font-display)] text-[clamp(2.1rem,7.4vw,4.6rem)] leading-[1.02] tracking-[-0.01em]" />
);
const Fade = ({ children, delay = 0, className = "" }: { children: React.ReactNode; delay?: number; className?: string }) => (
  <motion.div className={className} initial={{ opacity: 0, y: 16, filter: "blur(6px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} transition={{ delay, duration: 0.7, ease: EASE_OUT }}>{children}</motion.div>
);
const Tags = ({ sources }: { sources: Source[] }) => <div className="mt-auto flex gap-3 pt-5">{sources.map((s, i) => <Tag key={i} source={s} />)}</div>;

// a. Neighbours already on Bilt
function Neighbours({ v, f, partners }: { v: Venue; f: Facts; partners: Loaded<Partner[]> }) {
  const pins: Pin[] = [
    ...f.neighbours.map((n) => ({ id: n.id, lat: n.lat, lng: n.lng, kind: n.bilt, label: n.name }) as Pin),
    { id: v.id, lat: v.lat, lng: v.lng, kind: "mine", label: v.name },
  ];
  const live = partners.state === "ok" ? partners.value.data : [];
  return (
    <>
      <H text="Your neighbours are already on Bilt." />
      <Fade delay={0.35} className="mt-5 min-h-[260px] flex-1 overflow-hidden rounded-[26px] border border-[var(--line)]">
        <RepMap center={v} pins={pins} interactive={false} fitPins className="h-full min-h-[260px]" />
      </Fade>
      <Fade delay={0.6} className="mt-4 text-lg text-[var(--muted-ink)]">
        {partners.state === "ok" && live.length > 0 && <>On Bilt within 0.6 mi right now: <span className="text-[var(--ink)]">{live.slice(0, 3).map((p) => p.name).join(", ")}</span>{live.length > 3 ? ` and ${live.length - 3} more` : ""}.</>}
        {partners.state === "loading" && "Checking Bilt for restaurants near you…"}
        {partners.state === "failed" && <span className="text-[var(--miss)]">Live Bilt check failed: {partners.message}</span>}
      </Fade>
      <Tags sources={["mock", { live: partners.state === "ok" ? partners.value.tool : "omnisearch" }]} />
    </>
  );
}

// b. Members around you: dots stream in ring by ring (1 dot = a group of members, placed at random in its ring)
function Members({ f }: { f: Facts }) {
  const reduce = useReducedMotion();
  const per = Math.max(10, Math.ceil(f.rings[20] / 220 / 10) * 10);
  const dots = useMemo(() => {
    let a = 7;
    const r = () => ((a = (a * 16807) % 2147483647) / 2147483647);
    const out: Array<{ x: number; y: number; ring: number }> = [];
    const bands: Array<[number, number, number, number]> = [[5, 0, f.rings[5], 0.2], [10, f.rings[5], f.rings[10], 0.55], [20, f.rings[10], f.rings[20], 1]];
    for (const [ring, lo, hi, outer] of bands) {
      const inner = ring === 5 ? 0.04 : ring === 10 ? 0.2 : 0.55;
      for (let i = 0; i < Math.round((hi - lo) / per); i++) {
        const t = Math.sqrt(inner * inner + r() * (outer * outer - inner * inner));
        const ang = r() * Math.PI * 2;
        out.push({ x: 50 + 47 * t * Math.cos(ang), y: 50 + 47 * t * Math.sin(ang), ring });
      }
    }
    return out;
  }, [f, per]);
  return (
    <>
      <H text="Bilt members live all around you." />
      <div className="mt-4 grid flex-1 items-center gap-6 md:grid-cols-[1fr_280px]">
        <svg viewBox="0 0 100 100" className="mx-auto aspect-square w-full max-w-[420px]" role="img" aria-label={`Members within 5, 10 and 20 minutes: ${f.rings[5]}, ${f.rings[10]}, ${f.rings[20]}`}>
          {[[1, 20], [0.55, 10], [0.2, 5]].map(([s, m]) => (
            <g key={m}>
              <motion.circle cx="50" cy="50" r={47 * s} fill="none" stroke="var(--line)" strokeDasharray="1 1.5" strokeWidth="0.35"
                initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: reduce ? 0 : 1.1, ease: EASE_OUT, delay: (m / 20) * 0.4 }} />
              <text x="50" y={50 - 47 * s + 3.4} textAnchor="middle" fontSize="2.6" fill="var(--muted-ink)">{m} min</text>
            </g>
          ))}
          {dots.map((d, i) => (
            <motion.circle key={i} cx={d.x} cy={d.y} r="0.75" fill={d.ring === 5 ? "var(--gold)" : d.ring === 10 ? "var(--gold-ink)" : "#8a7a58"}
              initial={{ opacity: 0, scale: 0 }} animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: reduce ? 0 : 0.4 + (d.ring === 5 ? 0 : d.ring === 10 ? 0.7 : 1.4) + (i % 60) * 0.012, duration: 0.4, ease: EASE_OUT }} />
          ))}
          <circle cx="50" cy="50" r="1.8" fill="var(--ink)" />
        </svg>
        <div className="grid grid-cols-3 gap-3 md:grid-cols-1">
          {[5, 10, 20].map((m, i) => (
            <Fade key={m} delay={0.4 + i * 0.7}>
              <p className="font-[family-name:var(--font-mono-doorstep)] text-[clamp(1.6rem,6vw,2.8rem)] leading-none"><Odometer value={f.rings[m]} delay={0.4 + i * 0.7} /></p>
              <p className="mt-1 text-sm text-[var(--muted-ink)]">within {m} min</p>
            </Fade>
          ))}
        </div>
      </div>
      <p className="mt-3 text-xs text-[var(--muted-ink)]">Each dot is about {per} members, placed at random within its ring.</p>
      <Tags sources={["mock"]} />
    </>
  );
}

// c. Who they are
function Who({ v, f }: { v: Venue; f: Facts }) {
  const reduce = useReducedMotion();
  const love = f.lovers[10] / Math.max(1, f.rings[10]);
  return (
    <>
      <H text={`${pct(love)} of them love ${cuisineWord(v.cuisine)}.`} />
      <Fade delay={0.3} className="mt-2 text-xl text-[var(--muted-ink)]">That&rsquo;s {f.lovers[10].toLocaleString()} people within a 10-minute walk.</Fade>
      <div className="mt-8 md:mt-12">
        <p className="rep-kicker">Price they&rsquo;re comfortable with</p>
        <div className="mt-4 grid grid-cols-4 items-end gap-3">
          {f.priceShare.map((s, i) => {
            const here = i + 1 === v.price;
            return (
              <div key={i} className="flex flex-col items-center gap-2">
                <span className={`font-[family-name:var(--font-mono-doorstep)] text-lg ${here ? "text-[var(--gold)]" : "text-[var(--muted-ink)]"}`}>{pct(s)}</span>
                <div className="flex h-40 w-full items-end md:h-56">
                  <motion.div className="w-full rounded-t-xl" style={{ height: `${Math.max(3, (s / Math.max(...f.priceShare)) * 100)}%`, background: here ? "var(--gold)" : "var(--wash-2)", originY: 1 }}
                    initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: reduce ? 0 : 0.5 + i * 0.08, duration: 0.8, ease: EASE_OUT }} />
                </div>
                <span className={`text-xl ${here ? "text-[var(--gold)]" : ""}`}>{price(i + 1)}{here && <span className="block text-center text-xs">you</span>}</span>
              </div>
            );
          })}
        </div>
      </div>
      <Tags sources={["mock"]} />
    </>
  );
}

// d. When they dine, over the venue's quiet hours
function When({ v, f }: { v: Venue; f: Facts }) {
  const reduce = useReducedMotion();
  const hours = Array.from({ length: 17 }, (_, i) => i + 7); // 7 a.m. to 11 p.m.
  const max = Math.max(...hours.map((h) => f.hourShare[h]));
  const quiet = (h: number) => f.quiet.some(([a, b]) => h >= a && h < b);
  return (
    <>
      <H text={`${pct(f.diningInQuiet)} of their meals out land in your quiet hours.`} />
      <div className="mt-8 flex-1">
        <div className="relative flex h-[42svh] max-h-[360px] items-end gap-[3px] md:gap-1.5">
          {hours.map((h, i) => (
            <div key={h} className="relative flex h-full flex-1 flex-col justify-end">
              {quiet(h) && <motion.div className="absolute inset-0 rounded-md bg-[color-mix(in_srgb,var(--gold)_14%,transparent)]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: reduce ? 0 : 1.1, duration: 0.6 }} />}
              <motion.div className="relative rounded-t-md" style={{ height: `${(f.hourShare[h] / max) * 100}%`, background: quiet(h) ? "var(--gold)" : "#3a3a3f", originY: 1 }}
                initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: reduce ? 0 : 0.3 + i * 0.035, duration: 0.7, ease: EASE_OUT }} />
              {isOpen(v, h) && (
                <motion.span className="absolute left-1/2 size-1.5 -translate-x-1/2 rounded-full bg-[var(--ink)]" style={{ bottom: `${v.busy[h]}%` }}
                  initial={{ opacity: 0 }} animate={{ opacity: 0.8 }} transition={{ delay: reduce ? 0 : 0.9 + i * 0.03 }} />
              )}
            </div>
          ))}
        </div>
        <div className="mt-2 flex justify-between text-xs text-[var(--muted-ink)]"><span>{hourLabel(7)}</span><span>{hourLabel(15)}</span><span>{hourLabel(23)}</span></div>
        <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-[var(--muted-ink)]">
          <span className="flex items-center gap-2"><span className="size-3 rounded-sm bg-[var(--gold)]" />Members dining, in your quiet hours</span>
          <span className="flex items-center gap-2"><span className="size-3 rounded-sm bg-[#3a3a3f]" />Members dining, other hours</span>
          <span className="flex items-center gap-2"><span className="size-1.5 rounded-full bg-[var(--ink)]" />How busy you are</span>
        </div>
        {f.quiet[0] && <p className="mt-4 text-lg">Your quiet hours: {f.quiet.map(windowLabel).join(", ")}</p>}
      </div>
      <Tags sources={["mock"]} />
    </>
  );
}

// e. Adjustable estimate
function Estimate({ v, f }: { v: Venue; f: Facts }) {
  const [reached, setReached] = useState(f.lovers[ESTIMATE.ringMinutes]);
  const [rate, setRate] = useState<number>(ESTIMATE.visitRatePct);
  const [check, setCheck] = useState<number>(ESTIMATE.averageCheck);
  const visits = Math.round((reached * rate) / 100);
  const monthly = visits * check;
  return (
    <>
      <p className="rep-kicker">Estimate · not a promise</p>
      <H text="What Bilt members could bring you each month." delay={0.05} />
      <div className="mt-6 grid flex-1 gap-8 md:grid-cols-2 md:items-center">
        <div className="space-y-7">
          <Slider label="Members reached" value={reached} min={0} max={Math.max(1000, f.rings[20])} step={10} onChange={setReached} show={reached.toLocaleString()}
            note={`${v.cuisine} lovers within ${ESTIMATE.ringMinutes} min: ${f.lovers[ESTIMATE.ringMinutes].toLocaleString()}`} />
          <Slider label="Visit at least once a month" value={rate} min={0.5} max={20} step={0.5} onChange={setRate} show={`${rate}%`} />
          <Slider label="Average check" value={check} min={8} max={150} step={1} onChange={setCheck} show={`$${check}`} />
        </div>
        <div>
          <p className="font-[family-name:var(--font-mono-doorstep)] text-[clamp(3rem,14vw,6.5rem)] leading-none text-[var(--gold)]"><Odometer value={monthly} prefix="$" /></p>
          <p className="mt-3 text-xl text-[var(--muted-ink)]">a month, from {visits.toLocaleString()} member visits</p>
          <p className="mt-4 text-sm text-[var(--muted-ink)]">Members reached × visit rate × average check. Move the sliders to your own numbers.</p>
        </div>
      </div>
      <Tags sources={["mock"]} />
    </>
  );
}

function Slider({ label, value, min, max, step, onChange, show, note }: { label: string; value: number; min: number; max: number; step: number; onChange: (n: number) => void; show: string; note?: string }) {
  return (
    <label className="block" onPointerDown={(e) => e.stopPropagation()}>
      <span className="flex items-baseline justify-between"><span className="text-lg">{label}</span><span className="font-[family-name:var(--font-mono-doorstep)] text-2xl">{show}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="rep-range mt-3 w-full" />
      {note && <span className="mt-1 block text-xs text-[var(--muted-ink)]">{note}</span>}
    </label>
  );
}

// f. Onboarding QR, then end the visit
function Join({ v, onEnd }: { v: Venue; onEnd: () => void }) {
  const url = ONBOARDING_URL(v.id);
  return (
    <div className="flex flex-1 flex-col items-center text-center">
      <H text="Scan to join Bilt." />
      <motion.div className="mt-8 rounded-[28px] bg-white p-5" initial={{ scale: 0.6, opacity: 0, rotate: -6 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 260, damping: 18, delay: 0.3 }}>
        <QRCodeSVG value={url} size={220} level="M" bgColor="#ffffff" fgColor="#0c0c0d" />
      </motion.div>
      <p className="mt-4 max-w-xs text-sm text-[var(--muted-ink)]">Placeholder link for the demo: {url}</p>
      <button onClick={onEnd} className={`${PILL} mt-auto h-14 w-full max-w-sm bg-[var(--gold)] text-[17px] text-black`}>End visit</button>
      <div className="mt-4 flex gap-3"><Tag source="mock" /></div>
    </div>
  );
}
