"use client";
import { useEffect, useState } from "react";
import { Block, More, Row } from "@/components/facts";
import { count, dateTime, hourLabel, monthYear, usd, type Hours, type MenuItem, type Neighbor, type Research, type Review, type Step, type System } from "@/lib/backend";

/** The five calls research makes, as the backend makes them. `plan` is what a call will fetch, shown before it starts. */
const CALLS: Record<Step["key"], { title: string; via: string; plan: string }> = {
  listing: { title: "Google listing", via: "String → Google Maps", plan: "Rating, hours, hour-by-hour busyness, and the ordering and booking systems it uses." },
  bilt: { title: "Already on Bilt?", via: "Bilt Member MCP", plan: "A live lookup of the name. Runs alongside the listing." },
  reviews: { title: "Reviews", via: "String → Google Maps", plan: "The 40 most relevant reviews. Starts once the listing is in." },
  menu: { title: "Menu", via: "String → its own website", plan: "Prices from the website named on the listing." },
  summary: { title: "Talking points", via: "Claude", plan: "Written last, from the facts above and nothing else." },
};
const ORDER = Object.keys(CALLS) as Step["key"][];
/** What is drawn inside each step's mark, so a failure does not rest on colour alone. */
const GLYPH: Record<Step["state"], string> = { waiting: "", running: "", done: "✓", failed: "!", skipped: "–" };
const DOT: Record<Step["state"], string> = {
  waiting: "hollow-dot bg-sheet",
  running: "bg-mark pulse ring-4 ring-accent-soft",
  done: "mark-dot",
  failed: "bg-bad text-white",
  skipped: "hollow-dot bg-wash text-muted",
};

/** The steps as recorded. Research from before steps were recorded is rebuilt from its outcomes, without timings. */
function stepsOf(r: Research): Step[] {
  if (r.steps?.length) return r.steps;
  return ORDER.map((key) => {
    const check = r.checks?.find((c) => c.part === key);
    return check ? { key, state: check.ok ? "done" : "failed", detail: check.detail } : { key, state: "waiting" };
  });
}

const seconds = (ms: number) => `${(Math.max(ms, 0) / 1000).toFixed(1)}s`;

/** A clock that ticks only while something is running, for the live timers. */
function useNow(ticking: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!ticking) return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [ticking]);
  return now;
}

const Figure = ({ value, label }: { value: string; label: string }) => (
  <p className="mt-2 flex items-baseline gap-2.5"><span className="shrink-0 whitespace-nowrap font-display text-[2rem] font-extrabold leading-none tracking-tight">{value}</span><span className="text-sm text-muted">{label}</span></p>
);

/** Typical weekday busyness by hour, the slowest stretch in the accent colour. */
function BusyHours({ busyness }: { busyness: NonNullable<Research["busyness"]> }) {
  const quiet = busyness.quietWindows.find((w) => w.days === "Weekdays") ?? busyness.quietWindows[0];
  const weekend = quiet?.days === "Weekends";
  const days = busyness.byDay.filter((d) => (d.day === "Saturday" || d.day === "Sunday") === weekend);
  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, pct: Math.round(days.reduce((n, d) => n + (d.hours.find((h) => h.hour === hour)?.pct ?? 0), 0) / (days.length || 1)) })).filter((h) => h.pct > 0);
  if (!hours.length) return null;
  return (
    <figure className="mt-4">
      <div className="flex h-14 items-end gap-[2px]" role="img" aria-label={`Typical busyness by hour on ${weekend ? "weekends" : "weekdays"}`}>
        {hours.map((h) => (
          <span key={h.hour} title={`${hourLabel(h.hour)}: ${h.pct}% of the busiest hour`} className={`min-w-0 flex-1 rounded-t-[3px] ${quiet && h.hour >= quiet.startHour && h.hour < quiet.endHour ? "bar-hi" : "bg-bar"}`} style={{ height: `${Math.max(h.pct, 4)}%` }} />
        ))}
      </div>
      <p className="mt-1 flex justify-between border-t-[1.5px] border-ink pt-1 font-mono text-[10px] text-muted" aria-hidden><span>{hourLabel(hours[0].hour)}</span><span>{hourLabel(hours[hours.length - 1].hour + 1)}</span></p>
      <figcaption className="mt-2 text-sm text-muted">
        {quiet && <>Slowest: <span className="text-ink">{quiet.days.toLowerCase()}, {hourLabel(quiet.startHour)} to {hourLabel(quiet.endHour)}</span>. </>}
        Busiest: {busyness.peak.day}, {hourLabel(busyness.peak.hour)}.
      </figcaption>
    </figure>
  );
}

const LINK = "underline decoration-line decoration-2 underline-offset-4";
const short = (day: string) => day.slice(0, 3);

/** The systems the restaurant already runs on, each marked with how Bilt relates to it. */
function Systems({ systems }: { systems: System[] }) {
  if (!systems.length) return <p className="mt-4 text-sm text-muted">No ordering or booking provider is named on the listing or the website.</p>;
  const named = systems.some((x) => x.bilt);
  return (
    <div className="mt-4">
      <dl>
        {(["reserve", "order"] as const).map((kind) => {
          const found = systems.filter((x) => x.kind === kind);
          if (!found.length) return null;
          return (
            <Row key={kind} label={kind === "reserve" ? "Booking" : "Ordering"}>
              <ul className="space-y-1">
                {found.map((x) => (
                  <li key={x.provider} className="flex items-baseline justify-between gap-3">
                    <a className={LINK} href={x.url} target="_blank" rel="noreferrer">{x.provider}</a>
                    {x.bilt
                      ? <span className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-accent"><span aria-hidden className="mark-dot size-2 rounded-full" />{x.bilt === "partner" ? "Bilt partner" : "Named by Bilt"}</span>
                      : <span className="shrink-0 text-xs text-muted">Not named by Bilt</span>}
                  </li>
                ))}
              </ul>
            </Row>
          );
        })}
      </dl>
      <p className="mt-1 text-xs text-muted">{named ? "Bilt names a system this restaurant already uses: as an announced partner, or among the systems it connects to." : "Bilt names none of these among its partners or the systems it connects to."} The card terminal cannot be seen from outside: check it at the counter.</p>
    </div>
  );
}

/** Every day of the week by hour: the darker the cell, the busier. */
function BusyWeek({ byDay }: { byDay: NonNullable<Research["busyness"]>["byDay"] }) {
  const open = byDay.flatMap((d) => d.hours.filter((h) => h.pct > 0).map((h) => h.hour));
  if (!open.length) return null;
  const from = Math.min(...open);
  const to = Math.max(...open);
  const hours = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  return (
    <div role="img" aria-label="Typical busyness for each day of the week, by hour">
      {byDay.map((d) => (
        <div key={d.day} className="flex items-center gap-2 py-[1.5px]">
          <span className="w-7 shrink-0 font-mono text-[10px] text-muted">{short(d.day)}</span>
          <span className="flex flex-1 gap-[2px]">
            {hours.map((hour) => {
              const pct = d.hours.find((h) => h.hour === hour)?.pct ?? 0;
              return <span key={hour} title={`${d.day} ${hourLabel(hour)}: ${pct}%`} className="h-3 min-w-0 flex-1 rounded-[2px] bg-accent" style={{ opacity: pct ? 0.12 + (pct / 100) * 0.88 : 0.04 }} />;
            })}
          </span>
        </div>
      ))}
      <p className="mt-1 flex justify-between pl-9 font-mono text-[10px] text-muted" aria-hidden><span>{hourLabel(from)}</span><span>{hourLabel(to + 1)}</span></p>
    </div>
  );
}

const WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** Google lists the week starting from today; this starts it on Monday. */
function HoursList({ hours }: { hours: Hours[] }) {
  return (
    <ul>
      {[...hours].sort((a, b) => WEEK.indexOf(a.day) - WEEK.indexOf(b.day)).map((h) => (
        <li key={h.day} className="flex justify-between gap-4 py-0.5"><span className="text-muted">{h.day}</span><span className="text-right">{h.ranges.join(", ")}</span></li>
      ))}
    </ul>
  );
}

function Stars({ breakdown }: { breakdown: [number, number, number, number, number] }) {
  const most = Math.max(...breakdown, 1);
  return (
    <ul>
      {[5, 4, 3, 2, 1].map((star) => (
        <li key={star} className="flex items-center gap-2 py-0.5">
          <span className="w-10 shrink-0 text-muted">{star} star</span>
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-wash"><span className="block h-full rounded-full bg-ink" style={{ width: `${(breakdown[star - 1] / most) * 100}%` }} /></span>
          <span className="w-10 shrink-0 text-right font-mono text-xs text-muted">{count(breakdown[star - 1])}</span>
        </li>
      ))}
    </ul>
  );
}

function ReviewList({ reviews }: { reviews: Review[] }) {
  return (
    <ul className="space-y-3">
      {reviews.map((v, i) => (
        <li key={i} className="border-l-[3px] border-line pl-3">
          <span className="block font-mono text-[10px] uppercase tracking-wider text-muted">{v.rating} star{v.rating === 1 ? "" : "s"}{v.publishedAt ? ` · ${monthYear(v.publishedAt)}` : ""}</span>
          {v.text}
        </li>
      ))}
    </ul>
  );
}

const PriceList = ({ items }: { items: MenuItem[] }) => (
  <ul>
    {items.map((i, n) => (
      <li key={`${i.name}-${n}`} className="flex items-baseline gap-3 py-1.5"><span className="truncate">{i.name}</span><span aria-hidden className="leader" /><span className="shrink-0 font-mono text-xs text-ink">{usd(i.priceCents)}</span></li>
    ))}
  </ul>
);

/** The whole menu, under the section headings the restaurant uses. */
function MenuBySection({ items }: { items: MenuItem[] }) {
  const sections = new Map<string, MenuItem[]>();
  for (const i of items) sections.set(i.section ?? "", [...(sections.get(i.section ?? "") ?? []), i]);
  return <>{[...sections].map(([name, list]) => <Block key={name} title={name ? `${name} (${list.length})` : `${list.length} items`}><PriceList items={list} /></Block>)}</>;
}

/** What a finished call brought back: the evidence itself first, and the rest of it one tap away. */
function Found({ step, r, neighbors }: { step: Step["key"]; r: Research; neighbors: Neighbor[] }) {
  if (step === "listing") {
    const p = r.profile ?? {};
    // A one-word summary only repeats the category under the name.
    const about = [p.description, p.summary].find((t) => t && t.length > 30);
    const more = Boolean(p.hours?.length || p.ratingBreakdown || p.otherHours?.length || p.visitDuration || p.locatedIn || p.mapsUrl || r.busyness);
    return (
      <>
        {p.rating != null && <Figure value={p.rating.toFixed(1)} label={`stars from ${count(p.reviewCount ?? 0)} reviews${p.priceRange ? ` · ${p.priceRange}` : ""}`} />}
        {about && <p className="mt-3 text-sm text-muted">{about}</p>}
        {r.busyness ? <BusyHours busyness={r.busyness} /> : <p className="mt-2 text-sm text-muted">Google publishes no busy-hours data for this place.</p>}
        <Systems systems={r.systems ?? []} />
        {more && (
          <More>
            {r.busyness && <Block title="Busyness through the week"><BusyWeek byDay={r.busyness.byDay} /></Block>}
            {p.hours && p.hours.length > 0 && <Block title="Opening hours"><HoursList hours={p.hours} /></Block>}
            {p.otherHours?.map((o) => <Block key={o.name} title={`${o.name} hours`}><HoursList hours={o.hours} /></Block>)}
            {p.ratingBreakdown && <Block title="Ratings"><Stars breakdown={p.ratingBreakdown} /></Block>}
            {(p.visitDuration || p.locatedIn || (p.categories?.length ?? 0) > 1 || p.mapsUrl) && (
              <Block title="Listing">
                <dl>
                  {p.categories && p.categories.length > 1 && <Row label="Listed as">{p.categories.join(", ")}</Row>}
                  {p.locatedIn && <Row label="Inside">{p.locatedIn}</Row>}
                  {p.visitDuration && <Row label="Typical visit">{p.visitDuration}</Row>}
                  {p.mapsUrl && <Row label="Source"><a className={LINK} href={p.mapsUrl} target="_blank" rel="noreferrer">Open on Google Maps</a></Row>}
                </dl>
              </Block>
            )}
          </More>
        )}
      </>
    );
  }
  if (step === "bilt" && r.bilt) {
    return (
      <>
        <Figure value={r.bilt.found ? "Listed" : "Not listed"} label={r.bilt.found ? `as ${r.bilt.name ?? "this name"}` : "no listing matches this name"} />
        {neighbors.length > 0 && (
          <More label="Nearest on Bilt">
            <ul>
              {neighbors.map((n) => (
                <li key={n.name} className="flex justify-between gap-4 border-b border-dashed border-line py-1.5 last:border-0">
                  <span className="min-w-0 truncate">{n.name} <span className="text-muted">· {n.category}{n.earnsPoints ? " · earns points" : ""}</span></span>
                  <span className="shrink-0 text-muted">{n.walkMinutes} min</span>
                </li>
              ))}
            </ul>
          </More>
        )}
      </>
    );
  }
  if (step === "reviews" && r.reviews) {
    const v = r.reviews;
    const rest = v.all ?? [...v.highlights, ...(v.complaints ?? [])];
    return (
      <>
        <Figure value={`${Math.round(v.positiveShare * 100)}%`} label={`of the ${v.sampled} read give 4 or 5 stars`} />
        {v.highlights[0] && <blockquote className="mt-3 border-l-4 border-mark pl-3 font-display text-[0.95rem] italic leading-snug">“{v.highlights[0].text}”</blockquote>}
        {v.topics.length > 0 && <p className="mt-3 text-sm text-muted">Mentioned most: {v.topics.slice(0, 4).map((t) => `${t.topic} (${t.mentions})`).join(", ")}.</p>}
        {(rest.length > 1 || v.topics.length > 4) && (
          <More>
            {v.complaints && v.complaints.length > 0 && <Block title="3 stars or fewer"><ReviewList reviews={v.complaints} /></Block>}
            {v.topics.length > 4 && <Block title="Every topic mentioned"><p>{v.topics.map((t) => `${t.topic} (${t.mentions})`).join(", ")}</p></Block>}
            <Block title={v.all ? `All ${rest.length} reviews with text, most relevant first` : "Reviews kept"}><ReviewList reviews={rest} /></Block>
          </More>
        )}
      </>
    );
  }
  if (step === "menu" && r.menu) {
    const m = r.menu;
    return (
      <>
        <Figure value={usd(m.medianPriceCents)} label={`median of ${m.itemCount} prices, ${usd(m.minPriceCents)} to ${usd(m.maxPriceCents)}`} />
        <div className="mt-3 text-sm"><PriceList items={m.sampleItems.slice(0, 4)} /></div>
        <p className="mt-2 truncate font-mono text-[11px] text-muted"><a href={m.sourceUrl} target="_blank" rel="noreferrer">{m.sourceUrl.replace(/^https?:\/\/(www\.)?/, "")}</a></p>
        {(m.items ?? m.sampleItems).length > 4 && <More label={m.items ? `All ${m.items.length} items` : "All data"}><MenuBySection items={m.items ?? m.sampleItems} /></More>}
      </>
    );
  }
  if (step === "summary" && r.summary) {
    return (
      <>
        <p className="mt-2 font-display text-[1.35rem] font-semibold leading-snug">{r.summary.headline}</p>
        <ol className="mt-4 space-y-3">
          {r.summary.points.map((point, i) => (
            <li key={point} className="flex gap-3"><span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-[1.5px] border-ink font-mono text-[10px] leading-none">{i + 1}</span><span>{point}</span></li>
          ))}
        </ol>
        {r.summary.caution && <p className="mt-4 rounded-lg border-[1.5px] border-dashed border-ink bg-accent-soft/60 p-3 text-sm"><span className="text-muted">Be ready for: </span>{r.summary.caution}</p>}
      </>
    );
  }
  return null;
}

/**
 * Research, as it actually runs: five calls down a line, each naming the service it goes through,
 * timing itself while it runs, and showing what came back (or exactly why nothing did) when it settles.
 */
export function ResearchTrace({ research: r, neighbors = [] }: { research: Research; neighbors?: Neighbor[] }) {
  const steps = stepsOf(r);
  const running = steps.some((s) => s.state === "running");
  const now = useNow(running);
  const started = steps.some((s) => s.state !== "waiting");
  const total = r.startedAt && r.finishedAt ? Date.parse(r.finishedAt) - Date.parse(r.startedAt) : null;

  return (
    <section aria-label="Research">
      {started && (
        <p className="label label-rule mb-6" role="status">
          {running || !r.finishedAt ? `Researching · ${steps.filter((s) => s.state !== "waiting" && s.state !== "running").length} of ${steps.length} calls back` : `Researched ${dateTime(r.finishedAt)}${total !== null ? ` · ${seconds(total)}` : ""}`}
        </p>
      )}
      <ol>
        {steps.map((s, i) => {
          const call = CALLS[s.key];
          const time = s.startedAt ? seconds((s.finishedAt ? Date.parse(s.finishedAt) : now) - Date.parse(s.startedAt)) : "";
          return (
            <li key={s.key} className="relative flex gap-4 pb-8 last:pb-0">
              {i < steps.length - 1 && <span aria-hidden className="absolute bottom-0 left-[8px] top-7 border-l-[1.5px] border-dashed border-line" />}
              <span aria-hidden className={`relative mt-[3px] flex size-[18px] shrink-0 items-center justify-center rounded-full text-[11px] font-bold leading-none ${DOT[s.state]}`}>{GLYPH[s.state]}</span>
              <div className={`min-w-0 flex-1 ${s.state === "waiting" || s.state === "skipped" ? "text-muted" : ""}`}>
                <p className="flex items-baseline justify-between gap-3 font-mono text-[11px] uppercase tracking-wider text-muted">
                  <span className="truncate">{call.via}</span>
                  <span className={s.state === "running" ? "text-accent" : ""}>{time}</span>
                </p>
                <h2 className="mt-0.5 text-[1.4rem] leading-tight">{call.title}</h2>
                {s.state === "waiting" && <p className="mt-1 text-sm">{call.plan}</p>}
                {s.state === "running" && <p className="mt-1 text-sm text-accent">{s.detail ?? "Running"}…</p>}
                {s.state === "skipped" && <p className="mt-1 text-sm">{s.detail}.</p>}
                {s.state === "failed" && <p className="mt-1 text-sm font-medium text-bad" role="alert">{s.detail}.</p>}
                {s.state === "done" && <Found step={s.key} r={r} neighbors={neighbors} />}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
