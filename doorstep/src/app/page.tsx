"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { biltKey, LeadMap, walkMinutes, type LeadMark } from "@/components/lead-map";
import { PRIMARY, Problem, QUIET, SECONDARY, StatusTag } from "@/components/ui";
import { count, useLive, type BiltVenue, type LatLng, type Lead, type Leads } from "@/lib/backend";
import { claimVenue, releaseVenue, seedOtherClaims, touchVenue, useClaims, useHere, useRep, type Claim } from "@/lib/rep";
import { REPS, toVenue, type PastVisit, type Rep } from "@/mock/data";

const PRIORITY = { high: "High priority", medium: "Medium priority", low: "Low priority" } as const;
const WALK_M_PER_MIN = 80;
/** How far the rep will walk, in minutes; 0 is the whole area. */
const RADII = [5, 10, 20, 0] as const;
const LIST_ROWS = 120;
const initials = (n: string) => n.split(" ").map((x) => x[0]).join("").slice(0, 2);
const first = (n: string) => n.split(" ")[0];
const kind = (category: string) => category.replace(/ restaurant$/i, "");

/** The team's earlier visits to a lead. Made up for the demo (src/mock), the same on every phone, and worked out once. */
const visitCache = new Map<string, PastVisit[]>();
function visitsOf(lead: Lead) {
  let v = visitCache.get(lead.id);
  if (!v) visitCache.set(lead.id, (v = toVenue(lead).visits));
  return v;
}

/** Layers of the map, as in a drawing app: switch a group off and it leaves the map, the list and the plan. */
type Layer = "high" | "medium" | "low" | "visited" | "declined" | "mine" | "taken" | "bilt";
const LAYERS: Array<{ key: Layer; label: string; swatch: string }> = [
  { key: "high", label: "High priority", swatch: "bg-ink" },
  { key: "medium", label: "Medium priority", swatch: "hollow-dot bg-sheet" },
  { key: "low", label: "Low priority", swatch: "bg-bar" },
  { key: "visited", label: "Visited before", swatch: "bg-sheet shadow-[inset_0_0_0_2.5px_var(--color-visited)]" },
  { key: "declined", label: "Declined", swatch: "bg-bar opacity-50" },
  { key: "mine", label: "Yours", swatch: "bg-ink ring-2 ring-ink ring-offset-1" },
  { key: "taken", label: "Claimed by another rep", swatch: "bg-taken" },
];
/** Every look a dot can have, for the key on the map. */
/** The legend names only the marks on the map right now: a layer switched off is not in it. */
const LEGEND: Array<[layer: Layer, label: string, swatch: string]> = [
  ["high", "High priority", "bg-ink"],
  ["medium", "Medium", "hollow-dot bg-sheet"],
  ["low", "Low", "bg-bar"],
  ["mine", "Your visit", "bg-ink ring-2 ring-ink ring-offset-1"],
  ["taken", "Claimed by a teammate", "bg-taken"],
  ["visited", "Visited before", "bg-sheet shadow-[inset_0_0_0_2.5px_var(--color-visited)]"],
  ["declined", "Declined", "bg-bar opacity-50"],
];
/** Off to begin with: the long tail of low-priority places, and the restaurants that need no visit. */
const OFF_AT_START: Layer[] = ["low"];

const Close = ({ onClose, label = "Close" }: { onClose: () => void; label?: string }) => (
  <button type="button" onClick={onClose} aria-label={label} className="-mr-2.5 -mt-2.5 flex size-11 shrink-0 items-center justify-center text-muted transition active:scale-90">
    <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
  </button>
);
/** Walking directions to the door, in the phone's own maps app. */
const directions = (lead: Lead) => `https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=${lead.location.lat},${lead.location.lng}`;
const metres = (a: LatLng, b: LatLng) => {
  const rad = Math.PI / 180;
  return Math.hypot((b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad), (b.lat - a.lat) * rad) * 6_371_000;
};

/**
 * Today's stops: from where the rep stands, keep taking the lead that best trades its score against the walk to
 * it (about one point of score for every 12 metres). Worked out once, when asked for, so the numbers hold while walking.
 */
function planRoute(candidates: Lead[], from: LatLng, goal: number) {
  const left = [...candidates], out: Lead[] = [];
  let at = from;
  while (out.length < goal && left.length) {
    let best = 0, value = -Infinity;
    left.forEach((l, i) => { const v = l.score - metres(at, l.location) / 12; if (v > value) { value = v; best = i; } });
    const [l] = left.splice(best, 1);
    out.push(l);
    at = l.location;
  }
  return out;
}

export default function MapPage() {
  const [rep, setRep] = useRep();
  // The rep is read from this phone, so the first paint waits for it.
  const ready = useSyncExternalStore(() => () => {}, () => true, () => false);
  if (!ready) return <main className="h-dvh" />;
  if (!rep) return <RepPicker onPick={setRep} />;
  return <Field rep={rep} onSwitch={() => setRep(null)} />;
}

function RepPicker({ onPick }: { onPick: (r: Rep) => void }) {
  return (
    <main className="feed mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pb-10 pt-12">
      <p className="label">Doorstep</p>
      <h1 className="mt-2 text-[2rem] leading-tight">Who&rsquo;s walking today?</h1>
      <ul className="card mt-8 divide-y divide-line !py-1">
        {REPS.map((r) => (
          <li key={r.id}>
            <button type="button" onClick={() => onPick(r)} className="flex w-full items-center gap-3 py-4 text-left text-lg font-medium">
              <span className="flex size-10 items-center justify-center rounded-full bg-wash text-sm font-semibold">{initials(r.name)}</span>{r.name}
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-4 px-1 text-sm text-muted">So the team can see which restaurant each of you is visiting.</p>
    </main>
  );
}

function Field({ rep, onSwitch }: { rep: Rep; onSwitch: () => void }) {
  const { data, error } = useLive<Leads>("/leads", 15000);
  const here = useHere();
  // The phone's own position counts only inside the area the leads cover; anywhere else the rep stands at a made-up spot in its middle.
  const area = data?.area;
  const live = Boolean(area && here.live && metres(here, area.center) <= area.radiusMeters);
  const me = useMemo(() => (live || !area ? { lat: here.lat, lng: here.lng } : area.center), [live, area, here.lat, here.lng]);
  const { claims, connected, synced } = useClaims();
  const [selected, setSelected] = useState<string | null>(null);
  // What the card shows. It outlives the selection, so the card still has its contents while it slides away.
  const [carded, setCarded] = useState<string | null>(null);
  const select = (id: string | null) => { setSelected(id); if (id) setCarded(id); setPanel(null); };
  const [radius, setRadius] = useState<number>(10);
  const [type, setType] = useState("all");
  const [off, setOff] = useState<ReadonlySet<Layer>>(new Set(OFF_AT_START));
  const [panel, setPanel] = useState<"layers" | "plan" | "list" | null>(null);
  const [goal, setGoal] = useState(5);
  const [plan, setPlan] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [claimError, setClaimError] = useState("");

  const all = useMemo(() => data?.leads ?? [], [data]);
  /** What the team knows about a lead: this rep holds it, another does, the last visit was a no, or someone has been. */
  const whoOf = (l: Lead): LeadMark["who"] => {
    const c = claims.get(l.id);
    if (c) return c.rep.id === rep.id ? "mine" : "taken";
    const v = visitsOf(l);
    return v[0]?.outcome === "Said no" ? "declined" : v.length ? "visited" : undefined;
  };
  // Within the walk and of the chosen type, before any layer is switched off: what the layer counts are of.
  const inRange = useMemo(() => all.filter((l) => (!radius || metres(me, l.location) <= radius * WALK_M_PER_MIN)), [all, me, radius]);
  const types = useMemo(() => {
    const n = new Map<string, number>();
    for (const l of inRange) n.set(kind(l.category), (n.get(kind(l.category)) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1]);
  }, [inRange]);
  const typed = type === "all" ? inRange : inRange.filter((l) => kind(l.category) === type);
  const counts = new Map<Layer, number>();
  for (const l of typed) for (const k of [l.priority, whoOf(l)]) if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
  // A restaurant already on Bilt is not a lead, so it is never drawn.
  const onBilt: BiltVenue[] = [];
  counts.set("bilt", data?.onBilt.length ?? 0);
  // A lead is drawn when its priority is switched on and so is whatever the team knows about it. A visit held by a rep
  // answers only to its own layer, and anything already researched stays whatever its priority.
  const shown = typed.filter((l) => {
    const who = whoOf(l);
    if (who === "mine" || who === "taken") return !off.has(who);
    return (!off.has(l.priority) || l.status !== "new") && !(who && off.has(who));
  });
  const stops = (plan ?? []).flatMap((id) => all.find((l) => l.id === id) ?? []);
  const drawn = [...shown];
  for (const l of [...stops, ...all.filter((x) => x.id === selected)]) if (!drawn.includes(l)) drawn.push(l);
  const marks = new Map<string, LeadMark>();
  for (const l of drawn) {
    const who = whoOf(l), step = stops.indexOf(l) + 1;
    if (who || step) marks.set(l.id, { who, step: step || undefined, rep: who === "taken" ? first(claims.get(l.id)!.rep.name) : undefined });
  }

  const mine = [...claims.values()].find((c) => c.rep.id === rep.id);
  const lead = all.find((l) => l.id === carded) ?? null;
  const bilt = data?.onBilt.find((v) => biltKey(v.name) === carded) ?? null;
  const open = selected !== null && Boolean(lead || bilt);

  // Demo: the other reps are already out, each holding a lead a short walk from here, so the map shows what that looks like.
  const seeded = useRef(false);
  useEffect(() => {
    if (!synced || seeded.current || !all.length) return;
    seeded.current = true;
    const near = all.filter((l) => metres(me, l.location) <= 20 * WALK_M_PER_MIN).filter((_, i) => i % 2 === 1);
    void seedOtherClaims(rep, near.map((l) => ({ id: l.id, ...l.location })), claims);
  }, [synced, all, me, rep, claims]);

  // While this rep holds a visit, the others are told roughly where they are (to about ten metres, so not on every flicker of the GPS).
  const mineId = mine?.venueId, spot = `${me.lat.toFixed(4)},${me.lng.toFixed(4)}`;
  useEffect(() => {
    if (mineId) touchVenue(mineId, rep, me).catch(() => {});
    // `spot` stands for `me`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mineId, rep, spot]);

  const act = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setClaimError("");
    try { await work(); } catch (e) { setClaimError((e as Error).message); } finally { setBusy(false); }
  };
  const claim = (l: Lead) => act(async () => {
    if (mine && mine.venueId !== l.id) await releaseVenue(mine.venueId, rep, "released");
    await claimVenue(l.id, rep, me);
  });
  const makePlan = () => {
    const open = shown.filter((l) => { const who = whoOf(l); return who !== "taken" && who !== "declined"; });
    setPlan(planRoute(open, me, goal).map((l) => l.id));
    setSelected(null);
  };

  if (error) return <main className="mx-auto w-full max-w-md p-5"><Problem title="The map could not be loaded.">{error}</Problem></main>;
  if (!data) return <p className="p-6 text-muted">Loading…</p>;
  const { liveCheck } = data;
  const toggle = (k: Layer) => setOff((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const float = "tag-card pointer-events-auto flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold";

  return (
    <main className="relative h-dvh overflow-hidden">
      <LeadMap areaName={data.area.name} leads={drawn} onBilt={onBilt} me={me} live={live} selected={open ? selected : null} onSelect={select}
        marks={marks} route={stops.length ? [me, ...stops.map((l) => l.location)] : []} radiusM={radius ? radius * WALK_M_PER_MIN : undefined} focus={open || stops.length > 0} />

      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-3 p-4">
        <div className="flex min-w-0 flex-col items-start gap-2">
          <div className="tag-card panel-in pointer-events-auto min-w-0 rounded-[22px] px-4 py-2.5">
            <h1 className="text-sm font-semibold leading-snug tracking-normal">Near {data.area.name}</h1>
            <p className="flex items-center gap-1.5 whitespace-nowrap text-xs leading-snug text-muted" title={live ? "This phone's own location." : "The blue dot is a made-up spot in the area, not this device's real location."}>
              <span>{shown.length} of {all.length} leads</span>
              <span aria-hidden>·</span><span aria-hidden className="size-1.5 shrink-0 rounded-full bg-you" /><span>{live ? "your location" : "demo location"}</span>
            </p>
            {liveCheck.error
              ? <p role="alert" className="text-xs font-medium leading-snug text-bad" title={liveCheck.failed.join(", ")}>{liveCheck.checked === 0 ? "Live Bilt check is failing" : `${liveCheck.failed.length} could not be checked on Bilt`}</p>
              : liveCheck.checked < liveCheck.total && <p className="text-xs leading-snug text-muted">Checking Bilt live: {liveCheck.checked} of {liveCheck.total}</p>}
          </div>
          <label className={`${float} panel-in relative`}>
            {type === "all" ? "All types" : type}<Chevron />
            <select aria-label="Type of restaurant" value={type} onChange={(e) => setType(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0">
              <option value="all">All types ({inRange.length})</option>
              {types.map(([t, n]) => <option key={t} value={t}>{t} ({n})</option>)}
            </select>
          </label>
          <button type="button" onClick={() => setPanel(panel === "layers" ? null : "layers")} aria-expanded={panel === "layers"} className={`${float} panel-in`}>
            Layers<span className="font-medium text-muted">{LAYERS.length - off.size} on</span><Chevron up={panel === "layers"} />
          </button>
          {panel === "layers" && (
            <ul className="tag-card pointer-events-auto w-64 rounded-3xl p-1.5">
              {LAYERS.map(({ key, label, swatch }) => {
                const on = !off.has(key);
                return (
                  <li key={key}>
                    <button type="button" role="switch" aria-checked={on} onClick={() => toggle(key)} className={`flex min-h-11 w-full items-center gap-2.5 rounded-2xl px-3 text-left text-sm ${on ? "font-medium" : "text-muted"}`}>
                      <span aria-hidden className={`swatch ${swatch} ${on ? "" : "!opacity-30"}`} />
                      <span className="flex-1">{label}</span>
                      <span className="text-xs tabular-nums text-muted">{counts.get(key) ?? 0}</span>
                      <span aria-hidden className={`flex size-5 items-center justify-center rounded-md text-[11px] ${on ? "bg-ink text-sheet" : "shadow-[inset_0_0_0_1.5px_var(--color-bar)]"}`}>{on ? "✓" : ""}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <button type="button" onClick={onSwitch} aria-label={`${rep.name}. Switch rep`} className={`${float} panel-in !pl-1.5`}>
            <span className="flex size-7 items-center justify-center rounded-full bg-ink text-[11px] text-sheet">{initials(rep.name)}</span>{first(rep.name)}
            <span title={connected ? "Live updates on" : "Reconnecting"} className={`size-2 rounded-full ${connected ? "bg-accent" : "bg-bad"}`} />
          </button>
          <Link href="/sources" className={`${float} panel-in`}>Sources</Link>
          <ul aria-label="What the marks mean" className="tag-card panel-in pointer-events-auto space-y-1.5 rounded-2xl px-3 py-2.5 text-[11px] font-medium text-muted">
            {LEGEND.filter(([layer]) => !off.has(layer)).map(([, label, swatch]) => <li key={label} className="flex items-center gap-2"><span aria-hidden className={`swatch ${swatch}`} />{label}</li>)}
          </ul>
        </div>
      </div>

      <div data-hidden={open || panel === "list"} className="legend pointer-events-none absolute inset-x-0 bottom-0 z-10 mx-auto flex max-w-md flex-col gap-2 p-4 pb-8">
        {mine && (
          <Link href={`/lead/${mine.venueId}`} className="tag-card pointer-events-auto flex items-center justify-between gap-3 rounded-3xl bg-accent-soft px-4 py-3 text-sm">
            <span className="min-w-0 truncate">You&rsquo;re visiting <b className="font-semibold">{all.find((l) => l.id === mine.venueId)?.name ?? "a restaurant"}</b></span>
            <span className="shrink-0 font-semibold text-accent">Brief →</span>
          </Link>
        )}
        {shown.length === 0 && <p className="tag-card pointer-events-auto rounded-3xl px-4 py-3 text-sm text-muted">Nothing here{radius ? ` within ${radius} minutes` : ""}. Try a wider walk, another type, or switch a layer back on.</p>}
        {panel === "plan" && !plan && (
          <div className="tag-card pointer-events-auto flex items-center justify-between gap-3 rounded-3xl px-4 py-2.5">
            <span className="text-sm">Visit</span>
            <span className="flex items-center gap-1">
              <button type="button" aria-label="Fewer" onClick={() => setGoal((g) => Math.max(1, g - 1))} className="flex size-10 items-center justify-center rounded-full bg-wash text-lg">−</button>
              <span aria-live="polite" className="w-8 text-center text-lg font-semibold tabular-nums">{goal}</span>
              <button type="button" aria-label="More" onClick={() => setGoal((g) => Math.min(20, g + 1))} className="flex size-10 items-center justify-center rounded-full bg-wash text-lg">+</button>
            </span>
            <span className="text-sm">restaurants</span>
            <button type="button" onClick={makePlan} className="btn !h-10 !w-auto">Plan</button>
          </div>
        )}
        {plan && <PlanCard stops={stops} from={me} goal={goal} onPick={select} onClear={() => { setPlan(null); setPanel(null); }} />}
        <div className="flex items-end justify-between gap-2">
          <div role="radiogroup" aria-label="How far to walk" className="tag-card pointer-events-auto flex rounded-full p-1">
            {RADII.map((m) => (
              <button key={m} type="button" role="radio" aria-checked={radius === m} onClick={() => setRadius(m)} className={`h-8 whitespace-nowrap rounded-full px-3 text-[13px] ${radius === m ? "bg-ink font-semibold text-sheet" : "font-medium text-muted"}`}>{m ? `${m} min` : "All"}</button>
            ))}
          </div>
          <span className="flex gap-2">
            {!plan && <button type="button" onClick={() => setPanel(panel === "plan" ? null : "plan")} aria-expanded={panel === "plan"} className={float}>Plan</button>}
            <button type="button" onClick={() => setPanel("list")} className={float}>List<span className="font-medium tabular-nums text-muted">{shown.length}</span></button>
          </span>
        </div>
      </div>

      <section aria-label="Restaurants" data-open={panel === "list"} inert={panel !== "list"} className="drawer absolute inset-x-0 bottom-0 z-20 mx-auto flex max-h-[72dvh] max-w-md flex-col rounded-t-[28px]">
        <div className="flex items-center justify-between px-5 pt-4">
          <h2 className="text-lg">{shown.length} restaurant{shown.length === 1 ? "" : "s"}, best first</h2>
          <Close onClose={() => setPanel(null)} label="Close list" />
        </div>
        <ol className="card mx-3 mb-4 mt-1 divide-y divide-line overflow-y-auto !p-0">
          {panel === "list" && shown.slice(0, LIST_ROWS).map((l) => <Row key={l.id} lead={l} me={me} who={whoOf(l)} claim={claims.get(l.id)} onSelect={() => select(l.id)} />)}
          {shown.length > LIST_ROWS && <li className="px-4 py-3 text-sm text-muted">And {shown.length - LIST_ROWS} more. Narrow the walk or the type to see them.</li>}
        </ol>
      </section>

      <div data-open={open} inert={!open} className="sheet absolute inset-x-0 bottom-0 z-10 mx-auto max-w-md">
        {lead
          ? <Card key={lead.id} lead={lead} who={whoOf(lead)} claim={claims.get(lead.id)} busy={busy} error={claimError} onClose={() => { select(null); setClaimError(""); }}
              onClaim={() => claim(lead)} onUnclaim={() => act(() => releaseVenue(lead.id, rep, "released"))} />
          : bilt ? <BiltCard key={bilt.name} venue={bilt} onClose={() => select(null)} /> : null}
      </div>
    </main>
  );
}

const Chevron = ({ up = false }: { up?: boolean }) => (
  <svg aria-hidden viewBox="0 0 12 12" className={`size-3 text-muted transition-transform ${up ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="m2.5 4.5 3.5 3.5 3.5-3.5" /></svg>
);

function PlanCard({ stops, from, goal, onPick, onClear }: { stops: Lead[]; from: LatLng; goal: number; onPick: (id: string) => void; onClear: () => void }) {
  const walks = stops.map((l, i) => walkMinutes(i ? stops[i - 1].location : from, l.location));
  return (
    <div className="tag-card pointer-events-auto rounded-3xl px-4 py-3">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-semibold">{stops.length} stop{stops.length === 1 ? "" : "s"} · about {walks.reduce((a, b) => a + b, 0)} min on foot</p>
        <button type="button" onClick={onClear} className="text-sm text-muted underline underline-offset-4">Clear</button>
      </div>
      {stops.length < goal && <p className="mt-0.5 text-xs text-muted">Only {stops.length} open to visit in range. Widen the walk or switch layers back on.</p>}
      <ol className="mt-2 max-h-40 space-y-0.5 overflow-y-auto">
        {stops.map((l, i) => (
          <li key={l.id}>
            <button type="button" onClick={() => onPick(l.id)} className="flex min-h-9 w-full items-center gap-2.5 text-left text-sm">
              <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-ink text-[11px] font-bold text-sheet">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate font-medium">{l.name}</span>
              <span className="shrink-0 text-xs tabular-nums text-muted">{walks[i]} min · {l.score}/100</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Row({ lead, me, who, claim, onSelect }: { lead: Lead; me: LatLng; who: LeadMark["who"]; claim?: Claim; onSelect: () => void }) {
  return (
    <li className={who === "declined" ? "opacity-55" : ""}>
      <button type="button" onClick={onSelect} className="block w-full px-4 py-3 text-left">
        <span className="flex items-start justify-between gap-3">
          <span className="min-w-0 truncate text-[15px] font-semibold">{lead.name}</span>
          {who === "taken" && <span className="chip shrink-0 !bg-taken text-white">{first(claim!.rep.name)}</span>}
          {who === "mine" && <span className="chip shrink-0 !bg-ink text-sheet">Yours</span>}
          {lead.status !== "new" && !who && <StatusTag status={lead.status} />}
        </span>
        <span className="block truncate text-sm text-muted">
          {PRIORITY[lead.priority].replace(" priority", "")} · {kind(lead.category)} · {walkMinutes(me, lead.location)} min{lead.rating !== undefined && ` · ${lead.rating.toFixed(1)}★`}
          {(who === "visited" || who === "declined") && <> · {who === "declined" ? "declined" : "visited"} </>}
        </span>
      </button>
    </li>
  );
}

/**
 * One lead. The numbers that say whether it is worth the walk (rating, homes nearby, minutes on foot) are on its
 * pill, so the card holds which place it is, what the team already knows, and the next step: claim the visit, then open its brief.
 */
function Card({ lead, who, claim, busy, error, onClose, onClaim, onUnclaim }: { lead: Lead; who: LeadMark["who"]; claim?: Claim; busy: boolean; error: string; onClose: () => void; onClaim: () => void; onUnclaim: () => void }) {
  const visits = visitsOf(lead);
  return (
    <section aria-label={lead.name}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[1.375rem] leading-tight">{lead.name}</h2>
          <p className="mt-1 text-sm text-muted">{PRIORITY[lead.priority]} · {lead.category}</p>
          <p className="truncate text-sm text-muted">{lead.address}{lead.reviews !== undefined && ` · ${count(lead.reviews)} reviews`}</p>
        </div>
        <Close onClose={onClose} />
      </div>
      <p className="mt-3 text-[15px]">{lead.reason}</p>
      {visits.length > 0 && (
        <div className="mt-3 rounded-2xl bg-wash px-4 py-3">
          <p className="flex items-center gap-2 text-sm font-semibold">{visits[0].outcome === "Said no" ? "Declined last visit" : "Visited before"}</p>
          <ul className="mt-2 max-h-32 space-y-2.5 overflow-y-auto">
            {visits.map((x) => (
              <li key={x.date + x.rep} className="text-sm">
                <span className="font-medium">{x.rep}</span> <span className="text-muted">· {new Date(x.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })} · {x.outcome}</span>
                <span className="block">{x.note}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {error && <p role="alert" className="mt-3 text-sm font-medium text-bad">{error}</p>}
      {who === "taken" ? (
        <p className="mt-4 rounded-2xl bg-wash px-4 py-3 text-sm text-muted">{claim!.rep.name} is visiting this one. It frees up when they end the visit, or after 45 idle minutes.</p>
      ) : (
        <div className="mt-4 flex gap-2.5">
          {who === "mine"
            ? <Link href={`/lead/${lead.id}`} className={`${PRIMARY} flex-1 gap-2.5`}>Open brief {lead.status !== "new" && <StatusTag status={lead.status} onDark />}</Link>
            : <button type="button" onClick={onClaim} disabled={busy} className={`${PRIMARY} flex-1`}>{busy ? "Claiming…" : "Claim this visit"}</button>}
          <a href={directions(lead)} target="_blank" rel="noreferrer" className={`${SECONDARY} !w-auto`}>Directions</a>
        </div>
      )}
      <p className="flex justify-center gap-6">
        {who === "mine" ? <button type="button" onClick={onUnclaim} disabled={busy} className={QUIET}>{busy ? "Unclaiming…" : "Unclaim this visit"}</button> : <Link href={`/lead/${lead.id}`} className={QUIET}>See the brief first</Link>}
      </p>
    </section>
  );
}

/** A restaurant already on Bilt: what Bilt's own listing offers there. */
function BiltCard({ venue, onClose }: { venue: BiltVenue; onClose: () => void }) {
  return (
    <section aria-label={venue.name}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="chip bg-accent-soft text-accent">Already on Bilt</p>
          <h2 className="mt-2.5 text-[1.375rem] leading-tight">{venue.name}</h2>
          <p className="mt-1 truncate text-sm text-muted">{venue.category}</p>
        </div>
        <Close onClose={onClose} />
      </div>
      <div className="mt-4 border-t border-line pt-4">
        <span className="label mb-1 block">What members get</span>
        {venue.offers.length > 0
          ? <ul>{venue.offers.map((o) => <li key={o}>{o}</li>)}</ul>
          : venue.earnsPoints ? "Points when they eat here" : "A table booked through Bilt; no points offer is listed"}
      </div>
      {venue.biltUrl && <a href={venue.biltUrl} target="_blank" rel="noreferrer" className={QUIET}>Its page on Bilt</a>}
    </section>
  );
}
