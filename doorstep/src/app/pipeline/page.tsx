"use client";
import { motion } from "motion/react";
import Link from "next/link";
import { Reveal, Roll, SPRING, TopBar } from "@/components/app/shared";
import { ago, useOverview, type Health, type VenueOverview } from "@/lib/backend";
import { RANKED, STATUS } from "@/lib/data";
import { nextStep, OBJECTIONS, OUTCOME_LABEL, OUTCOMES, STAGE_LABEL } from "@/lib/field";

const CARD = "rounded-[2.25rem] bg-[var(--surface)] p-6 sm:p-8";
const PROSPECTS = RANKED.filter((s) => s.status === "missing");

const HEALTH: Record<Health["state"], { label: (d?: number) => string; color: string }> = {
  no_orders: { label: (d) => `No member orders yet${d != null ? `, ${d} d since accepted` : ""}`, color: "var(--miss)" },
  quiet: { label: (d) => `Quiet: last order ${d} d ago`, color: "var(--book)" },
  active: { label: (d) => `Active: last order ${d === 0 ? "today" : `${d} d ago`}`, color: "var(--earns)" },
};

/** A labelled bar, as long as its share of `of`. */
function Bar({ label, value, of, color = "var(--teal)", delay = 0 }: { label: string; value: number; of: number; color?: string; delay?: number }) {
  return (
    <li>
      <p className="flex justify-between gap-3 text-sm"><span>{label}</span><span className="tabular-nums text-[var(--muted-ink)]">{value}{of ? ` of ${of}` : ""}</span></p>
      <span aria-hidden className="mt-1.5 block h-2.5 overflow-hidden rounded-full bg-[var(--wash)]">
        <motion.span className="block h-full origin-left rounded-full" style={{ background: color }} initial={{ scaleX: 0 }} animate={{ scaleX: of ? value / of : 0 }} transition={{ ...SPRING, delay }} />
      </span>
    </li>
  );
}

export default function Pipeline() {
  const { data, error } = useOverview();
  const v = (id: string): VenueOverview | undefined => data?.venues[id];
  const rows = RANKED.filter((s) => s.status === "missing" || v(s.id)?.started)
    .map((s, i) => ({ spot: s, o: v(s.id), next: nextStep(v(s.id)), order: i }))
    .sort((a, b) => a.next.rank - b.next.rank || a.order - b.order);
  const t = data?.totals;
  const maxObjection = t ? Math.max(1, ...Object.values(t.objections)) : 1;
  const maxOutcome = t ? Math.max(1, ...Object.values(t.outcomes)) : 1;
  const urgent = rows.filter((r) => r.next.urgent).length;

  return (
    <>
      <TopBar links={[{ href: "/classic", label: "Map" }]} />
      <main className="mx-auto grid w-full max-w-6xl gap-4 px-4 pt-8 pb-12">
        <header className="px-2 text-center">
          <h1 className="text-4xl sm:text-5xl">Pipeline</h1>
          <p className="mt-2 text-[var(--muted-ink)]">
            {t ? <><Roll value={t.venuesVisited} /> of {PROSPECTS.length} restaurants not on Bilt visited, <Roll value={t.visits} /> {t.visits === 1 ? "visit" : "visits"} logged{urgent ? <>, <span className="font-medium text-[var(--miss)]">{urgent} need you now</span></> : ""}.</> : "Loading…"}
          </p>
          {error && <p role="alert" className="mx-auto mt-3 max-w-xl rounded-2xl border border-[var(--miss)] p-3 text-sm font-medium text-[var(--miss)]">PIPELINE NOT LOADING. {error}</p>}
        </header>

        <div className="grid gap-4 lg:grid-cols-3">
          <Reveal className={CARD}>
            <h2 className="text-2xl">Funnel</h2>
            <p className="mt-1 text-sm text-[var(--muted-ink)]">Restaurants that reached each step, out of the {PROSPECTS.length} not on Bilt.</p>
            {t && (
              <ul className="mt-5 space-y-4">
                <Bar label="Visited" value={t.venuesVisited} of={PROSPECTS.length} />
                {(["opened", "accepted", "ordered", "graduated"] as const).map((st, i) => <Bar key={st} label={STAGE_LABEL[st]} value={t.funnel[st]} of={PROSPECTS.length} delay={0.08 * (i + 1)} />)}
              </ul>
            )}
          </Reveal>
          <Reveal delay={0.1} className={CARD}>
            <h2 className="text-2xl">Objections heard</h2>
            <p className="mt-1 text-sm text-[var(--muted-ink)]">Across all logged visits. Use them to sharpen the briefs.</p>
            {t && (t.visits ? (
              <ul className="mt-5 space-y-4">
                {[...OBJECTIONS].sort((a, b) => t.objections[b.id] - t.objections[a.id]).map((o, i) => <Bar key={o.id} label={o.label} value={t.objections[o.id]} of={maxObjection} color="var(--book)" delay={0.05 * i} />)}
              </ul>
            ) : <p className="mt-5 text-sm text-[var(--muted-ink)]">No visits logged yet. Log one from a restaurant’s pitch page.</p>)}
          </Reveal>
          <Reveal delay={0.2} className={CARD}>
            <h2 className="text-2xl">Visit outcomes</h2>
            {t && (t.visits ? (
              <ul className="mt-5 space-y-4">
                {OUTCOMES.map((o, i) => <Bar key={o.id} label={o.label} value={t.outcomes[o.id]} of={maxOutcome} color="var(--ink)" delay={0.05 * i} />)}
              </ul>
            ) : <p className="mt-5 text-sm text-[var(--muted-ink)]">None yet.</p>)}
            <div className="mt-6 rounded-2xl border border-[var(--miss)] p-4 text-sm">
              <p className="font-medium text-[var(--miss)]">MEMBER DEMAND: NOT CONNECTED</p>
              <p className="mt-1 text-[var(--muted-ink)]">Members living nearby and their spend at each restaurant need aggregated data from Bilt. The Bilt Member MCP only shows one member’s own account, so no figure is shown here.</p>
            </div>
          </Reveal>
        </div>

        <Reveal className={`${CARD} overflow-x-auto !p-2 sm:!p-4`}>
          <h2 className="px-4 pt-3 text-2xl">Accounts</h2>
          <p className="px-4 text-sm text-[var(--muted-ink)]">Sorted by what needs you first, then by visit order.</p>
          <table className="mt-4 w-full min-w-[760px] text-left text-sm">
            <thead className="text-xs text-[var(--muted-ink)]">
              <tr className="border-b border-[var(--line)]">
                <th className="px-4 py-2 font-normal">Restaurant</th>
                <th className="px-4 py-2 font-normal">Stage</th>
                <th className="px-4 py-2 font-normal">Last visit</th>
                <th className="px-4 py-2 text-right font-normal">Member orders</th>
                <th className="px-4 py-2 font-normal">Account health</th>
                <th className="px-4 py-2 font-normal">Next step</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ spot, o, next }) => (
                <tr key={spot.id} className="border-b border-[var(--line)] last:border-0">
                  <td className="px-4 py-3">
                    <Link href={`/brief/${spot.id}`} className="font-medium hover:underline">{spot.name}</Link>
                    <span className="flex items-center gap-1.5 text-xs text-[var(--muted-ink)]"><span aria-hidden className="size-2 rounded-full" style={{ background: STATUS[spot.status].color }} />{STATUS[spot.status].short} · {spot.cuisine}</span>
                  </td>
                  <td className="px-4 py-3">{o?.started ? STAGE_LABEL[o.stage] : o?.visits ? "Visited" : <span className="text-[var(--muted-ink)]">Not visited</span>}</td>
                  <td className="px-4 py-3">{o?.lastVisit ? <>{OUTCOME_LABEL[o.lastVisit.outcome]} <span className="text-xs text-[var(--muted-ink)]">· {ago(o.lastVisit.at)}{o.visits > 1 ? ` · ${o.visits} visits` : ""}</span></> : <span className="text-[var(--muted-ink)]">None</span>}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{o?.orders.count ? <>{o.orders.count} · ${o.orders.total.toFixed(2)}</> : <span className="text-[var(--muted-ink)]">0</span>}</td>
                  <td className="px-4 py-3">{o?.health ? <span className="flex items-center gap-1.5"><span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: HEALTH[o.health.state].color }} />{HEALTH[o.health.state].label(o.health.days)}</span> : <span className="text-[var(--muted-ink)]">No pilot</span>}</td>
                  <td className="px-4 py-3"><Link href={next.href(spot.id)} className={`rounded-full px-3 py-1.5 whitespace-nowrap ${next.urgent ? "bg-[var(--ink)] text-[var(--paper)]" : "bg-[var(--wash)]"}`}>{next.label}</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Reveal>
        <p className="px-2 text-xs text-[var(--muted-ink)]">Visits are what reps logged. Stages come from the owner’s report and pilot. Orders count only payments Bilt Checkout confirmed. {data && <>Updated {ago(data.generatedAt)}.</>}</p>
      </main>
    </>
  );
}
