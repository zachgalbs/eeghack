"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { biltKey, LeadMap, TOP } from "@/components/lead-map";
import { PRIMARY, Problem, StatusTag } from "@/components/ui";
import { count, startResearch, useLive, type BiltVenue, type LatLng, type Lead, type Leads } from "@/lib/backend";

/**
 * Where the rep is standing. For the demo this is a made-up spot, the middle of the ten best
 * leads, not the device's real location; the panel on the map says so.
 */
function demoLocation(leads: Lead[]): LatLng | null {
  const top = leads.slice(0, TOP);
  if (!top.length) return null;
  return { lat: top.reduce((n, l) => n + l.location.lat, 0) / top.length, lng: top.reduce((n, l) => n + l.location.lng, 0) / top.length };
}


/** One large figure with a plain label under it. */
const Figure = ({ value, label }: { value: string; label: string }) => (
  <div className="min-w-0">
    <dt className="font-display text-[2.25rem] leading-none">{value}</dt>
    <dd className="mt-1.5 text-sm leading-snug text-muted">{label}</dd>
  </div>
);

const SHEET = "card-in rounded-t-3xl bg-surface px-5 pb-6 pt-5 border-t border-line shadow-[0_-20px_60px_-20px_rgb(31_33_35_/_0.3)]";
const Close = ({ onClose }: { onClose: () => void }) => (
  <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 -mt-2 flex size-11 shrink-0 items-center justify-center text-2xl text-muted transition active:scale-90">×</button>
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
          <h2 className="text-2xl leading-tight">{lead.name}</h2>
          <p className="mt-1 truncate text-sm text-muted">{lead.category} · {lead.address}</p>
        </div>
        <Close onClose={onClose} />
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-5">
        {lead.city && <Figure value={count(lead.city.homes.units)} label="homes within a 5 minute walk" />}
        {lead.rating !== undefined && <Figure value={lead.rating.toFixed(1)} label={`stars from ${count(lead.reviews ?? 0)} Google reviews`} />}
      </dl>

      <div className="mt-5">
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
          <p className="flex items-center gap-1.5 text-xs text-bilt"><span aria-hidden className="size-1.5 rounded-full bg-bilt" />Already on Bilt</p>
          <h2 className="mt-1 text-2xl leading-tight">{venue.name}</h2>
          <p className="mt-1 truncate text-sm text-muted">{venue.category}</p>
        </div>
        <Close onClose={onClose} />
      </div>
      <div className="mt-4 border-t border-line pt-4 text-sm">
        <span className="block text-muted">What members get</span>
        {venue.offers.length > 0
          ? <ul>{venue.offers.map((o) => <li key={o}>{o}</li>)}</ul>
          : venue.earnsPoints ? "Points when they eat here" : "A table booked through Bilt; no points offer is listed"}
      </div>
      {venue.biltUrl && <a href={venue.biltUrl} target="_blank" rel="noreferrer" className="mt-4 inline-block text-sm text-muted underline underline-offset-4">Its page on Bilt</a>}
    </section>
  );
}

export default function MapPage() {
  const { data, error } = useLive<Leads>("/leads", 4000);
  const [selected, setSelected] = useState<string | null>(null);
  // What the card shows. It outlives the selection, so the card still has its contents while it slides away.
  const [carded, setCarded] = useState<string | null>(null);
  const select = (id: string | null) => { setSelected(id); if (id) setCarded(id); };
  const [allPins, setAllPins] = useState(false);
  const me = data ? demoLocation(data.leads) : null;
  const lead = data?.leads.find((l) => l.id === carded) ?? null;
  const onBilt = data?.onBilt.find((v) => biltKey(v.name) === carded) ?? null;
  const open = selected !== null && Boolean(lead || onBilt);

  if (error) return <main className="mx-auto w-full max-w-md p-5"><Problem title="The map could not be loaded.">{error}</Problem></main>;
  if (!data) return <p className="p-6 text-muted">Loading…</p>;
  const { liveCheck } = data;

  return (
    <main className="relative h-dvh overflow-hidden">
      <LeadMap data={data} me={me} selected={open ? selected : null} onSelect={select} onZoomed={setAllPins} />

      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-3 p-3">
        <div className="panel-in pointer-events-auto max-w-[75%] rounded-2xl bg-surface px-4 py-3 border border-line shadow-[0_2px_16px_rgb(31_33_35_/_0.2)]">
          <h1 className="font-sans text-base font-medium">{data.area.name}</h1>
          <p className="text-sm text-muted">{allPins || data.leads.length <= TOP ? `${data.leads.length} restaurants not on Bilt, ranked` : `Top ${TOP} of ${data.leads.length} not on Bilt · zoom in for all`}</p>
          <p className="mt-1 flex items-center gap-1.5 text-sm" title="A made-up spot in the middle of the top ten leads, not this device's real location.">
            <span aria-hidden className="size-2 rounded-full bg-ink" />
            <span>Demo location <span className="text-muted">· not your real one</span></span>
          </p>
          {liveCheck.error
            ? <p role="alert" className="mt-1 text-sm font-medium text-bad">Live Bilt check is failing</p>
            : liveCheck.checked < liveCheck.total && <p className="mt-1 text-sm text-muted">Checking Bilt live: {liveCheck.checked} of {liveCheck.total}</p>}
        </div>
        <div className="flex flex-col items-end gap-2">
          <Link href="/" className="panel-in pointer-events-auto rounded-full bg-surface px-4 py-2.5 text-sm border border-line shadow-[0_2px_16px_rgb(31_33_35_/_0.2)]">Field</Link>
          <Link href="/sources" className="panel-in pointer-events-auto rounded-full bg-surface px-4 py-2.5 text-sm border border-line shadow-[0_2px_16px_rgb(31_33_35_/_0.2)]">Sources</Link>
        </div>
      </div>

      <p data-hidden={open} className="legend pointer-events-none absolute inset-x-0 bottom-6 z-10 mx-auto flex w-fit items-center justify-center gap-4 rounded-full bg-surface px-4 py-2.5 text-xs text-muted border border-line shadow-[0_2px_16px_rgb(31_33_35_/_0.2)]">
        <span className="flex items-center gap-1.5"><span aria-hidden className="flex size-4 items-center justify-center rounded-full border-[1.5px] border-ink font-mono text-[8px] text-ink">1</span>Not on Bilt, by rank</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-2 rounded-full bg-bilt" />On Bilt</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-full bg-ink" />You</span>
      </p>

      <div data-open={open} inert={!open} className="sheet absolute inset-x-0 bottom-0 z-10 mx-auto max-w-md">
        {lead ? <Card key={lead.id} lead={lead} onClose={() => select(null)} /> : onBilt ? <BiltCard key={onBilt.name} venue={onBilt} onClose={() => select(null)} /> : null}
      </div>
    </main>
  );
}
