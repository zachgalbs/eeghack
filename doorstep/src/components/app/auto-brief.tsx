"use client";
import { motion } from "motion/react";
import Link from "next/link";
import { ResearchChecks } from "./data-sources";
import { Directions } from "./directions";
import { PILL, Reveal, StatusChip, TopBar } from "./shared";
import { hourLabel, useResearch } from "@/lib/backend";
import { OBJECTION_SOURCES, OBJECTIONS } from "@/lib/briefs";
import { walkMinutes, type Spot } from "@/lib/data";

const CARD = "rounded-[2rem] bg-[var(--surface)] p-6 sm:p-8";
const LINK = "underline underline-offset-2 hover:text-[var(--teal)]";
const ALERT = "rounded-2xl border border-[var(--miss)] p-4 font-medium text-[var(--miss)]";

/** A brief for a restaurant nobody has written one for, built from live research (Google listing, reviews,
 *  busy hours and menu via String, summary by Claude). Every part says where it came from, or why it is missing. */
export function AutoBrief({ spot }: { spot: Spot }) {
  const { research: r, error } = useResearch(spot.id, true);
  const ready = r?.status === "ready";
  const done = ready || r?.status === "failed";
  const quiet = r?.busyness?.quietWindows[0];
  const rating = r?.profile?.rating ?? spot.rating;
  const reviews = r?.profile?.reviewCount ?? spot.reviews ?? 0;
  const glance: [string, string][] = [
    ["Walk from you", `${walkMinutes(spot)} min`],
    ["Google rating", rating != null ? `${rating} ★ (${reviews.toLocaleString()})` : "Not listed"],
    ["Best time to walk in", quiet ? `${quiet.days}, ${hourLabel(quiet.startHour)} to ${hourLabel(quiet.endHour)} (quietest)` : done ? "No busy-hours data" : "…"],
    ["Typical menu price", r?.menu ? `$${(r.menu.medianPriceCents / 100).toFixed(2)}, median of ${r.menu.itemCount} items` : done ? "No menu found" : "…"],
  ];
  const phone = r?.profile?.phone;
  const site = r?.profile?.website;

  return (
    <>
      <TopBar links={[{ href: "/classic", label: "Map" }, { href: `/pitch/${spot.id}`, label: "Pitch" }, { href: "/pipeline", label: "Pipeline" }]} />
      <main className="mx-auto grid w-full max-w-4xl grid-cols-1 gap-4 px-4 pt-8 pb-12">
        <header className="text-center">
          <p className="mono text-xs text-[var(--teal)]">REP BRIEF · {spot.cuisine} · {spot.address}</p>
          <h1 className="mt-2 text-3xl leading-tight sm:text-6xl">{spot.name}</h1>
          <p className="mx-auto mt-3 max-w-xl text-[var(--muted-ink)]">
            {ready ? `Written from live research${r.finishedAt ? `, ${new Date(r.finishedAt).toLocaleDateString("en-US", { month: "long", day: "numeric" })}` : ""}.` : "Built from live research."} No rep has written a brief for this restaurant yet.
          </p>
          <div className="mt-3 flex justify-center"><StatusChip status={spot.status} /></div>
        </header>

        {error && !r && <p role="alert" className={ALERT}>RESEARCH NOT LOADING. {error}</p>}
        {r?.status === "failed" && <p role="alert" className={ALERT}>RESEARCH FAILED. {r.error} This brief has only the saved listing.</p>}
        {!error && (!r || r.status === "pending" || r.status === "not_started") && (
          <p className="rounded-2xl bg-[var(--wash)] p-4 text-center text-[var(--muted-ink)]">Researching {spot.name}: reviews, busy hours and menu. Ready in about half a minute.</p>
        )}

        {ready && (
          <Reveal className="rounded-[2rem] bg-[var(--teal-light)] p-6 sm:p-10">
            <h2 className="mono text-xs text-[var(--teal)]">SAY THIS FIRST</h2>
            {r.summary
              ? <p className="mt-3 text-2xl leading-snug sm:text-4xl">{r.summary.headline}</p>
              : <p role="alert" className="mt-3 font-medium text-[var(--miss)]">No AI summary was written. The research parts below say why.</p>}
          </Reveal>
        )}

        <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {glance.map(([term, value]) => (
            <div key={term} className="rounded-3xl bg-[var(--surface)] p-4">
              <dt className="text-xs text-[var(--muted-ink)]">{term}</dt>
              <dd className="mt-1 text-lg leading-snug">{value}</dd>
            </div>
          ))}
        </dl>
        <Directions spot={spot} />

        {r?.summary?.points.length ? (
          <Reveal className={CARD}>
            <h2 className="text-2xl">Your angle</h2>
            <ul className="mt-4 space-y-3">
              {r.summary.points.map((p, i) => (
                <motion.li key={p} className="flex gap-3" initial={{ opacity: 0, x: -14 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: 0.15 + i * 0.12 }}>
                  <span aria-hidden className="mt-2 size-2 shrink-0 rounded-full bg-[var(--book)]" />{p}
                </motion.li>
              ))}
            </ul>
          </Reveal>
        ) : null}

        {r?.reviews?.highlights.length ? (
          <Reveal className={CARD}>
            <h2 className="text-2xl">What diners say</h2>
            <p className="mt-1 text-sm text-[var(--muted-ink)]">{Math.round(r.reviews.positiveShare * 100)}% of {r.reviews.sampled} recent Google reviews gave 4 or 5 stars.</p>
            <ul className="mt-4 space-y-3">
              {r.reviews.highlights.slice(0, 3).map((h) => (
                <li key={h.text} className="rounded-2xl bg-[var(--wash)] p-4 text-sm">
                  <span className="text-[var(--teal)]">{"★".repeat(h.rating)}</span> {h.text.length > 240 ? `${h.text.slice(0, 240)}…` : h.text}
                </li>
              ))}
            </ul>
          </Reveal>
        ) : null}

        <Reveal className={CARD}>
          <h2 className="text-2xl">If they ask</h2>
          <div className="mt-3 divide-y divide-[var(--line)]">
            {OBJECTIONS.map(([question, answer]) => (
              <details key={question} className="group py-3">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-medium">{question}<span aria-hidden className="text-xl transition-transform group-open:rotate-45">+</span></summary>
                <p className="mt-2 text-[var(--muted-ink)]">{answer}</p>
              </details>
            ))}
          </div>
          <p className="mt-3 text-xs text-[var(--muted-ink)]">Sources: {OBJECTION_SOURCES.map(([label, url], i) => <span key={url}>{i > 0 && ", "}<a href={url} target="_blank" rel="noreferrer" className={LINK}>{label}</a></span>)}</p>
        </Reveal>

        {(phone || site || r?.checks) && (
          <Reveal className={CARD}>
            <h2 className="text-2xl">Before you go</h2>
            {(phone || site) && (
              <p className="mt-3">
                {phone && <a href={`tel:${phone.replace(/[^+\d]/g, "")}`} className={LINK}>{phone}</a>}
                {phone && site && " · "}
                {site && <a href={site} target="_blank" rel="noreferrer" className={LINK}>Website</a>}
              </p>
            )}
            {r?.checks && <ResearchChecks checks={r.checks} className="mt-4 border-t border-[var(--line)] pt-4" />}
          </Reveal>
        )}

        <Link href={`/pitch/${spot.id}`} className={`${PILL} justify-self-center bg-[var(--ink)] text-[var(--paper)]`}>I’m ready: show the pitch</Link>
      </main>
    </>
  );
}
