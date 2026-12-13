"use client";
// Prep: rep-only, skimmable. What to know before walking in.
import { motion } from "motion/react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMemo } from "react";
import { factsFor, openHours, pct, windowLabel } from "@/components/rep/facts";
import { BILT_LABEL, Card, cuisineWord, EASE_OUT, mapsLinks, PILL, price, Tag, type Source } from "@/components/rep/ui";
import { releaseVenue, useAvailability, useClaims, useHour, useKeepClaim, usePartners, useRep, type Live, type Loaded, type Partner } from "@/lib/rep";
import { QUIET_BELOW } from "@/mock/config";
import { hourLabel, isQuiet, nextQuietHour, venueById, type Venue } from "@/mock/data";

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
  const top = partners.state === "ok" ? partners.value.data[0] ?? null : null;
  const tables = useAvailability(top?.catalogId ?? null);
  const quietNow = isQuiet(v, hour);
  const next = quietNow ? null : nextQuietHour(v, hour);
  const links = mapsLinks(v);

  const points = talkingPoints(v, f, partners);

  async function release() {
    if (rep) await releaseVenue(v.id, rep, "released").catch(() => {});
    router.push("/");
  }

  return (
    <main className="rep min-h-svh pb-36">
      <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-[var(--line)] bg-[color-mix(in_srgb,var(--paper)_85%,transparent)] px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-xl">
        <Link href="/" className="rounded-full bg-[var(--wash-2)] px-3.5 py-2 text-sm">← Map</Link>
        <span className="rep-kicker">Prep · rep only</span>
        {mine ? <button onClick={release} className="rounded-full px-3 py-2 text-sm text-[var(--muted-ink)]">Release</button> : <span className="w-16" />}
      </header>

      <div className="mx-auto max-w-2xl space-y-3 px-4 pt-5 md:grid md:grid-cols-2 md:gap-3 md:space-y-0">
        {!mine && (
          <p className="rounded-2xl border border-[var(--line)] px-4 py-3 text-sm text-[var(--muted-ink)] md:col-span-2">
            {claim ? `${claim.rep.name} holds this visit.` : `${repName ?? "You"} haven't claimed this visit yet.`} <Link href="/" className="text-[var(--gold)]">Back to the map</Link>
          </p>
        )}

        <Rise i={0} className="md:col-span-2">
          <Card source="mock">
            <p className="rep-kicker">{v.cuisine} · {price(v.price)} · {BILT_LABEL[v.bilt]}</p>
            <h1 className="mt-2 font-[family-name:var(--font-display)] text-4xl leading-[1.05]">{v.name}</h1>
            <p className="mt-1 text-[var(--muted-ink)]">{v.vibe}</p>
            <p className="mt-3 text-lg">{v.line}</p>
            <div className="mt-4 flex gap-2">
              <a href={links.google} target="_blank" rel="noreferrer" className="rounded-full bg-[var(--wash-2)] px-3.5 py-2 text-sm">Google Maps</a>
              <a href={links.apple} target="_blank" rel="noreferrer" className="rounded-full bg-[var(--wash-2)] px-3.5 py-2 text-sm">Apple Maps</a>
            </div>
          </Card>
        </Rise>

        <Rise i={1}>
          <Card source="mock" className="h-full">
            <p className="rep-kicker">Timing</p>
            <p className={`mt-3 inline-flex rounded-full px-3 py-1 text-sm font-medium ${quietNow ? "bg-[var(--gold)] text-black" : "bg-[var(--wash-2)]"}`}>
              {quietNow ? "Quiet now, go in" : next !== null ? `Busy, wait until ${hourLabel(next)}` : "Busy until close"}
            </p>
            <BusyBars v={v} hour={hour} />
            <p className="mt-2 text-sm text-[var(--muted-ink)]">Quiet: {f.quiet.length ? f.quiet.map(windowLabel).join(", ") : "never below " + QUIET_BELOW + "% busy"}</p>
          </Card>
        </Rise>

        <Rise i={2}>
          <Card source="mock" className="h-full">
            <p className="rep-kicker">Opened</p>
            <p className="mt-3 text-2xl">{new Date(v.openedOn).toLocaleDateString("en-US", { month: "long", year: "numeric" })}</p>
            <p className="text-sm text-[var(--muted-ink)]">{f.months < 12 ? `${Math.max(1, Math.round(f.months))} months ago` : `${(f.months / 12).toFixed(1)} years ago`}</p>
            <p className="mt-3 rounded-xl bg-[var(--wash-2)] px-3 py-2 text-[15px]">
              Pitch: <b>{f.recent ? "new-opening discovery" : "fill quiet hours with Bilt members"}</b>
            </p>
          </Card>
        </Rise>

        <Rise i={3} className="md:col-span-2">
          <Card source={partnersSource(partners)}>
            <p className="rep-kicker">My Bilt pitch · {v.cuisine} on Bilt nearby</p>
            <PartnerList partners={partners} />
            {top && (
              <div className="mt-3 rounded-xl bg-[var(--wash-2)] px-3 py-2.5 text-sm">
                <span className="text-[var(--muted-ink)]">Tables tonight at {top.name}: </span>
                {tables.state === "loading" ? "checking…" : tables.state === "failed" ? <span className="text-[var(--miss)]">{tables.message}</span>
                  : tables.value.data.length ? tables.value.data.slice(0, 6).map((s) => s.time).join(", ") : "none left"}
                <span className="mt-1 block"><Tag source={tables.state === "ok" ? { live: tables.value.tool } : { live: "get_reservation_availability" }} /></span>
              </div>
            )}
          </Card>
        </Rise>

        <Rise i={4} className="md:col-span-2">
          <Card source="mock">
            <p className="rep-kicker">Members nearby who love {cuisineWord(v.cuisine)}</p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {[5, 10, 20].map((m) => (
                <div key={m} className="rounded-2xl bg-[var(--wash-2)] px-3 py-3">
                  <p className="font-[family-name:var(--font-mono-doorstep)] text-2xl">{f.lovers[m].toLocaleString()}</p>
                  <p className="text-xs text-[var(--muted-ink)]">within {m} min</p>
                </div>
              ))}
            </div>
            <dl className="mt-4 space-y-2 text-[15px]">
              <Row k="Price range">{pct(f.atOrAbovePrice)} are comfortable at {price(v.price)} or more · most at {price(f.priceShare.indexOf(Math.max(...f.priceShare)) + 1)}</Row>
              <Row k="Dining times">Peaks at {topHours(f.hourShare).map(hourLabel).join(", ")} · {pct(f.diningInQuiet)} in your quiet hours</Row>
              <Row k="Bilt buildings">{f.buildings.length ? f.buildings.map((b) => `${b.name} (${b.minutes} min)`).join(", ") : "None within 20 min"}</Row>
            </dl>
          </Card>
        </Rise>

        <Rise i={5} className="md:col-span-2">
          <section className="rep-card !pb-4">
            <p className="rep-kicker">Say these three things</p>
            <ol className="mt-3 space-y-3">
              {points.map((p, i) => (
                <li key={i} className="flex gap-3">
                  <span className="font-[family-name:var(--font-mono-doorstep)] text-[var(--gold)]">{i + 1}</span>
                  <span><span className="block text-[16px] leading-snug">{p.text}</span><span className="mt-1 block"><Tag source={p.source} /></span></span>
                </li>
              ))}
            </ol>
          </section>
        </Rise>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-10 bg-gradient-to-t from-[var(--paper)] via-[var(--paper)] to-transparent px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-8">
        <button onClick={() => { document.documentElement.requestFullscreen?.().catch(() => {}); router.push(`/venue/${v.id}/pitch`); }} disabled={!mine}
          className={`${PILL} mx-auto flex h-14 w-full max-w-2xl bg-[var(--gold)] text-[17px] text-black`}>
          Arrived: start the pitch
        </button>
      </div>
    </main>
  );
}

function Rise({ i, children, className = "" }: { i: number; children: React.ReactNode; className?: string }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06, duration: 0.6, ease: EASE_OUT }}>
      {children}
    </motion.div>
  );
}

const Row = ({ k, children }: { k: string; children: React.ReactNode }) => (
  <div className="grid grid-cols-[7.5rem_1fr] gap-2"><dt className="text-[var(--muted-ink)]">{k}</dt><dd>{children}</dd></div>
);

function BusyBars({ v, hour }: { v: Venue; hour: number }) {
  const hours = openHours(v);
  return (
    <div className="mt-4" aria-label="How busy by hour">
      <div className="flex h-16 items-end gap-[3px]">
        {hours.map((h) => (
          <div key={h} className="flex-1 rounded-t-[3px]" title={`${hourLabel(h)}: ${v.busy[h]}% busy`}
            style={{ height: `${Math.max(6, v.busy[h])}%`, background: h === hour ? "var(--gold)" : v.busy[h] <= QUIET_BELOW ? "var(--wash-2)" : "#3a3a3f", outline: v.busy[h] <= QUIET_BELOW ? "1px dashed #5a5a60" : undefined }} />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-[var(--muted-ink)]"><span>{hourLabel(hours[0])}</span><span>{hourLabel(hours[hours.length - 1])}</span></div>
    </div>
  );
}

function PartnerList({ partners }: { partners: Loaded<Partner[]> }) {
  if (partners.state === "loading") return <p className="mt-3 text-[var(--muted-ink)]">Asking Bilt…</p>;
  if (partners.state === "failed") return <p role="alert" className="mt-3 text-[var(--miss)]">{partners.message}</p>;
  const list = partners.value.data.slice(0, 4);
  if (!list.length) return <p className="mt-3 text-[var(--muted-ink)]">No same-cuisine Bilt restaurants within 0.6 mi. Lead with the member numbers instead.</p>;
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
const topHours = (share: number[]) => share.map((s, h) => [s, h] as const).sort((a, b) => b[0] - a[0]).slice(0, 2).map(([, h]) => h).sort((a, b) => a - b);

function talkingPoints(v: Venue, f: ReturnType<typeof factsFor>, partners: Loaded<Partner[]>): Array<{ text: string; source: Source }> {
  const list = partners.state === "ok" ? (partners.value as Live<Partner[]>).data : [];
  const first = list[0];
  const one = first
    ? { text: `${list.length} ${cuisineWord(v.cuisine)} spot${list.length === 1 ? "" : "s"} within 0.6 mi already take${list.length === 1 ? "s" : ""} Bilt, including ${first.name}, ${first.distanceMiles} mi away.`, source: { live: (partners as { value: Live<Partner[]> }).value.tool } as Source }
    : { text: `${f.neighbours.length} restaurants within a 10-minute walk are already on Bilt.`, source: "mock" as Source };
  const two = { text: `${f.lovers[10].toLocaleString()} Bilt members within a 10-minute walk love ${cuisineWord(v.cuisine)}, and ${pct(f.atOrAbovePrice)} are comfortable at ${price(v.price)}.`, source: "mock" as Source };
  const three = f.recent
    ? { text: `You opened ${Math.max(1, Math.round(f.months))} months ago: Bilt puts new places in front of ${f.rings[10].toLocaleString()} members on this block.`, source: "mock" as Source }
    : { text: `${pct(f.diningInQuiet)} of nearby members' meals out fall in your quiet hours${f.quiet[0] ? `, like ${windowLabel(f.quiet[0])}` : ""}.`, source: "mock" as Source };
  return [one, two, three];
}
