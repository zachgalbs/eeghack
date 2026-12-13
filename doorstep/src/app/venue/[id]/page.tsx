"use client";
// Prep: rep-only, skimmable. Two steps, as in the rep brief: public info about the venue, then the Bilt pitch.
import { motion } from "motion/react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMemo } from "react";
import { factsFor, leadValue, whiteSpace, windowLabel } from "@/components/rep/facts";
import { BILT_LABEL, Card, EASE_OUT, mapsLinks, PILL, price, type Source } from "@/components/rep/ui";
import { releaseVenue, useClaims, useHour, useKeepClaim, usePartners, useRep, type Loaded, type Partner } from "@/lib/rep";
import { LOW_LOCAL_MEMBERS, QUIET_BELOW } from "@/mock/config";
import { hourLabel, isOpen, isQuiet, nextQuietHour, venueById, type ProgramKind, type Venue } from "@/mock/data";

export default function Prep() {
  const v = venueById(useParams<{ id: string }>().id);
  const [rep] = useRep();
  const hour = useHour();
  if (!v) return <main className="rep min-h-svh p-6">No venue with that ID. <Link href="/" className="underline">Back to the map</Link></main>;
  if (hour === null) return <main className="rep min-h-svh" />;
  return <PrepBody v={v} hour={hour} repName={rep?.name ?? null} />;
}

function PrepBody({ v, hour, repName }: { v: Venue; hour: number; repName: string | null }) {
  const router = useRouter();
  const [rep] = useRep();
  const { claims } = useClaims();
  const claim = claims.get(v.id);
  const mine = Boolean(rep && claim?.rep.id === rep.id);
  useKeepClaim(v.id, mine ? rep : null);
  const f = useMemo(() => factsFor(v), [v]);
  const partners = usePartners(v, v.cuisine.replace(" & ", " and "), 0.6);
  const quietNow = isQuiet(v, hour);
  const next = quietNow ? null : nextQuietHour(v, hour);
  const links = mapsLinks(v);
  const leads = leadValue(v, f);
  const space = whiteSpace(v);
  const visits = v.visits.filter((x) => x.rep !== repName);
  const small = f.rings[10] < LOW_LOCAL_MEMBERS;
  let i = 0;

  async function release() {
    if (rep) await releaseVenue(v.id, rep, "released").catch(() => {});
    router.push("/");
  }

  return (
    <main className="rep min-h-svh pb-52">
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

        <Rise i={i++}>
          <Card source="mock">
            <p className="rep-kicker">{v.cuisine} · {price(v.price)} · {BILT_LABEL[v.bilt]}</p>
            <h1 className="mt-2 font-[family-name:var(--font-display)] text-4xl leading-[1.05]">{v.name}</h1>
            <p className="mt-1 text-[var(--muted-ink)]">{v.vibe}</p>
            <p className="mt-3 text-lg">{v.line}</p>
            <p className={`mt-4 inline-flex rounded-full px-3 py-1 text-sm font-medium ${quietNow ? "bg-[var(--teal)] text-white" : "bg-[var(--wash)]"}`}>
              {quietNow ? "Quiet now, go in" : !isOpen(v, hour) ? "Closed now" : next !== null ? `Busy until ${hourLabel(next)}` : "Busy until close"}
            </p>
            <p className="mt-2 text-sm text-[var(--muted-ink)]">Quiet hours: {f.quiet.length ? f.quiet.map(windowLabel).join(", ") : `never below ${QUIET_BELOW}% busy`}</p>
            <div className="mt-4 flex gap-2">
              <a href={links.google} target="_blank" rel="noreferrer" className="rounded-full bg-[var(--wash)] px-3.5 py-2 text-sm">Google Maps</a>
              <a href={links.apple} target="_blank" rel="noreferrer" className="rounded-full bg-[var(--wash)] px-3.5 py-2 text-sm">Apple Maps</a>
            </div>
          </Card>
        </Rise>

        <Rise i={i++}>
          <Card source="mock">
            <p className="rep-kicker">Lead value</p>
            {leads.length ? (
              <ul className="mt-3 space-y-3">
                {leads.map((l) => <li key={l.angle}><p className="text-lg font-medium">{l.angle}</p><p className="text-sm text-[var(--muted-ink)]">{l.why}</p></li>)}
              </ul>
            ) : <p className="mt-3 text-[var(--muted-ink)]">No strong angle from public info. Lead with nearby partners.</p>}
          </Card>
        </Rise>

        <Rise i={i++}>
          <Card source="mock">
            <p className="rep-kicker">Decision-maker</p>
            {v.manager ? (
              <>
                <p className="mt-3 text-lg font-medium">{v.manager.name}</p>
                <p className="text-sm text-[var(--muted-ink)]">{v.manager.role}. Ask for {v.manager.name.split(" ")[0]} by name.</p>
              </>
            ) : (
              <>
                <p className="mt-3 text-lg font-medium">Ask for the manager</p>
                <p className="text-sm text-[var(--muted-ink)]">String couldn&rsquo;t find a manager&rsquo;s name on their site or listings.</p>
              </>
            )}
          </Card>
        </Rise>

        <Rise i={i++}>
          <Card source="mock">
            <p className="rep-kicker">Competing programs</p>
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
            <p className="mt-3 text-sm text-[var(--muted-ink)]">Confirm at the door.</p>
          </Card>
        </Rise>

        <Step n={2} title="My Bilt pitch" note="Bilt around this venue" />

        <Rise i={i++}>
          <Card source={partnersSource(partners)}>
            <p className="rep-kicker">Nearby Bilt partners · {v.cuisine}</p>
            <PartnerList partners={partners} />
          </Card>
        </Rise>

        {space && (
          <Rise i={i++}>
            <Card source="mock">
              <p className="rep-kicker">White space</p>
              <p className="mt-3 text-xl font-medium text-[var(--headline)]">{space}</p>
            </Card>
          </Rise>
        )}

        <Rise i={i++}>
          <Card source="mock">
            <p className="rep-kicker">Nearby Bilt buildings</p>
            {f.buildings.length ? (
              <ul className="mt-3 divide-y divide-[var(--line)]">
                {f.buildings.map((b) => <li key={b.name} className="flex justify-between gap-3 py-2"><span>{b.name}</span><span className="text-sm text-[var(--muted-ink)]">{b.minutes} min walk</span></li>)}
              </ul>
            ) : <p className="mt-3 text-[var(--muted-ink)]">None within a 20-minute walk.</p>}
          </Card>
        </Rise>

        <Rise i={i++}>
          <Card source="mock">
            <p className="rep-kicker">Past visits</p>
            {visits.length ? (
              <ul className="mt-3 space-y-3">
                {visits.map((x) => (
                  <li key={x.date + x.rep}>
                    <p className="flex flex-wrap items-baseline justify-between gap-x-3"><span className="font-medium">{x.outcome}</span><span className="text-sm text-[var(--muted-ink)]">{x.rep} · {new Date(x.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span></p>
                    <p className="text-sm">{x.note}</p>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-3 text-[var(--muted-ink)]">No other rep has visited. You&rsquo;re first.</p>}
          </Card>
        </Rise>
      </div>

      <div className="column fixed inset-x-0 bottom-0 z-10 space-y-2 bg-gradient-to-t from-[var(--paper)] via-[var(--paper)] to-transparent px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-8">
        {small && (
          <p role="note" className="rounded-2xl bg-[var(--teal-light)] px-4 py-2.5 text-sm">
            Small local numbers. Preview before you arrive. Lead with nearby partners and white space.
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

function Rise({ i, children, className = "" }: { i: number; children: React.ReactNode; className?: string }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06, duration: 0.6, ease: EASE_OUT }}>
      {children}
    </motion.div>
  );
}

function PartnerList({ partners }: { partners: Loaded<Partner[]> }) {
  if (partners.state === "loading") return <p className="mt-3 text-[var(--muted-ink)]">Asking Bilt…</p>;
  if (partners.state === "failed") return <p role="alert" className="mt-3 text-[var(--miss)]">{partners.message}</p>;
  const list = partners.value.data.slice(0, 5);
  if (!list.length) return <p className="mt-3 text-[var(--muted-ink)]">No same-cuisine Bilt restaurants within 0.6 mi.</p>;
  return (
    <ul className="mt-3 divide-y divide-[var(--line)]">
      {list.map((p) => (
        <li key={p.catalogId} className="flex items-baseline justify-between gap-3 py-2.5">
          <span><span className="block">{p.name}</span><span className="block text-xs text-[var(--muted-ink)]">{[p.street, p.neighborhood].filter(Boolean).join(" · ")}{p.earnsPoints ? " · earns points" : ""}</span></span>
          <span className="shrink-0 font-[family-name:var(--font-mono-doorstep)] text-sm text-[var(--muted-ink)]">{p.distanceMiles} mi</span>
        </li>
      ))}
    </ul>
  );
}

const partnersSource = (p: Loaded<Partner[]>): Source => ({ live: p.state === "ok" ? p.value.tool : "omnisearch" });
