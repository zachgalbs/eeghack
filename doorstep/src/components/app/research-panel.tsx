"use client";
import { motion } from "motion/react";
import { hourLabel, type Research } from "@/lib/backend";
import type { Spot } from "@/lib/data";
import { ResearchChecks } from "./data-sources";
import { EASE } from "./shared";

/** What we found about this restaurant: its own reviews, busy hours and menu, with an AI-written summary. */
export function ResearchPanel({ spot, research, error }: { spot: Spot; research: Research | null; error: string }) {
  if (error && (!research || research.status !== "ready")) {
    return (
      <section className="mx-auto w-full max-w-xl px-5 text-center" role="alert">
        <h2 className="text-3xl text-[var(--miss)] sm:text-5xl">Research isn’t loading.</h2>
        <p className="mt-3">{error}</p>
      </section>
    );
  }
  if (!research || research.status === "pending" || research.status === "not_started") {
    return (
      <section className="mx-auto w-full max-w-xl px-5 text-center" role="status">
        <h2 className="text-3xl sm:text-5xl">Looking up {spot.name}.</h2>
        <p className="mt-3 text-[var(--muted-ink)]">Reading your reviews, busy hours and menu. This takes about half a minute; tap on and come back.</p>
        <div className="relative mx-auto mt-6 h-2 max-w-xs overflow-hidden rounded-full bg-[var(--teal-light)]"><span className="loading-fill absolute inset-0 origin-left bg-[var(--teal)]" /></div>
      </section>
    );
  }
  if (research.status === "failed") {
    return (
      <section className="mx-auto w-full max-w-xl px-5 text-center" role="alert">
        <h2 className="text-3xl text-[var(--miss)] sm:text-5xl">Research on {spot.name} failed.</h2>
        <p className="mt-3">{research.error}</p>
        <p className="mt-2 text-[var(--muted-ink)]">Nothing is shown here in its place.</p>
      </section>
    );
  }

  const { profile, reviews, menu, busyness, summary } = research;
  const stats = [
    profile?.rating != null && [`${profile.rating} ★`, `${(profile.reviewCount ?? 0).toLocaleString()} Google reviews`],
    reviews && [`${Math.round(reviews.positiveShare * 100)}%`, `of ${reviews.sampled} recent reviews give 4 or 5 stars`],
    menu && [`$${(menu.medianPriceCents / 100).toFixed(2)}`, `median price on your menu (${menu.itemCount} items)`],
    busyness && [`${busyness.peak.day.slice(0, 3)} ${hourLabel(busyness.peak.hour)}`, "your busiest hour of the week"],
  ].filter(Boolean) as [string, string][];

  // Typical weekday, hour by hour, with the slowest stretch picked out.
  const weekdays = busyness?.byDay.filter((d) => d.day !== "Saturday" && d.day !== "Sunday") ?? [];
  const byHour = Array.from({ length: 24 }, (_, hour) => weekdays.reduce((n, d) => n + (d.hours.find((h) => h.hour === hour)?.pct ?? 0), 0) / Math.max(weekdays.length, 1));
  const open = byHour.flatMap((pct, hour) => (pct > 0 ? [hour] : []));
  const quiet = busyness?.quietWindows.find((w) => w.days === "Weekdays");
  const quote = reviews?.highlights[0];

  return (
    <section className="mx-auto grid w-full max-w-5xl gap-4 px-5 lg:grid-cols-[1.25fr_1fr] lg:gap-6">
      <div className="rounded-[2.5rem] bg-[var(--surface)] p-6 sm:p-8">
        <p className="mono text-xs text-[var(--teal)]">WHAT WE FOUND ABOUT YOU</p>
        <h2 className="mt-2 text-2xl leading-[1.1] sm:text-3xl">{summary?.headline ?? `${spot.name}, by the numbers.`}</h2>
        {summary && (
          <ul className="mt-4 space-y-2 text-sm sm:text-base">
            {summary.points.map((p, i) => (
              <motion.li key={p} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + i * 0.12, duration: 0.9, ease: EASE }} className="border-t border-[var(--line)] pt-2">{p}</motion.li>
            ))}
          </ul>
        )}
        {quote && (
          <blockquote className="mt-4 rounded-2xl bg-[var(--wash)] p-4 text-sm">
            “{quote.text.length > 180 ? `${quote.text.slice(0, 180)}…` : quote.text}” <span className="text-[var(--muted-ink)]">{"★".repeat(quote.rating)}, Google review</span>
          </blockquote>
        )}
        <ResearchChecks checks={research.checks} className="mt-4 border-t border-[var(--line)] pt-3" />
        {research.finishedAt && <p className="mt-2 text-xs text-[var(--muted-ink)]">Gathered {new Date(research.finishedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}.</p>}
      </div>

      <div className="flex flex-col gap-4">
        <dl className="grid grid-cols-2 gap-3">
          {stats.map(([value, label], i) => (
            <motion.div key={label} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.08, duration: 0.9, ease: EASE }} className="rounded-3xl bg-[var(--surface)] p-4">
              <dd className="poster text-3xl text-[var(--teal)] sm:text-4xl">{value}</dd>
              <dt className="mt-1 text-xs text-[var(--muted-ink)]">{label}</dt>
            </motion.div>
          ))}
        </dl>
        {open.length > 0 && (
          <div className="rounded-3xl bg-[var(--surface)] p-5">
            <p className="text-sm">A typical weekday</p>
            <div className="mt-3 flex h-20 items-end gap-[3px]" role="img" aria-label="How busy you are through a typical weekday">
              {open.map((hour, i) => (
                <motion.span key={hour} title={`${hourLabel(hour)}: ${Math.round(byHour[hour])}% of your busiest hour`} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: 0.3 + i * 0.03, duration: 0.7, ease: EASE }}
                  className="flex-1 origin-bottom rounded-t-sm" style={{ height: `${Math.max(byHour[hour], 3)}%`, background: quiet && hour >= quiet.startHour && hour < quiet.endHour ? "var(--teal)" : "var(--line)" }} />
              ))}
            </div>
            <p className="mono mt-1 flex justify-between text-[10px] text-[var(--muted-ink)]"><span>{hourLabel(open[0])}</span><span>{hourLabel(open[open.length - 1] + 1)}</span></p>
            {quiet && <p className="mt-2 text-sm">Your slowest stretch is <span className="text-[var(--teal)]">{hourLabel(quiet.startHour)} to {hourLabel(quiet.endHour)}</span>: where members nearby could help most.</p>}
          </div>
        )}
      </div>
    </section>
  );
}
