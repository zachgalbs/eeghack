"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, CloseIcon } from "@/components/rep/icons";
import { RepMap, type Pin, type Trail } from "@/components/rep/rep-map";
import { BILT_LABEL, Card, EASE_OUT, mapsLinks, Mock, PILL, rankByFit, SourcesToggle, Tag, type Ranked } from "@/components/rep/ui";
import { claimVenue, releaseVenue, seedOtherClaims, touchVenue, useClaims, useHere, useHour, useHourOverride, useRep } from "@/lib/rep";
import { DEFAULT_RADIUS_MIN, RADIUS_OPTIONS_MIN, WALK_M_PER_MIN } from "@/mock/config";
import { declined, hourLabel, REPS, type PastVisit, type Rep, type Venue } from "@/mock/data";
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
  const ranked = useMemo(() => (type === "all" ? nearby : nearby.filter((r) => r.venue.cuisine === type)), [nearby, type]);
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

  const pins: Pin[] = ranked.map(({ venue: v, claim }) => ({
    id: v.id, lat: v.lat, lng: v.lng,
    kind: claim ? (claim.rep.id === rep.id ? "mine" : "taken") : declined(v) ? "declined" : v.visits.length ? "visited" : v.bilt,
    label: claim && claim.rep.id !== rep.id ? claim.rep.name.split(" ")[0] : v.name,
    weight: hi > lo ? (v.score - lo) / (hi - lo) : 0.5,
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
      <RepMap center={here} radiusM={radius * WALK_M_PER_MIN} pins={pins} trails={trails} selected={selected} onSelect={setSelected} className="h-svh w-full" />
      <header className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <span className="flex flex-col items-start gap-1.5">
          <span className="pointer-events-auto rep-glass rounded-full px-3.5 py-2 text-sm font-semibold tracking-[0.18em]">BILT</span>
          {list.state === "ok" && <span className="rep-glass rounded-full px-2.5 py-1 text-[11px] text-[var(--muted-ink)]">{list.area}{!here.live && <> · demo: {here.label}</>}</span>}
          {types.length > 1 && <TypeFilter types={types} value={type} onChange={setType} />}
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
        <Legend />
        <div className="flex w-full items-end justify-between gap-2">
          <div role="radiogroup" aria-label="Walking radius" className="pointer-events-auto rep-glass flex rounded-full p-1">
            {RADIUS_OPTIONS_MIN.map((m) => (
              <button key={m} role="radio" aria-checked={radius === m} onClick={() => setRadius(m)} className="relative whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm">
                {radius === m && <motion.span layoutId="radius" className="absolute inset-0 rounded-full bg-[var(--wash)]" transition={{ duration: reduce ? 0 : 0.45, ease: EASE_OUT }} />}
                <span className={`relative ${radius === m ? "font-medium" : "text-[var(--muted-ink)]"}`}>{m} min</span>
              </button>
            ))}
          </div>
          {ranked.length > 0 && (
            <button onClick={() => setListOpen(true)} className="pointer-events-auto rep-glass rounded-full px-4 py-2.5 text-sm font-medium">List · {ranked.length}</button>
          )}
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

function Legend() {
  return (
    <div className="pointer-events-auto rep-glass flex max-w-md flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl px-3 py-2 text-xs text-[var(--muted-ink)]">
      <span className="flex items-center gap-1.5"><span className="rep-swatch rep-swatch--not-on-bilt opacity-60" style={{ width: 6, height: 6 }} /><span className="rep-swatch rep-swatch--not-on-bilt" style={{ width: 12, height: 12 }} />Bigger = stronger lead</span>
      {(["not-on-bilt"] as const).map((k) => (
        <span key={k} className="flex items-center gap-1.5"><span className={`rep-swatch rep-swatch--${k}`} />Unclaimed</span>
      ))}
      <span className="flex items-center gap-1.5"><span className="rep-swatch rep-swatch--visited" />Visited before</span>
      <span className="flex items-center gap-1.5"><span className="rep-swatch rep-swatch--declined" />Declined</span>
      <span className="flex items-center gap-1.5"><span className="rep-swatch rep-swatch--mine" />Yours</span>
      <span className="flex items-center gap-1.5"><span className="rep-swatch rep-swatch--taken" />Claimed by another rep</span>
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
