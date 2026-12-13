"use client";
// Pitch mode: full screen, large type, facing the owner. No rep notes, and members only as counts and shares.
// Preview mode is the same scenes and numbers for the rep alone: a banner, and no claim touch, release or fullscreen.
import { motion, useReducedMotion } from "motion/react";
import { useParams, useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useCallback, useMemo, useState } from "react";
import { NumberTiles, PayoffChart } from "@/components/city/charts";
import { spotFor, toXY } from "@/components/city/place";
import { EASE, TapDeck, type Slide } from "@/components/city/tap-deck";
import { factsFor, pct, type Facts } from "@/components/rep/facts";
import { cuisineWord, Tag, type Source } from "@/components/rep/ui";
import { Odometer } from "@/components/rep/text-fx";
import { releaseVenue, useKeepClaim, useShowSources, useRep } from "@/lib/rep";
import { COSTS, MEMBERS, PARTNERS, payoff, PRICING, TYPICAL_TIP, type Cite } from "@/lib/bilt-facts";
import { ONBOARDING_URL } from "@/mock/config";
import { averageCheck, checkAt, peersFor, type Peer } from "@/mock/peers";
import { type BiltSpot, type Venue } from "@/mock/data";
import { useVenue } from "@/lib/venues";

export function Pitch({ preview = false }: { preview?: boolean }) {
  const found = useVenue(useParams<{ id: string }>().id);
  if (found.state === "loading") return <main className="rep grid min-h-svh place-items-center text-[var(--muted-ink)]">Loading…</main>;
  if (found.state !== "ok") return <main className="rep grid min-h-svh place-items-center">{found.state === "failed" ? found.message : "No lead with that ID."}</main>;
  return <PitchBody v={found.venue} onBilt={found.onBilt} preview={preview} />;
}

const MOST_LIGHTS = 500;

function PitchBody({ v, onBilt, preview }: { v: Venue; onBilt: BiltSpot[]; preview: boolean }) {
  const router = useRouter();
  const [rep] = useRep();
  useKeepClaim(v.id, preview ? null : rep);
  useShowSources(); // keeps the source tags shown or hidden as the rep last chose
  const f = useMemo(() => factsFor(v, onBilt), [v, onBilt]);
  const peers = useMemo(() => peersFor(v), [v]);
  const [step, setStep] = useState(0);
  const count = 6;
  const go = useCallback((n: number) => setStep(Math.max(0, Math.min(count - 1, n))), []);

  // The map behind the cards. One light stands for `per` members.
  const per = Math.max(1, Math.ceil(f.rings[5] / MOST_LIGHTS));
  const scene = useMemo(() => ({
    spot: spotFor(v),
    members: { total: Math.round(f.rings[5] / per), lit: Math.round(f.lovers[5] / per) },
    partners: f.neighbours.map((n) => toXY(n)),
  }), [v, f, per]);

  async function endVisit() {
    if (preview) return router.push(`/venue/${v.id}`);
    if (rep) await releaseVenue(v.id, rep, "ended").catch(() => {});
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    router.push("/");
  }

  const slides: Slide[] = [
    { name: "Neighbours", lights: "partners", content: <Neighbours peers={peers.peers} /> },
    { name: "Members", lights: "members", content: <Members v={v} f={f} per={per} /> },
    { name: "Who", full: true, content: <Who v={v} f={f} /> },
    { name: "Numbers", full: true, content: <Numbers v={v} projected={peers.projected} /> },
    { name: "Payoff", full: true, content: <Payoff v={v} {...peers} /> },
    { name: "Join", content: <Join v={v} /> },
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
        <span className="text-lg font-semibold tracking-[0.18em]">DOORSTEP</span>
        <nav className="flex items-center rounded-full bg-white p-1 text-sm shadow-[0_2px_16px_-6px_rgba(31,33,35,0.14)]">
          <button type="button" onClick={() => go(count - 1)} className="rounded-full px-3 py-1.5 whitespace-nowrap hover:bg-[var(--wash)]">Join</button>
        </nav>
      </header>
      <TapDeck slides={slides} step={step} go={go} scene={scene} finish={{ label: preview ? "Exit" : "End visit", run: endVisit }} />
    </main>
  );
}

// ---- shared parts ----
const CARD = "rounded-[2rem] bg-white/95 p-6 shadow-[0_20px_60px_-24px_rgba(4,38,32,0.45)] backdrop-blur-md";
const BIG = "display text-6xl leading-none tracking-tight tabular-nums text-[var(--headline)]";
const TITLE = "text-2xl leading-tight text-[var(--headline)]";
const RULE = "mt-4 border-t border-[var(--line)] pt-4";
const NOTE = "mt-3 text-xs text-[var(--muted-ink)]";
// A screen of its own, with room at the foot for the step buttons.
const SCREEN = "flex min-h-full w-full flex-col px-5 pt-4 pb-20";
// The same, filled exactly: whatever is left over goes to the graphs.
const FILL = "flex h-full min-h-[38rem] w-full flex-col px-5 pt-4 pb-20";
const HEADLINE = "text-3xl leading-tight text-[var(--headline)]";
const usd = (n: number) => `${n < 0 ? "−" : ""}$${Math.abs(n).toLocaleString("en-US")}`;
const Cited = ({ of: [label, url] }: { of: Cite }) => <a href={url} target="_blank" rel="noreferrer" className="underline decoration-[var(--line)] underline-offset-2">{label}</a>;
const Example = () => <span className="shrink-0 rounded-full border border-dashed border-[var(--muted-ink)] px-2 py-0.5 text-[11px] text-[var(--muted-ink)]">Example figures</span>;
const Tags = ({ sources }: { sources: Source[] }) => <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5">{sources.map((s, i) => <Tag key={i} source={s} />)}</div>;

// a. Neighbours already on Bilt: they glow on the map, with what places like this one gain
function Neighbours({ peers }: { peers: Peer[] }) {
  const reduce = useReducedMotion();
  const typical = Math.round(peers.reduce((n, p) => n + p.sales, 0) / peers.length);
  return (
    <div className={CARD}>
      <h2 className={TITLE}>Your neighbours are already on Bilt.</h2>
      <p className={`${BIG} mt-4`}><Odometer value={typical} prefix="+$" /></p>
      <p className="mt-2 text-sm text-[var(--muted-ink)]">extra sales a month at places like yours.</p>
      <ul className={`${RULE} space-y-3`}>
        {peers.map((p, i) => (
          <li key={p.name}>
            <p className="flex items-baseline justify-between gap-3 text-sm"><span>{p.name}</span><span className="tabular-nums"><strong className="font-medium text-[var(--headline)]">{usd(p.sales)}</strong> <span className="text-[var(--muted-ink)]">{usd(p.left)} kept</span></span></p>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--wash)]">
              <motion.div className="h-full rounded-full bg-[var(--glow)]" style={{ width: `${(p.sales / peers[0].sales) * 100}%`, originX: 0 }}
                initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: reduce ? 0 : 0.4 + i * 0.15, duration: 0.9, ease: EASE }} />
            </div>
          </li>
        ))}
      </ul>
      <Tags sources={["mock", { cited: "Bilt listings" }]} />
    </div>
  );
}

// b. Member demand: members who love this cuisine light up on the roofs around the door
function Members({ v, f, per }: { v: Venue; f: Facts; per: number }) {
  return (
    <div className={CARD}>
      <p className="mono text-xs">{v.name}</p>
      <p className="display mt-3 text-6xl leading-none tracking-tight tabular-nums text-[var(--ink)]"><Odometer value={f.lovers[10]} /></p>
      <h2 className="mt-3 text-2xl leading-tight text-[var(--ink)]">Bilt members who love {cuisineWord(v.cuisine)} live within 10 minutes.</h2>
      <p className="mt-2 text-sm text-[var(--muted-ink)]">{f.lovers[5].toLocaleString()} within 5 minutes, {f.lovers[20].toLocaleString()} within 20.</p>
      <ul className={`${RULE} space-y-2 text-sm`}>
        <li className="flex items-center gap-2"><span className="size-3 rounded-full bg-[#ffb02e] shadow-[0_0_10px_3px_#ffb02e]" />Love {cuisineWord(v.cuisine)}</li>
        <li className="flex items-center gap-2"><span className="size-3 rounded-full bg-[#a7b0b2]" />Other members nearby</li>
      </ul>
      <p className={NOTE}>One light is about {per} {per === 1 ? "member" : "members"} within 5 minutes, placed on rooftops at random. {MEMBERS.millions}M+ are members in all (<Cited of={MEMBERS.source} />).</p>
      <Tags sources={["mock", { cited: "Bilt" }]} />
    </div>
  );
}

// c. Who they are
function Who({ v, f }: { v: Venue; f: Facts }) {
  const reduce = useReducedMotion();
  return (
    <div className={SCREEN}>
      <h2 className={HEADLINE}>{pct(f.loversAtOrAbovePrice)} of them usually spend ${averageCheck(v)} or more.</h2>
      <p className="mt-2 text-[var(--muted-ink)]">Of the {f.lovers[10].toLocaleString()} members within a 10-minute walk who love {cuisineWord(v.cuisine)}.</p>
      <div className="mt-5 flex flex-col rounded-3xl bg-[var(--wash)] p-4">
        <p className="text-center text-sm font-medium">What they usually spend, against your ${averageCheck(v)} average</p>
        <div className="mt-4 grid h-[46svh] min-h-64 grid-cols-4 grid-rows-1 gap-3">
          {f.lovePriceShare.map((s, i) => {
            const here = i + 1 === v.price;
            return (
              <div key={i} className="flex min-h-0 flex-col items-center gap-2">
                <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-end gap-1">
                  <span className={`display text-lg tabular-nums ${here ? "text-[var(--headline)]" : "text-[var(--muted-ink)]"}`}>{pct(s)}</span>
                  <motion.div className="w-full rounded-t-md" style={{ height: `${Math.max(3, (s / Math.max(...f.lovePriceShare)) * 85)}%`, background: here ? "var(--teal)" : "var(--grey)", originY: 1 }}
                    initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: reduce ? 0 : 0.5 + i * 0.08, duration: 0.8, ease: EASE }} />
                </div>
                <span className={`h-10 text-center leading-tight ${here ? "text-[var(--headline)]" : ""}`}>${checkAt(i + 1)}{here && <span className="block text-xs">you</span>}</span>
              </div>
            );
          })}
        </div>
      </div>
      <Tags sources={["mock"]} />
    </div>
  );
}

// e. What it does for your numbers: four figures, each with its own picture
function Numbers({ v, projected }: { v: Venue; projected: number }) {
  const check = averageCheck(v);
  return (
    <div className={FILL}>
      <h2 className={HEADLINE}>What it does for your numbers.</h2>
      <NumberTiles guests={projected} check={check} lift={PARTNERS.checkLift} tip={PARTNERS.tipRate} typicalTip={check < 20 ? TYPICAL_TIP.quick : TYPICAL_TIP.full} stars={PARTNERS.fiveStars} />
      <p className="mt-2 text-[11px] leading-snug text-[var(--muted-ink)]"><Tag source="mock" /> Sources: typical tip, <Cited of={TYPICAL_TIP.source} /> (card and digital tips only); the rest, <Cited of={PARTNERS.source} />&rsquo;s own figures.</p>
    </div>
  );
}

// f. It pays for itself: what is left each month against extra guests a week, with similar places
function Payoff({ v, peers, projected }: { v: Venue; peers: Peer[]; projected: number }) {
  const [guests, setGuests] = useState(projected);
  const [check, setCheck] = useState<number>(averageCheck(v));
  const mine = payoff(check, guests);
  const perWeek = Math.ceil((mine.breakEven * 12) / 52);
  const max = Math.min(60, Math.ceil(Math.max(peers[0].guests * 1.6, perWeek * 3) / 5) * 5);
  const places = peers.map((p) => ({ name: p.name, guests: p.guests, left: payoff(check, p.guests).left }));

  return (
    <div className={FILL}>
      <h2 className={HEADLINE}>It pays for itself at {perWeek} extra guests a week.</h2>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-3xl bg-[var(--wash)] px-4 py-3">
          <p className="text-xs">Bilt is projected to bring</p>
          <p className="display mt-1 text-4xl leading-none tabular-nums text-[var(--headline)]">+{projected}</p>
          <p className="mt-1 text-xs text-[var(--muted-ink)]">extra guests a week</p>
          <p className="mt-2"><Example /></p>
        </div>
        <div className="rounded-3xl bg-[var(--wash)] px-4 py-3">
          <p className="text-xs">You&rsquo;d have left</p>
          <p className="display mt-1 text-4xl leading-none tabular-nums text-[var(--headline)]"><Odometer value={mine.left} prefix={mine.left < 0 ? "−$" : "$"} /></p>
          <p className="mt-1 text-xs text-[var(--muted-ink)]">a month, at {guests} guests a week</p>
        </div>
      </div>
      <div data-stop className="mt-3 flex min-h-0 flex-1 flex-col">
        <PayoffChart check={check} guests={guests} projected={projected} max={max} peers={places} />
        <Slider label="Extra guests a week" value={guests} min={0} max={max} onChange={setGuests} show={`${guests}`} />
        <Slider label={"Average check (our estimate)"} value={check} min={8} max={150} onChange={setCheck} show={`$${check}`} />
      </div>
      <p className="mt-2 text-[11px] leading-snug text-[var(--muted-ink)]">
        A, B and C are similar places, and the projection is their average. Food at a third of sales (<Cited of={COSTS.source} />) and Bilt&rsquo;s ${PRICING.monthly} a month (<Cited of={PRICING.source} />) are taken off. Not counted: extra staff time, or any per-order fee. <Tag source="mock" />
      </p>
    </div>
  );
}

function Slider({ label, value, min, max, onChange, show }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void; show: string }) {
  return (
    <label className="mt-2 block">
      <span className="flex items-baseline justify-between gap-3"><span className="text-sm">{label}</span><span className="display text-xl tabular-nums text-[var(--headline)]">{show}</span></span>
      <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} className="rep-range mt-1 w-full" />
    </label>
  );
}

// g. Starting is simple, then the onboarding QR and end the visit
const STEPS = ["Accept the free-to-set-up pilot.", "Put your code on the counter.", "Members scan it, order and pay."];

function Join({ v }: { v: Venue }) {
  const reduce = useReducedMotion();
  const url = ONBOARDING_URL(v.id);
  return (
    <div className={CARD}>
      <h2 className={HEADLINE}>Starting is simple.</h2>
      <div className="mt-4 grid w-full items-center gap-4">
        <div>
          <ol className="space-y-3">
            {STEPS.map((t, i) => (
              <motion.li key={t} className="flex items-center gap-3 " initial={reduce ? false : { opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + i * 0.18, ease: EASE, duration: 0.8 }}>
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
            <QRCodeSVG value={url} size={200} level="M" bgColor="#ffffff" fgColor="#1f2123" className="h-auto w-[104px]" />
          </motion.div>
          <p className="mt-2 max-w-xs text-center text-xs text-[var(--muted-ink)]">Scan to join. Demo placeholder: {url}</p>
        </div>
      </div>
      <Tags sources={["mock", { cited: "Bilt pricing" }]} />
    </div>
  );
}
