"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, CloseIcon } from "@/components/rep/icons";
import { RepMap, type Pin, type PinKind, type Trail } from "@/components/rep/rep-map";
import { BILT_LABEL, Card, EASE_OUT, mapsLinks, Mock, PILL, rankByFit, SourcesToggle, Tag, type Ranked } from "@/components/rep/ui";
import { claimVenue, releaseVenue, seedOtherClaims, touchVenue, useClaims, useHere, useHour, useHourOverride, useRep } from "@/lib/rep";
import { DEFAULT_RADIUS_MIN, RADIUS_OPTIONS_MIN, WALK_M_PER_MIN } from "@/mock/config";
import { declined, hourLabel, metresBetween, REPS, type PastVisit, type Rep, type Venue } from "@/mock/data";
import { useVenues } from "@/lib/venues";

export default function RepMapPage() {
  const [rep, setRep] = useRep();
  const hour = useHour();
  if (hour === null) return <main className="rep min-h-svh" />;
  if (!rep) return <RepPicker onPick={setRep} />;
  return <Field rep={rep} hour={hour} onSwitch={() => setRep(null)} />;
}

function RepPicker({ onPick }: { onPick: (r: Rep) => void }) {
  return (
    <main className="rep flex min-h-svh flex-col px-5 pb-10 pt-[max(2rem,env(safe-area-inset-top))]">
      <p className="rep-kicker">Bilt dining</p>
      <h1 className="mt-3 font-[family-name:var(--font-display)] text-4xl leading-tight">Who&rsquo;s walking today?</h1>
      <Card source="mock" className="mt-8">
        <ul className="divide-y divide-[var(--line)]">
          {REPS.map((r) => (
            <li key={r.id}>
              <button onClick={() => onPick(r)} className="flex w-full items-center gap-3 py-4 text-left text-lg">
                <span className="grid size-10 place-items-center rounded-full bg-[var(--wash)] text-sm">{initials(r.name)}</span>
                {r.name}
              </button>
            </li>
          ))}
        </ul>
      </Card>
    </main>
  );
}

function Field({ rep, hour, onSwitch }: { rep: Rep; hour: number; onSwitch: () => void }) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const here = useHere();
  const { claims, connected } = useClaims();
  const [radius, setRadius] = useState<number>(DEFAULT_RADIUS_MIN);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = useVenues();
  const venues = useMemo<Venue[]>(() => (list.state === "ok" ? list.venues : []), [list]);

  const [type, setType] = useState<string>("all");
  const [listOpen, setListOpen] = useState(false);
  const types = useMemo(() => [...new Set(venues.map((v) => v.cuisine))].sort(), [venues]);
  const nearby = useMemo(() => rankByFit(venues, here, radius * WALK_M_PER_MIN, hour, claims, WALK_M_PER_MIN), [venues, here, radius, hour, claims]);
  const [hidden, setHidden] = useState<ReadonlySet<PinKind>>(new Set());
  const [goal, setGoal] = useState(5);
  const [planOpen, setPlanOpen] = useState(false);
  const [planOn, setPlanOn] = useState(false);
  const kindOf = (r: Ranked): PinKind => (r.claim ? (r.claim.rep.id === rep.id ? "mine" : "taken") : declined(r.venue) ? "declined" : r.venue.visits.length ? "visited" : r.venue.bilt);
  const typed = useMemo(() => (type === "all" ? nearby : nearby.filter((r) => r.venue.cuisine === type)), [nearby, type]);
  // The list shows only the layers that are switched on.
  const ranked = typed.filter((r) => !hidden.has(kindOf(r)));
  const plan = useMemo(() => (planOn ? planRoute(ranked.filter((r) => !["taken", "declined"].includes(kindOf(r))), here, goal) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [planOn, goal, here, typed, hidden, claims]);
  const stepOf = new Map(plan.map((s, i) => [s.r.venue.id, i + 1]));
  // Zach's lead score, spread across the venues on the map so the strongest stand out.
  const [lo, hi] = useMemo(() => {
    const s = venues.map((v) => v.score);
    return s.length ? [Math.min(...s), Math.max(...s)] : [0, 100];
  }, [venues]);
  const mine = [...claims.values()].find((c) => c.rep.id === rep.id);
  const sel = ranked.find((r) => r.venue.id === selected) ?? null;

  // Demo: a few other reps are already out, so the map shows taken venues.
  const seeded = useRef(false);
  useEffect(() => {
    if (!connected || seeded.current || !venues.length) return;
    seeded.current = true;
    const all = rankByFit(venues, here, 20 * WALK_M_PER_MIN, hour, claims, WALK_M_PER_MIN).filter((r) => r.venue.bilt === "not-on-bilt");
    seedOtherClaims(rep, all.filter((_, i) => i % 2 === 1).map((r) => r.venue), claims);
  }, [connected, claims, here, hour, rep, venues]);

  // Tell the other reps where you are while you hold a visit, so their maps can draw the line.
  const mineId = mine?.venueId;
  useEffect(() => {
    if (mineId) touchVenue(mineId, rep, here).catch(() => {});
  }, [mineId, rep, here]);

  // Each other rep working a venue: a dotted line from where they are to it.
  const trails: Trail[] = [...claims.values()].flatMap((c) => {
    const v = c.rep.id !== rep.id && c.at ? ranked.find((r) => r.venue.id === c.venueId)?.venue : undefined; // only venues on the map
    return v && c.at ? [{ id: c.venueId, from: c.at, to: v, initials: initials(c.rep.name), name: c.rep.name }] : [];
  });

  const pins: Pin[] = typed.map((r) => ({
    id: r.venue.id, lat: r.venue.lat, lng: r.venue.lng, kind: kindOf(r),
    label: r.claim && r.claim.rep.id !== rep.id ? r.claim.rep.name.split(" ")[0] : r.venue.name,
    weight: hi > lo ? (r.venue.score - lo) / (hi - lo) : 0.5,
    step: stepOf.get(r.venue.id),
    // Off layers, and everything off the plan while one is showing, fade right back.
    faded: hidden.has(kindOf(r)) || (planOn && plan.length > 0 && !stepOf.has(r.venue.id)),
  }));

  async function claim(r: Ranked) {
    setBusy(true);
    setError(null);
    try {
      if (mine && mine.venueId !== r.venue.id) await releaseVenue(mine.venueId, rep, "released");
      await claimVenue(r.venue.id, rep, here);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function unclaim(venueId: string) {
    setBusy(true);
    setError(null);
    try {
      await releaseVenue(venueId, rep, "released");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="rep relative h-svh overflow-hidden">
      <RepMap center={here} radiusM={radius * WALK_M_PER_MIN} pins={pins} trails={trails} route={plan.map((s) => s.r.venue)} selected={selected} onSelect={setSelected} className="h-svh w-full" />
      <header className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <span className="flex flex-col items-start gap-1.5">
          <span className="pointer-events-auto rep-glass rounded-full px-3.5 py-2 text-sm font-semibold tracking-[0.18em]">BILT</span>
          {list.state === "ok" && <span className="rep-glass rounded-full px-2.5 py-1 text-[11px] text-[var(--muted-ink)]">{list.area}{!here.live && <> · demo: {here.label}</>}</span>}
          {types.length > 1 && <TypeFilter types={types} value={type} onChange={setType} />}
          <Layers counts={countKinds(typed, kindOf)} hidden={hidden} onToggle={(k) => setHidden((h) => { const n = new Set(h); if (n.has(k)) n.delete(k); else n.add(k); return n; })} />
        </span>
        <span className="flex flex-col items-end gap-1.5">
          <button onClick={onSwitch} className="pointer-events-auto rep-glass flex items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3 text-sm">
            <span className="grid size-7 place-items-center rounded-full bg-[var(--teal)] text-[11px] font-semibold text-white">{initials(rep.name)}</span>
            {rep.name.split(" ")[0]}
            <span aria-label={connected ? "Live updates on" : "Reconnecting"} className={`size-2 rounded-full ${connected ? "bg-[var(--ok)]" : "bg-[var(--miss)]"}`} />
          </button>
          <span className="pointer-events-auto"><HourPicker hour={hour} /></span>
        </span>
      </header>

      <div className="pointer-events-none absolute inset-x-3 bottom-9 flex flex-col items-start gap-2">
        {mine && (
          <Link href={`/venue/${mine.venueId}`} className="pointer-events-auto flex w-full max-w-md items-center justify-between rounded-2xl bg-[var(--teal-light)] px-4 py-3 text-sm shadow-[var(--float)]">
            <span>You&rsquo;re visiting <b>{venues.find((v) => v.id === mine.venueId)?.name ?? "a venue"}</b></span>
            <span className="text-[var(--teal)]">Prep →</span>
          </Link>
        )}
        {list.state === "loading" && <p className="rep-glass rounded-full px-3 py-1.5 text-sm text-[var(--muted-ink)]">Loading restaurants…</p>}
        {list.state === "failed" && <p role="alert" className="rep-glass rounded-2xl px-3 py-1.5 text-sm text-[var(--miss)]">Couldn&rsquo;t load restaurants: {list.message}</p>}
        {list.state === "ok" && ranked.length === 0 && <p className="rep-glass rounded-full px-3 py-1.5 text-sm text-[var(--muted-ink)]">Nothing here within {radius} min. Try a wider radius or another type.</p>}
        {planOpen && !planOn && (
          <div className="pointer-events-auto rep-glass flex w-full max-w-md items-center justify-between gap-3 rounded-2xl px-4 py-3">
            <span className="text-sm">Visit</span>
            <span className="flex items-center gap-1">
              <button aria-label="Fewer" onClick={() => setGoal((g) => Math.max(1, g - 1))} className="grid size-9 place-items-center rounded-full bg-[var(--wash)] text-lg">−</button>
              <input aria-label="Number of venues" inputMode="numeric" value={goal} onChange={(e) => { const n = parseInt(e.target.value, 10); if (n > 0) setGoal(Math.min(20, n)); }}
                className="w-10 bg-transparent text-center text-lg font-medium outline-none" />
              <button aria-label="More" onClick={() => setGoal((g) => Math.min(20, g + 1))} className="grid size-9 place-items-center rounded-full bg-[var(--wash)] text-lg">+</button>
            </span>
            <span className="text-sm">venues</span>
            <button onClick={() => { setPlanOn(true); setSelected(null); }} className="rounded-full bg-[var(--ink)] px-4 py-2 text-sm font-medium text-white">Plan</button>
          </div>
        )}
        {planOn && <PlanCard plan={plan} goal={goal} onPick={setSelected} onClear={() => { setPlanOn(false); setPlanOpen(false); }} />}
        <div className="flex w-full items-end justify-between gap-2">
          <div role="radiogroup" aria-label="Walking radius" className="pointer-events-auto rep-glass flex rounded-full p-1">
            {RADIUS_OPTIONS_MIN.map((m) => (
              <button key={m} role="radio" aria-checked={radius === m} onClick={() => setRadius(m)} className="relative whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm">
                {radius === m && <motion.span layoutId="radius" className="absolute inset-0 rounded-full bg-[var(--wash)]" transition={{ duration: reduce ? 0 : 0.45, ease: EASE_OUT }} />}
                <span className={`relative ${radius === m ? "font-medium" : "text-[var(--muted-ink)]"}`}>{m} min</span>
              </button>
            ))}
          </div>
          <span className="flex gap-2">
            {!planOn && <button onClick={() => setPlanOpen((o) => !o)} aria-expanded={planOpen} className={`pointer-events-auto rounded-full px-4 py-2.5 text-sm font-medium ${planOpen ? "bg-[var(--ink)] text-white" : "rep-glass"}`}>Plan</button>}
            {ranked.length > 0 && <button onClick={() => setListOpen(true)} className="pointer-events-auto rep-glass rounded-full px-4 py-2.5 text-sm font-medium">List · {ranked.length}</button>}
          </span>
        </div>
      </div>

      <AnimatePresence>
        {listOpen && (
          <motion.section
            key="list" aria-label="Venues"
            initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
            transition={{ duration: reduce ? 0 : 0.5, ease: EASE_OUT }}
            className="rep-sheet absolute inset-x-0 bottom-0 z-10 flex max-h-[70svh] flex-col rounded-t-[1.25rem] md:inset-x-auto md:right-3 md:bottom-3 md:w-[420px] md:rounded-[1.25rem]"
          >
            <div className="flex items-center justify-end px-3 pt-3">
              <button onClick={() => setListOpen(false)} aria-label="Close list" className="grid size-9 place-items-center rounded-full bg-[var(--wash)]"><CloseIcon /></button>
            </div>
            <div className="overflow-y-auto px-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <ol className="divide-y divide-[var(--line)] overflow-hidden rounded-2xl bg-white">
                {ranked.map((r) => (
                  <VenueRow key={r.venue.id} r={r} rep={rep} active={r.venue.id === selected} dim={Boolean(selected) && r.venue.id !== selected} onSelect={() => { setSelected(r.venue.id); setListOpen(false); }} />
                ))}
              </ol>
              <SourcesToggle className="mt-3 px-1" />
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {sel && (
          <motion.div
            key={sel.venue.id}
            initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
            transition={{ duration: reduce ? 0 : 0.55, ease: EASE_OUT }}
            className="column fixed inset-x-0 bottom-0 z-20"
          >
            <Sheet r={sel} rep={rep} busy={busy} error={error} onClose={() => { setSelected(null); setError(null); }} onClaim={() => claim(sel)} onUnclaim={() => unclaim(sel.venue.id)}
              onPrep={() => router.push(`/venue/${sel.venue.id}`)} />
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}

/** The hour the map is showing. Tap to pick another (saved on this phone); "Now" goes back to the real clock. */
function HourPicker({ hour }: { hour: number }) {
  const [override, setOverride] = useHourOverride();
  return (
    <label className="relative inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1.5 text-sm shadow-[var(--float)]">
      {override !== null && <span aria-hidden className="size-1.5 rounded-full bg-[var(--teal)]" />}
      {hourLabel(hour)}
      <ChevronDown className="size-3 text-[var(--muted-ink)]" />
      <select aria-label="Time of day" value={override ?? "now"} onChange={(e) => setOverride(e.target.value === "now" ? null : Number(e.target.value))}
        className="absolute inset-0 cursor-pointer opacity-0">
        <option value="now">Now</option>
        {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
      </select>
    </label>
  );
}

/** Venue type, top-left of the map. */
function TypeFilter({ types, value, onChange }: { types: string[]; value: string; onChange: (t: string) => void }) {
  return (
    <label className="pointer-events-auto rep-glass relative inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm">
      {value !== "all" && <span aria-hidden className="size-1.5 rounded-full bg-[var(--teal)]" />}
      {value === "all" ? "All types" : value}
      <ChevronDown className="size-3 text-[var(--muted-ink)]" />
      <select aria-label="Venue type" value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0">
        <option value="all">All types</option>
        {types.map((t) => <option key={t} value={t}>{t}</option>)}
      </select>
    </label>
  );
}

const LAYERS: Array<{ kind: PinKind; label: string }> = [
  { kind: "not-on-bilt", label: "Unclaimed" },
  { kind: "visited", label: "Visited before" },
  { kind: "declined", label: "Declined" },
  { kind: "mine", label: "Yours" },
  { kind: "taken", label: "Claimed by another rep" },
];

function countKinds(rs: Ranked[], kindOf: (r: Ranked) => PinKind) {
  const n = new Map<PinKind, number>();
  for (const r of rs) n.set(kindOf(r), (n.get(kindOf(r)) ?? 0) + 1);
  return n;
}

/** Like a drawing app's layers: switch a group of venues off and it fades right back on the map. */
function Layers({ counts, hidden, onToggle }: { counts: Map<PinKind, number>; hidden: ReadonlySet<PinKind>; onToggle: (k: PinKind) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="pointer-events-auto">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="rep-glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm">
        <LayersIcon />Layers{hidden.size > 0 && <span className="text-[var(--muted-ink)]">· {LAYERS.length - hidden.size} on</span>}
        <ChevronDown className={`size-3 text-[var(--muted-ink)] transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="rep-glass mt-1.5 w-64 overflow-hidden rounded-2xl p-1.5">
          <ul>
            {LAYERS.map(({ kind, label }) => {
              const on = !hidden.has(kind);
              return (
                <li key={kind}>
                  <button role="switch" aria-checked={on} onClick={() => onToggle(kind)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm ${on ? "bg-white" : "text-[var(--muted-ink)]"}`}>
                    <span className={`rep-swatch rep-swatch--${kind} ${on ? "" : "opacity-30"}`} />
                    <span className="flex-1">{label}</span>
                    <span className="tabular-nums text-xs text-[var(--muted-ink)]">{counts.get(kind) ?? 0}</span>
                    <span className={`grid size-5 place-items-center rounded-md border text-[11px] ${on ? "border-[var(--ink)] bg-[var(--ink)] text-white" : "border-[var(--line)]"}`}>{on ? "✓" : ""}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="flex items-center gap-1.5 px-2.5 pb-1 pt-2 text-xs text-[var(--muted-ink)]">
            <span className="rep-swatch rep-swatch--not-on-bilt opacity-60" style={{ width: 6, height: 6 }} /><span className="rep-swatch rep-swatch--not-on-bilt" style={{ width: 12, height: 12 }} />Bigger = stronger lead
          </p>
        </div>
      )}
    </div>
  );
}

function LayersIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" aria-hidden>
      <path d="M8 2 1.5 5.5 8 9l6.5-3.5L8 2Z" /><path d="m1.5 8.5 6.5 3.5 6.5-3.5" /><path d="m1.5 11.5 6.5 3.5 6.5-3.5" opacity=".5" />
    </svg>
  );
}

interface Stop { r: Ranked; walk: number }

/**
 * Plans `goal` stops: from where the rep stands, repeatedly take the venue that best trades lead score against
 * the walk to it (about 1 score point per 12 metres). Taken and declined venues are left out.
 */
function planRoute(candidates: Ranked[], here: { lat: number; lng: number }, goal: number): Stop[] {
  const left = [...candidates];
  const out: Stop[] = [];
  let at = here;
  while (out.length < goal && left.length) {
    let best = 0, bestValue = -Infinity;
    left.forEach((r, i) => {
      const value = r.venue.score - metresBetween(at, r.venue) / 12;
      if (value > bestValue) { bestValue = value; best = i; }
    });
    const [r] = left.splice(best, 1);
    out.push({ r, walk: Math.max(1, Math.round(metresBetween(at, r.venue) / WALK_M_PER_MIN)) });
    at = r.venue;
  }
  return out;
}

function PlanCard({ plan, goal, onPick, onClear }: { plan: Stop[]; goal: number; onPick: (id: string) => void; onClear: () => void }) {
  const total = plan.reduce((n, s) => n + s.walk, 0);
  return (
    <div className="pointer-events-auto rep-glass w-full max-w-md rounded-2xl px-4 py-3">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-medium">{plan.length} stop{plan.length === 1 ? "" : "s"} · about {total} min walking</p>
        <button onClick={onClear} className="text-sm text-[var(--muted-ink)] underline underline-offset-4">Clear</button>
      </div>
      {plan.length < goal && <p className="mt-0.5 text-xs text-[var(--muted-ink)]">Only {plan.length} open venue{plan.length === 1 ? "" : "s"} in range. Widen the radius or turn layers back on.</p>}
      <ol className="mt-2 max-h-40 space-y-1 overflow-y-auto">
        {plan.map((s, i) => (
          <li key={s.r.venue.id}>
            <button onClick={() => onPick(s.r.venue.id)} className="flex w-full items-center gap-2.5 text-left text-sm">
              <span className="grid size-5 shrink-0 place-items-center rounded-full bg-[var(--ink)] text-[11px] font-semibold text-white">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate">{s.r.venue.name}</span>
              <span className="shrink-0 text-xs text-[var(--muted-ink)]">{s.walk} min · {s.r.venue.score}/100</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

function VenueRow({ r, rep, active, dim, onSelect }: { r: Ranked; rep: Rep; active: boolean; dim: boolean; onSelect: () => void }) {
  const taken = r.claim && r.claim.rep.id !== rep.id;
  const mine = r.claim?.rep.id === rep.id;
  const v = r.venue;
  const no = declined(v);

  return (
    <li className={`transition-[opacity,filter] duration-300 motion-reduce:transition-none ${dim ? "opacity-35 grayscale" : no ? "opacity-55 grayscale" : ""}`}>
      <button onClick={onSelect} aria-pressed={active} className={`block w-full px-4 py-3.5 text-left ${active ? "bg-[var(--wash)]" : ""}`}>
        <span className="flex items-start justify-between gap-3">
          <span className={taken ? "text-[var(--muted-ink)]" : ""}>
            <span className="flex items-center gap-2 text-[17px] font-medium">{v.visits.length > 0 && <span className={`rep-swatch ${no ? "rep-swatch--declined" : "rep-swatch--visited"}`} title={no ? "Declined last visit" : "Visited before"} />}{v.name}{v.visits.length > 0 && <span className="sr-only">, {no ? "declined last visit" : "visited before"}</span>}</span>
            <span className="block text-sm text-[var(--muted-ink)]">{v.category.replace(/ restaurant$/i, "")} · {r.minutes} min walk · {v.score}/100</span>
          </span>
          {(taken || mine) && <span className={`rep-chip rep-chip--${taken ? "taken" : "mine"}`}>{taken ? r.claim!.rep.name.split(" ")[0] : "Yours"}</span>}
        </span>
        {!taken && r.reasons.length > 0 && (
          <span className="mt-1 block text-sm">{r.reasons.map((x, i) => <span key={x.text}>{i > 0 && " · "}{x.text}{x.mock && <> <Mock /></>}</span>)}</span>
        )}
        {taken && <span className="mt-1 block text-sm text-[var(--muted-ink)]">{r.claim!.rep.name} is visiting.</span>}
        <span className="mt-1.5 block"><Tag source={{ cited: "Google Maps via String, Bilt" }} /></span>
      </button>
    </li>
  );
}

function Sheet({ r, rep, busy, error, onClose, onClaim, onUnclaim, onPrep }: { r: Ranked; rep: Rep; busy: boolean; error: string | null; onClose: () => void; onClaim: () => void; onUnclaim: () => void; onPrep: () => void }) {
  const v = r.venue;
  const takenBy = r.claim && r.claim.rep.id !== rep.id ? r.claim.rep : null;
  const mine = r.claim?.rep.id === rep.id;
  const links = mapsLinks(v);
  return (
    <div className="rep-sheet rounded-t-[1.25rem] px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 md:rounded-[1.25rem]">
      <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--line)] md:hidden" />
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-2xl">{v.name}</h2>
          <p className="text-sm text-[var(--muted-ink)]">{v.category.replace(/ restaurant$/i, "")} · {v.address} · {r.minutes} min walk · {BILT_LABEL[v.bilt]}</p>
        </div>
        <button onClick={onClose} aria-label="Close" className="grid size-9 shrink-0 place-items-center rounded-full bg-[var(--wash)]"><CloseIcon /></button>
      </div>
      <p className="mt-2 text-[15px]">{v.line}</p>
      {v.visits.length > 0 && <Notes visits={v.visits} />}
      {takenBy ? (
        <p className="mt-4 rounded-2xl bg-[var(--wash)] px-4 py-3 text-sm text-[var(--muted-ink)]">{takenBy.name} is visiting this one. You can&rsquo;t claim it until they end the visit or it goes idle for 45 minutes.</p>
      ) : mine ? (
        <div className="mt-4 grid grid-cols-2 gap-2">
          <a href={links.google} target="_blank" rel="noreferrer" className={`${PILL} bg-[var(--wash)]`}>Google Maps</a>
          <a href={links.apple} target="_blank" rel="noreferrer" className={`${PILL} bg-[var(--wash)]`}>Apple Maps</a>
          <button onClick={onPrep} className={`${PILL} col-span-2 bg-[var(--ink)] text-white`}>Open prep</button>
          <button onClick={onUnclaim} disabled={busy} className="col-span-2 h-11 text-sm text-[var(--muted-ink)] underline underline-offset-4">{busy ? "Unclaiming…" : "Unclaim this visit"}</button>
        </div>
      ) : (
        <button onClick={onClaim} disabled={busy} className={`${PILL} mt-4 w-full bg-[var(--ink)] text-white`}>{busy ? "Claiming…" : "Claim this visit"}</button>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-[var(--miss)]">{error}</p>}
    </div>
  );
}

/** What the team said after earlier visits, newest first. */
function Notes({ visits }: { visits: PastVisit[] }) {
  return (
    <section className="mt-4 rounded-2xl bg-[var(--wash)] px-4 py-3" aria-label="Notes from earlier visits">
      <p className="flex items-center gap-2 text-sm font-medium"><span className={`rep-swatch ${visits[0]?.outcome === "Said no" ? "rep-swatch--declined" : "rep-swatch--visited"}`} />{visits[0]?.outcome === "Said no" ? "Declined last visit" : "Visited before"} <Mock /></p>
      <ul className="mt-2 max-h-48 space-y-3 overflow-y-auto">
        {visits.map((x) => (
          <li key={x.date + x.rep} className="flex gap-2.5">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[var(--teal)] text-[11px] font-medium text-white">{initials(x.rep)}</span>
            <span className="min-w-0">
              <span className="block text-sm"><b className="font-medium">{x.rep}</b> <span className="text-[var(--muted-ink)]">· {new Date(x.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })} · {x.outcome}</span></span>
              <span className="block text-sm">{x.note}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const initials = (n: string) => n.split(" ").map((x) => x[0]).join("").slice(0, 2);
