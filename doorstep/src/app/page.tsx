"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { biltKey, LeadMap } from "@/components/lead-map";
import { PRIMARY, Problem, QUIET, SECONDARY, StatusTag } from "@/components/ui";
import { count, startResearch, useLive, type BiltVenue, type Lead, type Leads } from "@/lib/backend";

const PRIORITY = { high: "High priority", medium: "Medium priority", low: "Low priority" } as const;
const Close = ({ onClose }: { onClose: () => void }) => (
  <button type="button" onClick={onClose} aria-label="Close" className="-mr-2.5 -mt-2.5 flex size-11 shrink-0 items-center justify-center text-muted transition active:scale-90">
    <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
  </button>
);
/** Walking directions to the door, in the phone's own maps app. */
const directions = (lead: Lead) => `https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=${lead.location.lat},${lead.location.lng}`;

/**
 * One lead. The numbers that say whether it is worth the walk (rating, homes nearby, minutes on
 * foot) are on its pill, so the card holds only which place it is and what to do next. Material
 * for the pitch itself (neighbours on Bilt, health grade, licence, phone, website) is on the restaurant's own screen.
 */
function Card({ lead, onClose }: { lead: Lead; onClose: () => void }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const research = () => startResearch(lead.id).then(() => router.push(`/lead/${lead.id}`), (e: Error) => setError(e.message));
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
      {error && <p role="alert" className="mt-3 text-sm font-medium text-bad">{error}</p>}
      <div className="mt-4 flex gap-2.5">
        {lead.status === "new"
          ? <button type="button" onClick={research} className={`${PRIMARY} flex-1`}>Research</button>
          : <Link href={`/lead/${lead.id}`} className={`${PRIMARY} flex-1 gap-2.5`}>See research <StatusTag status={lead.status} onDark /></Link>}
        <a href={directions(lead)} target="_blank" rel="noreferrer" className={`${SECONDARY} !w-auto`}>Directions</a>
      </div>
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

      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-3 p-4">
        <div className="tag-card panel-in pointer-events-auto min-w-0 rounded-[22px] px-4 py-2.5">
          <h1 className="text-sm font-semibold leading-snug tracking-normal">Near {data.area.name}</h1>
          <p className="flex items-center gap-1.5 whitespace-nowrap text-xs leading-snug text-muted" title="The blue dot is a made-up spot in the middle of the area, not this device's real location.">
            <span>{data.leads.filter((l) => l.priority === "high").length} high priority</span>
            <span aria-hidden>·</span><span aria-hidden className="size-1.5 shrink-0 rounded-full bg-you" /><span>demo location</span>
          </p>
          {liveCheck.error
            ? <p role="alert" className="text-xs font-medium leading-snug text-bad" title={liveCheck.failed.join(", ")}>{liveCheck.checked === 0 ? "Live Bilt check is failing" : `${liveCheck.failed.length} could not be checked on Bilt`}</p>
            : liveCheck.checked < liveCheck.total && <p className="text-xs leading-snug text-muted">Checking Bilt live: {liveCheck.checked} of {liveCheck.total}</p>}
        </div>
        <Link href="/sources" className="tag-card panel-in pointer-events-auto flex h-11 shrink-0 items-center rounded-full px-4 text-[13px] font-semibold">Sources</Link>
      </div>

      <p data-hidden={open} className="legend tag-card pointer-events-none absolute inset-x-0 bottom-8 z-10 mx-auto flex w-fit max-w-[calc(100%-2rem)] flex-wrap items-center justify-center gap-x-3.5 gap-y-1 rounded-2xl px-3.5 py-2 text-[11px] font-medium text-muted">
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-full bg-ink" />High</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="hollow-dot size-2.5 rounded-full bg-sheet" />Medium</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-2 rounded-full bg-bar" />Low</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="mark-dot size-2.5 rounded-full" />Researched</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="flex size-3 items-center justify-center rounded-full bg-bad text-[8px] font-bold leading-none text-white">!</span>Failed</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-2 rounded-full bg-accent opacity-50" />On Bilt</span>
      </p>

      <div data-open={open} inert={!open} className="sheet absolute inset-x-0 bottom-0 z-10 mx-auto max-w-md">
        {lead ? <Card key={lead.id} lead={lead} onClose={() => select(null)} /> : onBilt ? <BiltCard key={onBilt.name} venue={onBilt} onClose={() => select(null)} /> : null}
      </div>
    </main>
  );
}
