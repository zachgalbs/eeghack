"use client";
// Prep: rep-only, skimmable. The venue and why it is worth the visit first, then the Bilt numbers around it.
// The venue is a real lead; Zach's research (Google listing, reviews, menu, busy hours, Bilt lookup,
// summary) runs here on demand. Anything with no real source yet carries a MOCK mark.
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { OnRecord } from "@/components/facts";
import { ResearchTrace } from "@/components/research-trace";
import { factsFor, leadValue, whiteSpace, windowLabel } from "@/components/rep/facts";
import { BILT_LABEL, Card, mapsLinks, Mock, PILL, SourcesToggle } from "@/components/rep/ui";
import { host, resetPitch, startResearch, useLive, type LeadDetail } from "@/lib/backend";
import { releaseVenue, useClaims, useHour, useKeepClaim, useRep } from "@/lib/rep";
import { useVenue } from "@/lib/venues";
import { LOW_LOCAL_MEMBERS } from "@/mock/config";
import { hourLabel, type BiltSpot, type ProgramKind, type Venue } from "@/mock/data";

export default function Prep() {
  const found = useVenue(useParams<{ id: string }>().id);
  const [rep] = useRep();
  const hour = useHour();
  if (found.state === "loading" || hour === null) return <main className="rep min-h-svh p-6 text-[var(--muted-ink)]">Loading…</main>;
  if (found.state !== "ok") return <main className="rep min-h-svh p-6">{found.state === "failed" ? found.message : "This restaurant isn't a lead: it may be on Bilt already."} <Link href="/" className="underline">Back to the map</Link></main>;
  return <PrepBody v={found.venue} onBilt={found.onBilt} repName={rep?.name ?? null} />;
}

function PrepBody({ v, onBilt, repName }: { v: Venue; onBilt: BiltSpot[]; repName: string | null }) {
  const router = useRouter();
  const [rep] = useRep();
  const { claims } = useClaims();
  const claim = claims.get(v.id);
  const mine = Boolean(rep && claim?.rep.id === rep.id);
  useKeepClaim(v.id, mine ? rep : null);
  const f = useMemo(() => factsFor(v, onBilt), [v, onBilt]);
  const [polling, setPolling] = useState(false);
  const { data: lead, error: leadError, refresh } = useLive<LeadDetail>(`/leads/${v.id}`, polling ? 1000 : 8000);
  const researching = lead?.status === "researching";
  if (researching !== polling && lead) setPolling(researching);
  const [actionError, setActionError] = useState("");
  const run = (action: () => Promise<unknown>) => { setActionError(""); action().then(() => { setPolling(true); refresh(); }, (e: Error) => setActionError(e.message)); };
  const researched = Boolean(lead?.research.finishedAt) && lead?.status !== "failed" && lead?.status !== "researching";
  const systems = lead?.research.systems ?? [];
  const realQuiet = lead?.research.busyness?.quietWindows.map((w) => `${w.days.toLowerCase()}, ${hourLabel(w.startHour)}–${hourLabel(w.endHour)}`).join("; ");
  // Google's busy times once research has run; until then the venue's own quiet windows.
  const quietTimes = realQuiet || (f.quiet.length ? f.quiet.map(windowLabel).join(", ") : "Never quiet");
  const links = mapsLinks(v);
  const leads = leadValue(v, f, realQuiet || undefined);
  const space = whiteSpace(v, onBilt);
  const near10 = f.buildings.filter((b) => b.minutes <= 10).length;
  const small = f.rings[10] < LOW_LOCAL_MEMBERS;

  async function release() {
    if (rep) await releaseVenue(v.id, rep, "released").catch(() => {});
    router.push("/");
  }

  return (
    <main className="rep min-h-svh pb-48">
      <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-[var(--line)] bg-[color-mix(in_srgb,var(--paper)_85%,transparent)] px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-xl">
        <Link href="/" className="rounded-full bg-[var(--wash)] px-3.5 py-2 text-sm">← Map</Link>
        <span className="rep-kicker">Prep · rep only</span>
        {mine ? <button onClick={release} className="rounded-full px-3 py-2 text-sm text-[var(--muted-ink)]">Unclaim</button> : <span className="w-16" />}
      </header>

      <div className="mx-auto max-w-2xl space-y-3 px-4 pt-5">
        {!mine && (
          <p className="rounded-2xl border border-[var(--line)] px-4 py-3 text-sm text-[var(--muted-ink)]">
            {claim ? `${claim.rep.name} holds this visit.` : (repName ? `${repName} hasn't` : "You haven't") + " claimed this visit yet."} <Link href="/" className="text-[var(--teal)]">Back to the map</Link>
          </p>
        )}

        <Step n={1} title="General info" note="Public info about the venue" />
          <Card source={{ cited: "Google Maps via String" }}>
            <p className="rep-kicker">{v.category.replace(/ restaurant$/i, "")} · {BILT_LABEL[v.bilt]}</p>
            <h1 className="mt-2 font-[family-name:var(--font-display)] text-4xl leading-[1.05]">{v.name}</h1>
            <p className="mt-1 text-[var(--muted-ink)]">{v.address}</p>
            <p className="mt-3 text-lg">{v.line}</p>
            <p className="mt-4"><span className="text-sm text-[var(--muted-ink)]">Quiet times</span><span className="block text-lg">{quietTimes}</span></p>
            <div className="mt-4 flex gap-2">
              <a href={links.google} target="_blank" rel="noreferrer" className="rounded-full bg-[var(--wash)] px-3.5 py-2 text-sm">Google Maps</a>
              <a href={links.apple} target="_blank" rel="noreferrer" className="rounded-full bg-[var(--wash)] px-3.5 py-2 text-sm">Apple Maps</a>
            </div>
          </Card>
          <Card source={[]} variant="tint">
            <p className="rep-kicker">Lead value</p>
            {leads.length ? (
              <ul className="mt-3 space-y-3">
                {leads.map((l) => <li key={l.angle}><p className="text-lg font-medium">{l.angle}</p>{l.why.map((w) => <p key={w} className="text-sm text-[var(--muted-ink)]">{w}</p>)}</li>)}
              </ul>
            ) : <p className="mt-3 text-[var(--muted-ink)]">No strong angle from public info. Lead with nearby partners.</p>}
          </Card>
          {space && (
            <Card source={{ cited: "Bilt listings" }} variant="tint">
              <p className="rep-kicker">A gap on Bilt they&rsquo;d fill</p>
              <p className="mt-2 text-xl font-medium">{space}</p>
            </Card>
          )}
          {(v.city || v.phone || v.website) && (
            <Card source={{ cited: "NYC PLUTO, NYC health inspections, NY State Liquor Authority" }} variant="plain">
              <OnRecord lead={v} />
            </Card>
          )}
          <Card source={{ live: "String, Bilt Member MCP, Claude" }} variant="plain">
            <p className="rep-kicker">Research</p>
            {leadError && <p role="alert" className="mt-2 text-sm text-[var(--miss)]">{leadError}</p>}
            {lead && <Research lead={lead} onRun={(again) => run(() => startResearch(v.id, again))} onReset={() => run(() => resetPitch(v.id))} />}
            {actionError && <p role="alert" className="mt-3 text-sm text-[var(--miss)]">{actionError}</p>}
          </Card>
          {v.manager && (
          <Card source={[]} variant="plain">
            <p className="rep-kicker">Decision-maker <Mock /></p>
            <p className="mt-3 text-lg font-medium">{v.manager.name}</p>
            <p className="text-sm text-[var(--muted-ink)]">{v.manager.role}. Ask for {v.manager.name.split(" ")[0]} by name.</p>
          </Card>
          )}
          {researched ? (
          <Card source={{ live: "Their website, via String" }} variant="plain">
            <p className="rep-kicker">Ordering and booking they already use</p>
            {systems.length === 0 && <p className="mt-3">None found. Ask at the door.</p>}
            <ul className="mt-3 space-y-3 empty:hidden">
              {systems.map((s) => (
                <li key={s.url}>
                  <p><a href={s.url} target="_blank" rel="noreferrer" className="font-medium underline underline-offset-4">{s.provider}</a> <span className="text-sm text-[var(--muted-ink)]">· {s.kind === "order" ? "Ordering" : "Reservations"}{s.foundOn ? ` · found on ${s.foundOn}` : ""}{s.biltPartner ? " · a Bilt partner" : ""}</span></p>
                  <p className="text-sm">{s.biltPartner ? "Already works with Bilt: joining is a switch-on, not a new system." : POSITION[s.kind === "order" ? "loyalty" : "reservation"]}</p>
                </li>
              ))}
            </ul>
          </Card>
          ) : (
          <Card source={[]} variant="plain">
            <p className="rep-kicker">Competing programs <Mock /></p>
            {v.programs.length ? (
              <ul className="mt-3 space-y-3">
                {v.programs.map((p) => (
                  <li key={p.kind}>
                    <p><span className="font-medium">{p.name}</span> <span className="text-sm text-[var(--muted-ink)]">· {KIND[p.kind]} · found on {p.where}</span></p>
                    <p className="text-sm">{POSITION[p.kind]}</p>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-3">None found on their site or ordering links.</p>}
            <p className="mt-3 text-sm text-[var(--muted-ink)]">Made up until research runs. Confirm at the door.</p>
          </Card>
          )}

        <Step n={2} title="My Bilt pitch" note="Bilt around this venue" />
          <Card source={[]} variant="plain">
            <p className="text-xl font-medium">{near10} Bilt building{near10 === 1 ? "" : "s"} within a 10-min walk</p>
            <p className="mt-1 text-sm text-[var(--muted-ink)]">{f.rings[10].toLocaleString()} Bilt members in that radius <Mock /></p>
          </Card>
        <SourcesToggle className="px-1 pt-2" />
      </div>

      <div className="column fixed inset-x-0 bottom-0 z-10 space-y-2 border-t border-[var(--line)] bg-[var(--paper)] px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        {small && (
          <p role="note" className="rounded-2xl bg-[var(--teal-light)] px-4 py-2.5 text-sm">
            Small local numbers. Preview before you arrive. Lead with nearby partners and the gap they&rsquo;d fill.
          </p>
        )}
        <Link href={`/venue/${v.id}/preview`} className={`${PILL} flex h-12 w-full border border-[var(--line)] bg-white text-base`}>Preview venue view</Link>
        <button onClick={() => { document.documentElement.requestFullscreen?.().catch(() => {}); router.push(`/venue/${v.id}/pitch`); }} disabled={!mine}
          className={`${PILL} flex h-14 w-full bg-[var(--ink)] text-base text-white`}>
          Arrived: start the pitch
        </button>
      </div>
    </main>
  );
}

/** Zach's research flow, in the rep tool: start it, follow it, and once it's ready show the owner a QR code. */
function Research({ lead, onRun, onReset }: { lead: LeadDetail; onRun: (again: boolean) => void; onReset: () => void }) {
  const { status, research: r } = lead;
  const pitchable = status === "ready" || status === "shown" || status === "opened" || status === "interested";
  return (
    <div className="mt-3">
      {lead.contact && <p className="mb-4 rounded-2xl bg-[var(--teal-light)] px-4 py-3"><span className="block text-sm text-[var(--teal)]">Interested</span>{lead.contact.name} · <a className="underline underline-offset-4" href={`tel:${lead.contact.phone}`}>{lead.contact.phone}</a></p>}
      {status === "failed" && <p role="alert" className="mb-4 text-sm text-[var(--miss)]">Research failed. {r.error}</p>}
      {status === "thin" && <div role="alert" className="mb-4 text-sm text-[var(--miss)]"><p>Not enough to pitch from:</p><ul>{lead.missing.map((m) => <li key={m}>{m}</li>)}</ul></div>}
      {r.bilt?.found && <p role="alert" className="mb-4 text-sm text-[var(--miss)]">Bilt already lists {r.bilt.name ?? "this restaurant"}. It may be another branch: check before you pitch.</p>}
      {status === "new" ? (
        <>
          <p className="text-sm text-[var(--muted-ink)]">Looks up their reviews, menu and busy hours through String, checks Bilt live, and has Claude write talking points. About a minute.</p>
          <button type="button" onClick={() => onRun(false)} className={`${PILL} mt-3 w-full bg-[var(--ink)] text-white`}>Research {lead.name}</button>
        </>
      ) : (
        <ResearchTrace research={r} neighbors={lead.neighbors} hide={["listing"]} />
      )}
      <p className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
        {(status === "failed" || status === "thin") && <button type="button" onClick={() => onRun(true)} className="underline underline-offset-4">Try again</button>}
        {pitchable && <Link href={`/lead/${lead.id}/qr`} className="font-medium text-[var(--teal)] underline underline-offset-4">Show the owner a QR code</Link>}
        {pitchable && <button type="button" onClick={() => onRun(true)} className="text-[var(--muted-ink)] underline underline-offset-4">Research again</button>}
        {pitchable && status !== "ready" && <button type="button" onClick={onReset} className="text-[var(--muted-ink)] underline underline-offset-4">Reset pitch</button>}
        {lead.website && <a href={lead.website} target="_blank" rel="noreferrer" className="text-[var(--muted-ink)] underline underline-offset-4">{host(lead.website)}</a>}
      </p>
    </div>
  );
}

const KIND: Record<ProgramKind, string> = { loyalty: "Loyalty", reservation: "Reservations", "card-offer": "Card offer" };
const POSITION: Record<ProgramKind, string> = {
  loyalty: "Bilt adds new members; their program keeps the regulars they already have.",
  reservation: "Bilt sits alongside it: Bilt says it works with current reservation systems.",
  "card-offer": "A card offer is a one-off discount; Bilt members earn points every visit, so they come back.",
};

function Step({ n, title, note }: { n: number; title: string; note: string }) {
  return (
    <div className="flex items-baseline gap-3 px-1 pt-4">
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[var(--teal)] text-sm text-white">{n}</span>
      <h2 className="font-[family-name:var(--font-display)] text-2xl">{title}</h2>
      <span className="text-sm text-[var(--muted-ink)]">{note}</span>
    </div>
  );
}
