"use client";
// Pitch mode: full screen, large type, facing the owner. No rep notes, and members only as counts and shares.
// Preview mode is the same scenes and numbers for the rep alone: a banner, and no claim touch, release or fullscreen.
import { AnimatePresence, motion, useReducedMotion, type PanInfo } from "motion/react";
import { useParams, useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Odometer } from "@/components/rep/text-fx";
import { factsFor, pct, windowLabel, type Facts } from "@/components/rep/facts";
import { RepMap, type Pin } from "@/components/rep/rep-map";
import { cuisineWord, EASE_OUT, price, Tag, type Source } from "@/components/rep/ui";
import { releaseVenue, useKeepClaim, useShowSources, usePartners, useRep, type Loaded, type Partner } from "@/lib/rep";
import { COSTS, MEMBERS, NYC_JOINED, PARTNERS, payoff, PRICING, RESTAURANTS, TYPICAL_TIP, type Cite } from "@/lib/bilt-facts";
import { ONBOARDING_URL } from "@/mock/config";
import { averageCheck, peersFor, type Peer } from "@/mock/peers";
import { hourLabel, isOpen, type BiltSpot, type Venue } from "@/mock/data";
import { useVenue } from "@/lib/venues";

const SCENES = ["Neighbours", "Members", "Who", "When", "Numbers", "Payoff", "Join"] as const;

export function Pitch({ preview = false }: { preview?: boolean }) {
  const found = useVenue(useParams<{ id: string }>().id);
  if (found.state === "loading") return <main className="rep grid min-h-svh place-items-center text-[var(--muted-ink)]">Loading…</main>;
  if (found.state !== "ok") return <main className="rep grid min-h-svh place-items-center">{found.state === "failed" ? found.message : "No lead with that ID."}</main>;
  return <PitchBody v={found.venue} onBilt={found.onBilt} preview={preview} />;
}

function PitchBody({ v, onBilt, preview }: { v: Venue; onBilt: BiltSpot[]; preview: boolean }) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [rep] = useRep();
  useKeepClaim(v.id, preview ? null : rep);
  useShowSources(); // keeps the source tags shown or hidden as the rep last chose
  const f = useMemo(() => factsFor(v, onBilt), [v, onBilt]);
  const peers = useMemo(() => peersFor(v), [v]);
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
    if (preview) return router.push(`/venue/${v.id}`);
    if (rep) await releaseVenue(v.id, rep, "ended").catch(() => {});
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    router.push("/");
  }

  const scenes = [
    <Neighbours key="a" v={v} f={f} partners={partners} />,
    <Members key="b" v={v} f={f} />,
    <Who key="c" v={v} f={f} />,
    <When key="d" v={v} f={f} />,
    <Numbers key="e" v={v} projected={peers.projected} />,
    <Payoff key="f" v={v} {...peers} />,
    <Join key="g" v={v} />,
  ];

  return (
    <main className="rep column fixed inset-0 flex flex-col overflow-hidden select-none">
      {preview && (
        <div role="status" className="z-40 flex items-center justify-between gap-3 bg-[var(--ink)] px-4 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] text-sm text-white">
          <span>Preview. The venue can&rsquo;t see this.</span>
          <button onClick={endVisit} className="shrink-0 rounded-full bg-white/15 px-3 py-1">Exit</button>
        </div>
      )}
      <header className="z-30 flex items-center justify-between gap-3 bg-white px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <span className="text-lg font-semibold tracking-[0.18em]">BILT</span>
        <span className="truncate rounded-full bg-white px-3 py-1.5 text-sm shadow-[var(--float)]">for {v.name}</span>
      </header>

      <motion.div className="relative flex-1 touch-pan-y" drag={step < SCENES.length - 1 ? "x" : false} dragConstraints={{ left: 0, right: 0 }} dragElastic={0.18} onDragEnd={swipe}>
        <AnimatePresence initial={false} custom={dir} mode="popLayout">
          <motion.section
            key={step}
            custom={dir}
            variants={{
              in: (d: number) => ({ opacity: 0, x: reduce ? 0 : d * 40 }),
              on: { opacity: 1, x: 0 },
              out: (d: number) => ({ opacity: 0, x: reduce ? 0 : d * -40 }),
            }}
            initial="in" animate="on" exit="out"
            transition={{ duration: reduce ? 0.15 : 0.6, ease: EASE_OUT }}
            className="absolute inset-0 flex flex-col overflow-y-auto px-5 pb-24 pt-5"
            aria-roledescription="slide" aria-label={`${step + 1} of ${SCENES.length}: ${SCENES[step]}`}
          >
            {scenes[step]}
          </motion.section>
        </AnimatePresence>
      </motion.div>

      <nav aria-label="Pitch steps" className="absolute bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-white p-1.5 shadow-[0_8px_30px_-12px_rgba(31,33,35,0.35)]">
        <button onClick={() => go(step - 1)} disabled={step === 0} className="rounded-full px-3 py-2 text-sm whitespace-nowrap disabled:opacity-30">Back</button>
        <div className="flex items-center">
          {SCENES.map((s, i) => (
            <button key={s} onClick={() => go(i)} aria-label={s} aria-current={i === step ? "step" : undefined} className="grid h-8 place-items-center px-0.5">
              <span className="block h-2 w-5 overflow-hidden rounded-full bg-[var(--line)]">
                <motion.span className="block h-full bg-[var(--teal)]" initial={false} animate={{ scaleX: i <= step ? 1 : 0 }} style={{ originX: 0 }} transition={{ duration: reduce ? 0 : 0.5, ease: EASE_OUT }} />
              </span>
            </button>
          ))}
        </div>
        <button onClick={() => (step === SCENES.length - 1 ? endVisit() : go(step + 1))} className="inline-flex items-center justify-center whitespace-nowrap rounded-full bg-[var(--ink)] px-5 py-2 text-sm font-medium text-white transition-transform hover:-translate-y-0.5 active:scale-[0.97]">
          {step === SCENES.length - 1 ? (preview ? "Exit preview" : "End visit") : "Next"}
        </button>
      </nav>
    </main>
  );
}

// ---- shared scene parts ----
// Headlines sit still; each scene's one moving part is its chart.
const H = ({ text }: { text: string; delay?: number }) => (
  <h2 className="font-[family-name:var(--font-display)] text-3xl leading-tight">{text}</h2>
);
const Fade = ({ children, delay = 0, className = "" }: { children: React.ReactNode; delay?: number; className?: string }) => (
  <motion.div className={className} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: delay / 2, duration: 0.4 }}>{children}</motion.div>
);
const Tags = ({ sources }: { sources: Source[] }) => <div className="mt-auto flex flex-wrap gap-x-3 gap-y-1.5 pt-5">{sources.map((s, i) => <Tag key={i} source={s} />)}</div>;

// a. Neighbours already on Bilt
function Neighbours({ v, f, partners }: { v: Venue; f: Facts; partners: Loaded<Partner[]> }) {
  const pins: Pin[] = [
    ...f.neighbours.map((n) => ({ id: n.id, lat: n.lat, lng: n.lng, kind: n.bilt, label: n.name }) as Pin),
    { id: v.id, lat: v.lat, lng: v.lng, kind: "mine", label: v.name },
  ];
  const live = partners.state === "ok" ? partners.value.data : [];
  return (
    <>
      <Fade delay={0} className="rep-glow -mx-5 -mt-5 min-h-[300px] flex-1 overflow-hidden">
        <RepMap center={v} pins={pins} interactive={false} fitPins className="h-full min-h-[300px]" />
      </Fade>
      <div className={`${CARD} relative -mt-16`}>
      <p className="mono text-xs">{v.name}</p>
      <div className="mt-3"><H text="Your neighbours are already on Bilt." delay={0.2} /></div>
      <ul className="mt-4 space-y-2 border-t border-[var(--line)] pt-4 text-sm">
        <li className="flex items-center gap-2"><span className="size-3 rounded-full bg-[var(--glow)] shadow-[0_0_10px_3px_var(--glow)]" />On Bilt</li>
        <li className="flex items-center gap-2"><span className="size-3 rounded-full border-2 border-[var(--ink)] bg-white shadow" />You</li>
      </ul>
      <Fade delay={0.6} className="mt-4 text-[var(--muted-ink)]">
        {partners.state === "ok" && live.length > 0 && <>On Bilt within 0.6 mi right now: <span className="text-[var(--ink)]">{live.slice(0, 3).map((p) => p.name).join(", ")}</span>{live.length > 3 ? ` and ${live.length - 3} more` : ""}.</>}
        {partners.state === "loading" && "Checking Bilt for restaurants near you…"}
        {partners.state === "failed" && <span className="text-[var(--miss)]">Live Bilt check failed: {partners.message}</span>}
      </Fade>
      <Fade delay={0.8} className="mt-2 text-sm text-[var(--muted-ink)]">
        <Cited of={RESTAURANTS.source} /> counts {RESTAURANTS.count.toLocaleString()}+ restaurants on Bilt nationally, and New York groups such as{" "}
        {NYC_JOINED.slice(0, 3).map((c, i) => <span key={c[0]}>{i > 0 && ", "}<Cited of={c} /></span>)} are signing on.
      </Fade>
      <Tags sources={[{ cited: "Bilt listings" }, { live: partners.state === "ok" ? partners.value.tool : "omnisearch" }, { cited: "Points Guy, Bilt" }]} />
      </div>
    </>
  );
}

// b. Member demand: members who love this cuisine, ring by ring (1 dot = a group of them, placed at random in its ring)
function Members({ v, f }: { v: Venue; f: Facts }) {
  const reduce = useReducedMotion();
  const per = Math.max(1, Math.ceil(f.lovers[20] / 220 / 5) * 5);
  const dots = useMemo(() => {
    let a = 7;
    const r = () => ((a = (a * 16807) % 2147483647) / 2147483647);
    const out: Array<{ x: number; y: number; ring: number }> = [];
    const bands: Array<[number, number, number, number]> = [[5, 0, f.lovers[5], 0.2], [10, f.lovers[5], f.lovers[10], 0.55], [20, f.lovers[10], f.lovers[20], 1]];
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
      <H text={`Bilt members who love ${cuisineWord(v.cuisine)} live all around you.`} />
      <div className="mt-4 grid flex-1 items-center gap-6 md:grid-cols-[1fr_280px]">
        <svg viewBox="0 0 100 100" className="mx-auto aspect-square w-full max-w-[420px] overflow-visible" role="img" aria-label={`Members who love ${cuisineWord(v.cuisine)} within 5, 10 and 20 minutes: ${f.lovers[5]}, ${f.lovers[10]}, ${f.lovers[20]}`}>
          {[[1, 20], [0.55, 10], [0.2, 5]].map(([s, m]) => (
            <g key={m}>
              <motion.circle cx="50" cy="50" r={47 * s} fill="none" stroke="var(--line)" strokeDasharray="1 1.5" strokeWidth="0.35"
                initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: reduce ? 0 : 1.1, ease: EASE_OUT, delay: (m / 20) * 0.4 }} />
              <text x="50" y={50 - 47 * s + 3.4} textAnchor="middle" fontSize="2.6" fill="var(--muted-ink)">{m} min</text>
            </g>
          ))}
          <defs><filter id="member-glow" x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur stdDeviation="0.7" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter></defs>
          {dots.map((d, i) => (
            <motion.circle key={i} cx={d.x} cy={d.y} r="0.75" filter={d.ring === 5 ? "url(#member-glow)" : undefined} fill={d.ring === 5 ? "var(--glow)" : d.ring === 10 ? "var(--teal)" : "var(--grey)"}
              initial={{ opacity: 0, scale: 0 }} animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: reduce ? 0 : 0.4 + (d.ring === 5 ? 0 : d.ring === 10 ? 0.7 : 1.4) + (i % 60) * 0.012, duration: 0.4, ease: EASE_OUT }} />
          ))}
          <circle cx="50" cy="50" r="1.8" fill="var(--ink)" />
        </svg>
        <div className="grid grid-cols-3 gap-3 md:grid-cols-1">
          {[5, 10, 20].map((m, i) => (
            <Fade key={m} delay={0.4 + i * 0.7}>
              <p className="display text-4xl leading-none tabular-nums text-[var(--headline)]"><Odometer value={f.lovers[m]} delay={0.4 + i * 0.7} /></p>
              <p className="mt-1 text-sm text-[var(--muted-ink)]">within {m} min</p>
            </Fade>
          ))}
        </div>
      </div>
      <p className="mt-3 text-xs text-[var(--muted-ink)]">Each dot is about {per} {per === 1 ? "member" : "members"} who love {cuisineWord(v.cuisine)}, placed at random within its ring. {MEMBERS.millions}M+ are members in all (<Cited of={MEMBERS.source} />).</p>
      <Tags sources={["mock", { cited: "Bilt" }]} />
    </>
  );
}

// c. Who they are
function Who({ v, f }: { v: Venue; f: Facts }) {
  const reduce = useReducedMotion();
  return (
    <>
      <H text={`${pct(f.loversAtOrAbovePrice)} of them usually spend ${price(v.price)} or more.`} />
      <Fade delay={0.3} className="mt-2 text-xl text-[var(--muted-ink)]">Of the {f.lovers[10].toLocaleString()} members within a 10-minute walk who love {cuisineWord(v.cuisine)}.</Fade>
      <div className="mt-8 md:mt-12">
        <p className="rep-kicker">What they usually spend, against your {price(v.price)}</p>
        <div className="mt-4 grid grid-cols-4 items-end gap-3">
          {f.lovePriceShare.map((s, i) => {
            const here = i + 1 === v.price;
            return (
              <div key={i} className="flex flex-col items-center gap-2">
                <span className={`display text-lg tabular-nums ${here ? "text-[var(--headline)]" : "text-[var(--muted-ink)]"}`}>{pct(s)}</span>
                <div className="flex h-40 w-full items-end md:h-56">
                  <motion.div className="w-full rounded-t-xl" style={{ height: `${Math.max(3, (s / Math.max(...f.lovePriceShare)) * 100)}%`, background: here ? "var(--teal)" : "var(--wash-2)", originY: 1 }}
                    initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: reduce ? 0 : 0.5 + i * 0.08, duration: 0.8, ease: EASE_OUT }} />
                </div>
                <span className={`text-xl ${here ? "text-[var(--teal)]" : ""}`}>{price(i + 1)}{here && <span className="block text-center text-xs">you</span>}</span>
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
              {quiet(h) && <motion.div className="absolute inset-0 rounded-md bg-[color-mix(in_srgb,var(--teal)_14%,transparent)]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: reduce ? 0 : 1.1, duration: 0.6 }} />}
              <motion.div className="relative rounded-t-md" style={{ height: `${(f.hourShare[h] / max) * 100}%`, background: quiet(h) ? "var(--teal)" : "var(--grey)", originY: 1 }}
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
          <span className="flex items-center gap-2"><span className="size-3 rounded-sm bg-[var(--teal)]" />Members dining, in your quiet hours</span>
          <span className="flex items-center gap-2"><span className="size-3 rounded-sm bg-[var(--grey)]" />Members dining, other hours</span>
          <span className="flex items-center gap-2"><span className="size-1.5 rounded-full bg-[var(--ink)]" />How busy you are</span>
        </div>
        {f.quiet[0] && <p className="mt-4 text-lg">Your quiet hours: {f.quiet.map(windowLabel).join(", ")}</p>}
      </div>
      <Tags sources={["mock"]} />
    </>
  );
}

// Kate's card: white, very round, with a soft teal-tinted shadow.
const CARD = "rounded-[1.25rem] bg-white/95 p-6 shadow-[0_20px_60px_-24px_rgba(4,38,32,0.45)] backdrop-blur-md";
const usd = (n: number) => `${n < 0 ? "−" : ""}$${Math.abs(n).toLocaleString("en-US")}`;
const Cited = ({ of: [label, url] }: { of: Cite }) => <a href={url} target="_blank" rel="noreferrer" className="underline decoration-[var(--line)] underline-offset-2">{label}</a>;
const Example = () => <span className="rounded-full border border-dashed border-[var(--muted-ink)] px-2 py-0.5 text-[11px] text-[var(--muted-ink)]">Example figures</span>;
const STAR = "M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2l-6.1 3.4 1.4-6.8L2.2 9.1l6.9-.8z";

// e. What it does for your numbers: four figures, each with its own picture (Kate's owner pitch)
function Numbers({ v, projected }: { v: Venue; projected: number }) {
  const reduce = useReducedMotion();
  const check = averageCheck(v);
  const member = Math.round(check * (100 + PARTNERS.checkLift)) / 100;
  const typicalTip = check < 20 ? TYPICAL_TIP.quick : TYPICAL_TIP.full;
  const pop = (i: number, delay: number) => ({ initial: reduce ? false : { opacity: 0, scale: 0.3 }, animate: { opacity: 1, scale: 1 }, transition: { delay: delay + i * 0.08, duration: 0.5, ease: EASE_OUT } }) as const;
  const tiles: Array<{ title: string; value: string; line: string; source: Source; picture: React.ReactNode }> = [
    {
      title: "New guests", value: `+${projected}`, line: "extra guests a week, projected", source: "mock",
      picture: (
        <div className="grid grid-cols-8 content-center gap-x-1 gap-y-1.5" role="img" aria-label={`${projected} figures, one for each extra guest a week.`}>
          {Array.from({ length: projected }, (_, i) => (
            <motion.svg key={i} viewBox="0 0 16 22" className="w-2.5 fill-[var(--teal)] md:w-3"
              initial={reduce ? false : { opacity: 0, x: -40 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.5 + i * (1.4 / projected), duration: 0.6, ease: EASE_OUT }}>
              <circle cx="8" cy="5" r="4.5" /><path d="M1 22v-4.5a7 7 0 0 1 14 0V22z" />
            </motion.svg>
          ))}
        </div>
      ),
    },
    {
      title: "Check size", value: `+${PARTNERS.checkLift}%`, line: "from members, shown at your prices", source: { cited: "Bilt" },
      picture: (
        <div className="flex h-24 w-full max-w-[200px] items-end justify-center gap-4" role="img" aria-label={`Average check: $${check} for others, $${member.toFixed(2)} for Bilt members.`}>
          {([["Others", check, "var(--grey)"], ["Members", member, "var(--teal)"]] as const).map(([label, val, bg], i) => (
            <div key={label} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <span className="font-[family-name:var(--font-mono-doorstep)] text-xs">${val % 1 ? val.toFixed(2) : val}</span>
              <motion.div className="w-full rounded-t-md" style={{ height: `${(val / member) * 70}%`, background: bg, originY: 1 }}
                initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: reduce ? 0 : 0.4 + i * 0.3, duration: 0.8, ease: EASE_OUT }} />
              <span className="text-[11px] text-[var(--muted-ink)]">{label}</span>
            </div>
          ))}
        </div>
      ),
    },
    {
      title: "Your staff", value: `${PARTNERS.tipRate}%`, line: `average tip at partners, against ${typicalTip}% typically`, source: { cited: "Bilt, Toast" },
      picture: (
        <svg viewBox="0 0 100 100" className="size-24" role="img" aria-label={`Average tip: ${typicalTip}% typically, ${PARTNERS.tipRate}% at Bilt partners.`}>
          {([[44, PARTNERS.tipRate, "var(--teal)", 0.5], [32, typicalTip, "var(--grey)", 0.2]] as const).map(([rad, val, col, delay]) => (
            <g key={rad} transform="rotate(-90 50 50)">
              <circle cx="50" cy="50" r={rad} fill="none" stroke="var(--wash-2)" strokeWidth="9" />
              <motion.circle cx="50" cy="50" r={rad} fill="none" stroke={col} strokeWidth="9" strokeLinecap="round"
                initial={{ pathLength: 0 }} animate={{ pathLength: val / 100 }} transition={{ delay: reduce ? 0 : delay, duration: 1.1, ease: EASE_OUT }} />
            </g>
          ))}
        </svg>
      ),
    },
    {
      title: "Reputation", value: `${PARTNERS.fiveStars}K`, line: "five-star ratings by mobile checkout", source: { cited: "Bilt" },
      picture: (
        <div className="flex items-center gap-0.5" role="img" aria-label="Five stars.">
          {Array.from({ length: 5 }, (_, i) => (
            <motion.svg key={i} {...pop(i, 0.5)} viewBox="0 0 24 24" className="size-6 fill-[var(--teal)]"><path d={STAR} /></motion.svg>
          ))}
        </div>
      ),
    },
  ];
  return (
    <>
      <H text="What it does for your numbers." />
      <ul className="mt-6 grid flex-1 grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t, i) => (
          <motion.li key={t.title} className="rep-card flex min-w-0 flex-col items-center !px-3 !pt-4 text-center"
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + i * 0.1, duration: 0.6, ease: EASE_OUT }}>
            <p className="text-sm">{t.title}</p>
            <p className="display mt-1 text-3xl leading-none tabular-nums text-[var(--headline)]">{t.value}</p>
            <div className="my-3 flex min-h-24 w-full flex-1 items-center justify-center">{t.picture}</div>
            <p className="text-balance text-xs leading-snug text-[var(--muted-ink)]">{t.line}</p>
            <div className="rep-card__tags"><Tag source={t.source} /></div>
          </motion.li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-[var(--muted-ink)]">Typical tip: <Cited of={TYPICAL_TIP.source} /> (card and digital tips only). The rest: <Cited of={PARTNERS.source} />&rsquo;s own figures; no sample size is published.</p>
    </>
  );
}

// f. It pays for itself: what is left each month against extra guests a week, with similar places (Kate's owner pitch)
function Payoff({ v, peers, projected }: { v: Venue; peers: Peer[]; projected: number }) {
  const reduce = useReducedMotion();
  const [guests, setGuests] = useState(projected);
  const [check, setCheck] = useState<number>(averageCheck(v));
  const mine = payoff(check, guests);
  const perWeek = Math.ceil((mine.breakEven * 12) / 52);
  const max = Math.min(60, Math.ceil(Math.max(peers[0].guests * 1.6, perWeek * 3) / 5) * 5);
  const typical = Math.round(peers.reduce((n, p) => n + p.sales, 0) / peers.length);

  // Chart space: x is guests a week, y is money left a month.
  const W = 320, Hh = 180, P = { l: 40, r: 10, t: 12, b: 26 };
  const at = (g: number) => payoff(check, g).left;
  const lo = Math.min(at(0), 0), hi = Math.max(at(max), 100);
  const x = (g: number) => P.l + (g / max) * (W - P.l - P.r);
  const y = (n: number) => P.t + (1 - (n - lo) / (hi - lo)) * (Hh - P.t - P.b);
  const line = Array.from({ length: max + 1 }, (_, g) => `${g ? "L" : "M"}${x(g).toFixed(1)},${y(at(g)).toFixed(1)}`).join("");
  const area = `${line}L${x(max)},${y(lo)}L${x(0)},${y(lo)}Z`;
  const short = (n: number) => (Math.abs(n) < 1000 ? usd(n) : `${n < 0 ? "−" : ""}$${Math.round(Math.abs(n) / 100) / 10}k`);

  return (
    <>
      <div className="flex items-center gap-3"><p className="rep-kicker">Estimate · not a promise</p><Example /></div>
      <H text={`It pays for itself at ${perWeek} extra guests a week.`} delay={0.05} />
      <div className="mt-5 grid flex-1 gap-6 md:grid-cols-[1.3fr_1fr] md:items-center">
        <div onPointerDown={(e) => e.stopPropagation()}>
          <svg viewBox={`0 0 ${W} ${Hh}`} className="w-full" role="img" aria-label={`Money left each month rises with extra guests. At ${guests} guests a week it is ${usd(mine.left)}.`}>
            <defs>
              <linearGradient id="payoff-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--glow)" stopOpacity="0.22" /><stop offset="1" stopColor="var(--glow)" stopOpacity="0" /></linearGradient>
              <filter id="payoff-glow" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="3" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
            </defs>
            {[lo, 0, hi].filter((n, i, a) => a.indexOf(n) === i).map((n) => (
              <g key={n}>
                <line x1={P.l} x2={W - P.r} y1={y(n)} y2={y(n)} stroke={n === 0 ? "var(--ink)" : "var(--line)"} strokeDasharray={n === 0 ? "3 3" : undefined} strokeWidth="0.8" />
                <text x={P.l - 5} y={y(n) + 3} textAnchor="end" fontSize="8" fill="var(--muted-ink)">{short(n)}</text>
              </g>
            ))}
            <text x={W - P.r} y={y(0) - 4} textAnchor="end" fontSize="8" fill="var(--muted-ink)">Break-even</text>
            <motion.path d={area} fill="url(#payoff-fill)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: reduce ? 0 : 0.9, duration: 0.8 }} />
            <motion.path d={line} fill="none" stroke="var(--teal)" strokeWidth="3" strokeLinecap="round"
              initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: reduce ? 0 : 0.3, duration: reduce ? 0 : 1.4, ease: EASE_OUT }} />
            <line x1={x(projected)} x2={x(projected)} y1={P.t} y2={Hh - P.b} stroke="var(--teal)" strokeDasharray="2 3" strokeWidth="0.8" />
            <text x={x(projected) + 3} y={P.t + 7} fontSize="8" fill="var(--headline)">Projected</text>
            {peers.map((p, i) => (
              <motion.g key={p.name} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: reduce ? 0 : 1.2 + i * 0.18 }}>
                <circle cx={x(p.guests)} cy={y(p.left)} r="4" fill="#fff" stroke="var(--teal)" strokeWidth="2" />
                <text x={x(p.guests)} y={y(p.left) - 7} textAnchor="middle" fontSize="8" fill="var(--ink)">{p.name.slice(-1)}</text>
              </motion.g>
            ))}
            <circle cx={x(guests)} cy={y(mine.left)} r="7" fill="var(--glow)" stroke="#fff" strokeWidth="3" filter="url(#payoff-glow)" />
            {[0, Math.round(max / 2), max].map((g) => <text key={g} x={x(g)} y={Hh - 12} textAnchor="middle" fontSize="8" fill="var(--muted-ink)">{g}</text>)}
            <text x={(P.l + W - P.r) / 2} y={Hh - 2} textAnchor="middle" fontSize="8" fill="var(--muted-ink)">Extra guests a week</text>
          </svg>
          <div className="mt-4 space-y-5">
            <Slider label="Extra guests a week" value={guests} min={0} max={max} step={1} onChange={setGuests} show={`${guests}`} />
            <Slider label="Average check" value={check} min={8} max={150} step={1} onChange={setCheck} show={`$${check}`} note={`Our estimate for ${price(v.price)}`} />
          </div>
        </div>
        <div className="space-y-5">
          <div>
            <p className="display text-6xl leading-none tracking-tight tabular-nums text-[var(--headline)]"><Odometer value={mine.left} prefix={mine.left < 0 ? "−$" : "$"} /></p>
            <p className="mt-2 text-lg text-[var(--muted-ink)]">left a month, at {guests} extra guests a week</p>
          </div>
          <div className="border-t border-[var(--line)] pt-4">
            <p className="text-sm">Places like yours on Bilt: <span className="text-[var(--headline)]">+{usd(typical)}</span> extra sales a month on average</p>
            <ul className="mt-3 space-y-2.5">
              {peers.map((p, i) => (
                <li key={p.name}>
                  <p className="flex items-baseline justify-between gap-3 text-sm"><span>{p.name}</span><span className="tabular-nums"><strong className="font-medium text-[var(--headline)]">{usd(p.sales)}</strong> <span className="text-[var(--muted-ink)]">{usd(p.left)} kept</span></span></p>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--wash)]">
                    <motion.div className="h-full rounded-full bg-[var(--glow)]" style={{ width: `${(p.sales / peers[0].sales) * 100}%`, originX: 0 }}
                      initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: reduce ? 0 : 0.4 + i * 0.15, duration: 0.9, ease: EASE_OUT }} />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      <p className="mt-4 text-xs text-[var(--muted-ink)]">
        A, B and C are similar places, and the projection is their average. Food at a third of sales (<Cited of={COSTS.source} />) and Bilt&rsquo;s ${PRICING.monthly} a month (<Cited of={PRICING.source} />) are taken off. Not counted: extra staff time, or any per-order fee, which Bilt does not publish.
      </p>
      <Tags sources={["mock", { cited: "NRA, Bilt" }]} />
    </>
  );
}

function Slider({ label, value, min, max, step, onChange, show, note }: { label: string; value: number; min: number; max: number; step: number; onChange: (n: number) => void; show: string; note?: string }) {
  return (
    <label className="block" onPointerDown={(e) => e.stopPropagation()}>
      <span className="flex items-baseline justify-between"><span className="text-lg">{label}</span><span className="display text-2xl tabular-nums text-[var(--headline)]">{show}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="rep-range mt-3 w-full" />
      {note && <span className="mt-1 block text-xs text-[var(--muted-ink)]">{note}</span>}
    </label>
  );
}

// g. Starting is simple, then the onboarding QR and end the visit
const STEPS = ["Accept the free-to-set-up pilot.", "Put your code on the counter.", "Members scan it, order and pay."];

function Join({ v }: { v: Venue }) {
  const reduce = useReducedMotion();
  const url = ONBOARDING_URL(v.id);
  return (
    <div className="flex flex-1 flex-col items-center text-center">
      <div className={`${CARD} w-full text-left`}>
      <H text="Starting is simple." />
      <div className="mt-5 grid w-full items-center gap-5">
        <div className="text-left">
          <ol className="space-y-3">
            {STEPS.map((t, i) => (
              <motion.li key={t} className="flex items-center gap-3 text-lg" initial={reduce ? false : { opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + i * 0.18, ease: EASE_OUT, duration: 0.8 }}>
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--teal)] text-sm text-white">{i + 1}</span>{t}
              </motion.li>
            ))}
          </ol>
          <p className="mt-5 rounded-2xl bg-[var(--teal-light)] px-4 py-3">
            <strong className="font-medium">$0 setup</strong> through {PRICING.waivedThrough} (normally ${PRICING.setup.toLocaleString()}), then ${PRICING.monthly} a month.
          </p>
          <p className="mt-2 text-xs text-[var(--muted-ink)]">Works with your current sales and reservation systems, Bilt says (<Cited of={PRICING.source} />).</p>
        </div>
        <div className="flex flex-col items-center">
          <motion.div className="rounded-2xl bg-white p-2" initial={{ scale: 0.6, opacity: 0, rotate: -6 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 260, damping: 18, delay: 0.5 }}>
            <QRCodeSVG value={url} size={200} level="M" bgColor="#ffffff" fgColor="#1f2123" className="h-auto w-[160px]" />
          </motion.div>
          <p className="mt-2 max-w-xs text-center text-xs text-[var(--muted-ink)]">Scan to join. Demo placeholder: {url}</p>
        </div>
      </div>
      </div>
      <div className="mt-4 flex gap-3"><Tag source="mock" /><Tag source={{ cited: "Bilt pricing" }} /></div>
    </div>
  );
}
