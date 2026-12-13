"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { biltKey, LeadMap } from "@/components/lead-map";
import { PRIMARY, Problem, StatusTag } from "@/components/ui";
import { count, startResearch, useLive, type BiltVenue, type Lead, type Leads } from "@/lib/backend";

/** One large figure with a plain label under it. */
const Figure = ({ value, label }: { value: string; label: string }) => (
  <div className="min-w-0">
    <dt className="font-display text-[2.6rem] font-extrabold leading-none tracking-tight"><span className="hl">{value}</span></dt>
    <dd className="mt-2 text-sm leading-snug text-muted">{label}</dd>
  </div>
);

const PRIORITY = { high: "High priority", medium: "Medium priority", low: "Low priority" } as const;
const SHEET = "slip card-in px-5 pb-7 pt-7";
const Close = ({ onClose }: { onClose: () => void }) => (
  <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 -mt-2 flex size-11 shrink-0 items-center justify-center text-2xl text-ink transition active:scale-90">×</button>
);

/**
 * One lead, cut to what says whether it is worth the walk: which place it is, how many people
 * live near it, how well it is rated, and the next step. Material for the pitch itself (neighbours
 * on Bilt, health grade, licence, phone, website) is on the restaurant's own screen.
 */
function Card({ lead, onClose }: { lead: Lead; onClose: () => void }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const research = () => startResearch(lead.id).then(() => router.push(`/lead/${lead.id}`), (e: Error) => setError(e.message));
  return (
    <section aria-label={lead.name} className={SHEET}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="label">{PRIORITY[lead.priority]} · ranked {lead.rank}</p>
          <h2 className="mt-1.5 text-[1.75rem] leading-[1.1]">{lead.name}</h2>
          <p className="mt-1.5 truncate text-sm text-muted">{lead.category} · {lead.address}</p>
        </div>
        <Close onClose={onClose} />
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-5 border-t-[1.5px] border-dashed border-line pt-5 empty:hidden">
        {lead.city && <Figure value={count(lead.city.homes.units)} label="homes within a 5 minute walk" />}
        {lead.rating !== undefined && <Figure value={lead.rating.toFixed(1)} label={`stars from ${count(lead.reviews ?? 0)} Google reviews`} />}
      </dl>

      <div className="mt-6">
        {error && <p role="alert" className="mb-3 text-sm font-medium text-bad">{error}</p>}
        {lead.status === "new"
          ? <button type="button" onClick={research} className={PRIMARY}>Research this restaurant</button>
          : <Link href={`/lead/${lead.id}`} className={`${PRIMARY} gap-3`}>See research <StatusTag status={lead.status} onDark /></Link>}
      </div>
    </section>
  );
}

/** A restaurant already on Bilt: what Bilt's own listing offers there. */
function BiltCard({ venue, onClose }: { venue: BiltVenue; onClose: () => void }) {
  return (
    <section aria-label={venue.name} className={SHEET}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="stamp text-[11px] text-accent">Already on Bilt</p>
          <h2 className="mt-2.5 text-[1.75rem] leading-[1.1]">{venue.name}</h2>
          <p className="mt-1 truncate text-sm text-muted">{venue.category}</p>
        </div>
        <Close onClose={onClose} />
      </div>
      <div className="mt-5 border-t-[1.5px] border-dashed border-line pt-4">
        <span className="label mb-1 block">What members get</span>
        {venue.offers.length > 0
          ? <ul>{venue.offers.map((o) => <li key={o}>{o}</li>)}</ul>
          : venue.earnsPoints ? "Points when they eat here" : "A table booked through Bilt; no points offer is listed"}
      </div>
      {venue.biltUrl && <a href={venue.biltUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex min-h-11 items-center text-sm text-muted underline decoration-line decoration-2 underline-offset-4">Its page on Bilt</a>}
    </section>
  );
}

export default function MapPage() {
  const { data, error } = useLive<Leads>("/leads", 15000);
  const [selected, setSelected] = useState<string | null>(null);
  // What the card shows. It outlives the selection, so the card still has its contents while it slides away.
  const [carded, setCarded] = useState<string | null>(null);
  const select = (id: string | null) => { setSelected(id); if (id) setCarded(id); };
  const lead = data?.leads.find((l) => l.id === carded) ?? null;
  const onBilt = data?.onBilt.find((v) => biltKey(v.name) === carded) ?? null;
  const open = selected !== null && Boolean(lead || onBilt);

  if (error) return <main className="mx-auto w-full max-w-md p-5"><Problem title="The map could not be loaded.">{error}</Problem></main>;
  if (!data) return <p className="p-6 text-muted">Loading…</p>;
  const { liveCheck } = data;

  return (
    <main className="relative h-dvh overflow-hidden">
      <LeadMap data={data} me={data.area.center} selected={open ? selected : null} onSelect={select} />

      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-3 p-3">
        <div className="tag-card panel-in pointer-events-auto max-w-[72%] rounded-2xl px-4 py-3">
          <h1 className="text-[1.15rem] leading-tight">Within a mile of {data.area.name}</h1>
          <p className="mt-1 text-sm leading-snug text-muted">{data.leads.length} restaurants not on Bilt · {data.leads.filter((l) => l.priority === "high").length} high priority</p>
          <p className="mt-1 flex items-center gap-1.5 text-sm" title="A made-up spot in the middle of the area, not this device's real location.">
            <span aria-hidden className="size-2 rounded-full bg-you" />
            Demo location <span className="text-muted">· not your real one</span>
          </p>
          {liveCheck.error
            ? <p role="alert" className="mt-1 text-sm font-medium text-bad" title={liveCheck.failed.join(", ")}>{liveCheck.checked === 0 ? "Live Bilt check is failing" : `${liveCheck.failed.length} could not be checked on Bilt`}</p>
            : liveCheck.checked < liveCheck.total && <p className="mt-1 text-sm text-muted">Checking Bilt live: {liveCheck.checked} of {liveCheck.total}</p>}
        </div>
        <Link href="/sources" className="tag-card panel-in pointer-events-auto flex h-11 items-center rounded-full px-4 font-mono text-[11px] uppercase tracking-wider">Sources</Link>
      </div>

      <p data-hidden={open} className="legend tag-card pointer-events-none absolute inset-x-0 bottom-9 z-10 mx-auto flex w-fit max-w-[calc(100%-1.5rem)] flex-wrap items-center justify-center gap-x-4 gap-y-1.5 rounded-2xl px-4 py-2.5 text-xs text-ink">
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-3.5 rounded-full bg-ink shadow-[1.5px_2px_0_0_rgb(14_42_30_/_0.4)]" />High</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-full border-[1.5px] border-ink bg-sheet" />Medium</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-2 rounded-full bg-faint" />Low</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="mark-dot size-3 rounded-full" />Researched</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="flex size-3 items-center justify-center rounded-full bg-bad text-[8px] font-bold leading-none text-white">!</span>Failed</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-2 rounded-full bg-accent opacity-50" />On Bilt</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-full bg-you" />You</span>
      </p>

      <div data-open={open} inert={!open} className="sheet absolute inset-x-0 bottom-0 z-10 mx-auto max-w-md">
        {lead ? <Card key={lead.id} lead={lead} onClose={() => select(null)} /> : onBilt ? <BiltCard key={onBilt.name} venue={onBilt} onClose={() => select(null)} /> : null}
      </div>
    </main>
  );
}
