"use client";
import { Row } from "@/components/facts";
import { count, hourLabel, monthYear, type Neighbor, type Niche, type Programme, type Research, type Step, type System } from "@/lib/backend";

/** The calls research makes, as the backend makes them. */
const CALLS: Record<Step["key"], { title: string }> = {
  listing: { title: "Google listing" },
  bilt: { title: "Already on Bilt?" },
  reviews: { title: "Reviews" },
  momentum: { title: "Recent reviews" },
  rivals: { title: "Competition" },
  site: { title: "Website" },
  social: { title: "Instagram" },
  press: { title: "Press" },
  yelp: { title: "Yelp" },
  summary: { title: "Talking points" },
};
const ORDER = Object.keys(CALLS) as Step["key"][];
/** What is drawn inside each step's mark, so a failure does not rest on colour alone. */
const GLYPH: Record<Step["state"], string> = { waiting: "", running: "", done: "✓", failed: "!", skipped: "–" };
const DOT: Record<Step["state"], string> = {
  waiting: "hollow-dot bg-sheet",
  running: "bg-mark pulse ring-4 ring-mark-soft",
  done: "mark-dot",
  failed: "bg-bad text-white",
  skipped: "hollow-dot bg-wash text-muted",
};

/** The steps as recorded. Research from before steps were recorded is rebuilt from its outcomes, without timings. */
function stepsOf(r: Research): Step[] {
  if (r.steps?.length) return r.steps;
  // The website and Yelp steps were added later: older research never ran them, so it does not list them.
  return ORDER.filter((key) => (key !== "site" && key !== "yelp") || r.checks?.some((c) => c.part === key)).map((key) => {
    const check = r.checks?.find((c) => c.part === key);
    return check ? { key, state: check.ok ? "done" : "failed", detail: check.detail } : { key, state: "waiting" };
  });
}

const Figure = ({ value, label }: { value: string; label: React.ReactNode }) => (
  <p className="mt-2 flex items-baseline gap-2.5"><span className="shrink-0 whitespace-nowrap text-2xl font-bold leading-none tracking-tight">{value}</span><span className="text-sm text-muted">{label}</span></p>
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
      <p className="mt-1 flex justify-between border-t border-line pt-1 text-[11px] tabular-nums text-muted" aria-hidden><span>{hourLabel(hours[0].hour)}</span><span>{hourLabel(hours[hours.length - 1].hour + 1)}</span></p>
      <figcaption className="mt-2 text-sm text-muted">
        {quiet && <>Slowest: <span className="text-ink">{quiet.days.toLowerCase()}, {hourLabel(quiet.startHour)} to {hourLabel(quiet.endHour)}</span></>}
      </figcaption>
    </figure>
  );
}

const LINK = "underline decoration-faint decoration-1 underline-offset-4";

/** Today's opening hours, by the weekday in New York when the screen is looked at. */
function today(hours: NonNullable<Research["profile"]>["hours"] = []) {
  const day = new Date().toLocaleDateString("en-US", { weekday: "long", timeZone: "America/New_York" });
  return hours.find((h) => h.day === day)?.ranges.join(", ");
}

/** The first Yelp review, when it is under twelve months old: the restaurant is probably new. */
function isNew(first: Research["firstReview"]) {
  if (!first) return false;
  const yearAgo = new Date();
  yearAgo.setFullYear(yearAgo.getFullYear() - 1);
  return new Date(`${first.on}T12:00:00`) >= yearAgo;
}

/** A niche the listing names, and whether any restaurant on Bilt within ten minutes shares it. */
function NicheLine({ niche }: { niche: Niche }) {
  const free = niche.tags.filter((t) => t.onBilt === 0).map((t) => t.tag.toLowerCase());
  return (
    <p className="mt-1 text-sm">
      <span className="font-semibold">{niche.tags.map((t) => t.tag).join(" · ")}</span>
      {niche.biltWithinTenMin > 0 && free.length > 0 && <span className="text-muted"> · no {free.join(" or ")} place among the {niche.biltWithinTenMin} on Bilt within 10 min</span>}
    </p>
  );
}

/** Gift cards and loyalty schemes the restaurant's own site links to. */
function Programmes({ programmes }: { programmes: Programme[] }) {
  return (
    <dl className="mt-2">
      {(["loyalty", "gift_card"] as const).map((kind) => {
        const found = programmes.filter((x) => x.kind === kind);
        if (!found.length) return null;
        return (
          <Row key={kind} label={kind === "loyalty" ? "Loyalty" : "Gift cards"}>
            {found.map((x, i) => <span key={x.url}>{i > 0 && ", "}<a className={LINK} href={x.url} target="_blank" rel="noreferrer">{x.provider ?? x.label}</a></span>)}
          </Row>
        );
      })}
    </dl>
  );
}

/** The systems the restaurant already runs on, each marked with how Bilt relates to it. */
function Systems({ systems }: { systems: System[] }) {
  if (!systems.length) return null;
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
    </div>
  );
}

/** What a finished call brought back: only what the rep needs at the door. */
function Found({ step, r, niche }: { step: Step["key"]; r: Research; niche?: Niche }) {
  if (step === "listing") {
    const p = r.profile ?? {};
    const hours = today(p.hours);
    return (
      <>
        {p.rating != null && <Figure value={p.rating.toFixed(1)} label={`stars from ${count(p.reviewCount ?? 0)} reviews${p.priceRange ? ` · ${p.priceRange}` : ""}`} />}
        {(p.tagline || hours) && <p className="mt-2 text-sm text-muted">{p.tagline}{p.tagline && hours ? " · " : ""}{hours && <>Today <span className="text-ink">{hours}</span></>}</p>}
        {niche && <NicheLine niche={niche} />}
        {r.busyness && <BusyHours busyness={r.busyness} />}
        <Systems systems={r.systems ?? []} />
      </>
    );
  }
  // The mark beside the title is the answer; only a listing that was found needs words.
  if (step === "bilt" && r.bilt) return r.bilt.found ? <p className="mt-1 text-sm font-medium text-bad" role="alert">Listed as {r.bilt.name ?? "this name"}. Check before you pitch.</p> : null;
  if (step === "momentum" && r.momentum) {
    const m = r.momentum;
    const gap = r.profile?.rating != null ? Math.round((m.rating - r.profile.rating) * 10) / 10 : 0;
    return (
      <>
        <Figure value={m.rating.toFixed(1)} label={`stars across ${m.reviews} reviews in the last ${m.days} days`} />
        {Math.abs(gap) >= 0.3 && <p className={`mt-1 text-sm font-medium ${gap < 0 ? "text-bad" : "text-accent"}`}>{gap < 0 ? "Down" : "Up"} from {r.profile!.rating!.toFixed(1)} all-time</p>}
      </>
    );
  }
  if (step === "rivals" && r.rivals) {
    const v = r.rivals;
    return (
      <>
        <p className="mt-1 text-sm text-muted"><span className="font-semibold text-ink">No. {v.rank} of {v.count + 1}</span> by reviews among {v.category.toLowerCase()} listings within a 5 min walk</p>
        <ul className="mt-2 text-sm">
          {v.places.map((p) => (
            <li key={p.name} className="flex items-baseline gap-3 py-1">
              <span className="min-w-0 truncate">{p.name}</span>
              {p.onBilt && <span className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-accent"><span aria-hidden className="mark-dot size-2 rounded-full" />On Bilt</span>}
              <span aria-hidden className="leader" />
              <span className="shrink-0 text-xs tabular-nums text-muted">{p.rating?.toFixed(1)} · {count(p.reviewCount)}</span>
            </li>
          ))}
        </ul>
      </>
    );
  }
  if (step === "social" && r.social) {
    const g = r.social;
    return <Figure value={count(g.followers)} label={<>followers of <a className={LINK} href={g.url} target="_blank" rel="noreferrer">@{g.handle}</a>{g.postsLast30Days !== undefined ? ` · ${g.postsLast30Days} post${g.postsLast30Days === 1 ? "" : "s"} in the last 30 days` : ""}</>} />;
  }
  if (step === "press" && r.press?.length) {
    return (
      <ul className="mt-1 space-y-2 text-sm">
        {r.press.map((a) => (
          <li key={a.url}>
            <a className={LINK} href={a.url} target="_blank" rel="noreferrer">{a.title}</a>
            <span className="block text-xs text-muted">{[a.source, a.publishedAt?.slice(0, 4)].filter(Boolean).join(" · ")}</span>
          </li>
        ))}
      </ul>
    );
  }
  if (step === "site" && r.site?.programmes.length) return <Programmes programmes={r.site.programmes} />;
  if (step === "yelp" && r.firstReview && isNew(r.firstReview)) return <p className="mt-1 text-sm"><span className="font-semibold">Probably new.</span> <span className="text-muted">Its first <a className={LINK} href={r.firstReview.url} target="_blank" rel="noreferrer">Yelp review</a> is from {monthYear(r.firstReview.on)}.</span></p>;
  if (step === "summary" && r.summary) {
    const who = r.summary.askFor;
    // Research from before the website was read for names never looked for one, so it says nothing either way.
    const looked = r.checks?.some((c) => c.part === "site");
    return (
      <>
        {(who || looked) && <p className="mt-2 rounded-2xl bg-wash p-3.5 text-sm">
          {who
            ? <><span className="text-muted">Ask for </span><span className="font-semibold">{who.name}</span><span className="text-muted">, {who.role.charAt(0).toLowerCase() + who.role.slice(1)}, named {who.source === "website" ? <>on its <a className={LINK} href={who.url} target="_blank" rel="noreferrer">website</a></> : "in a review"}</span></>
            : <span className="text-muted">No owner named on its website or in its reviews. Ask for the manager.</span>}
        </p>}
        <p className="mt-2 text-lg font-semibold leading-snug">{r.summary.headline}</p>
        <ol className="mt-4 space-y-3">
          {r.summary.points.map((point, i) => (
            <li key={point} className="flex gap-3"><span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-wash text-[11px] font-semibold leading-none">{i + 1}</span><span>{point}</span></li>
          ))}
        </ol>
        {r.summary.positioning && <p className="mt-4 rounded-2xl bg-wash p-3.5 text-sm"><span className="text-muted">Beside what they use: </span>{r.summary.positioning}</p>}
        {r.summary.caution && <p className="mt-4 rounded-2xl bg-mark-soft p-3.5 text-sm"><span className="text-muted">Be ready for: </span>{r.summary.caution}</p>}
      </>
    );
  }
  return null;
}

/**
 * Research, as it actually runs: its calls down a line, each naming the service it goes through,
 * timing itself while it runs, and showing what came back (or exactly why nothing did) when it settles.
 */
export function ResearchTrace({ research: r, niche }: { research: Research; neighbors?: Neighbor[]; niche?: Niche }) {
  // The reviews are read for the talking points and the owner's page; the rep has no use for them as a step of their own.
  // The website and Yelp are extras: each is listed only while it runs, when it fails, or when it found something to act on.
  const quiet = (s: Step) =>
    (s.key === "site" && (s.state === "skipped" || (s.state === "done" && !r.site?.programmes.length))) ||
    (s.key === "yelp" && (s.state === "skipped" || (s.state === "done" && !isNew(r.firstReview)))) ||
    // Recent reviews, the competition, Instagram and the press are listed only when there is something to read.
    ((s.key === "momentum" || s.key === "rivals" || s.key === "social" || s.key === "press") && s.state === "skipped");
  // The Bilt lookup speaks up only when it matters: it found a listing, or it could not check.
  const notOnBilt = (s: Step) => s.key === "bilt" && s.state === "done" && !r.bilt?.found;
  const steps = stepsOf(r).filter((s) => s.key !== "reviews" && !quiet(s) && !notOnBilt(s));
  const running = steps.some((s) => s.state === "running");
  const started = steps.some((s) => s.state !== "waiting");

  return (
    <section aria-label="Research">
      {started && (running || !r.finishedAt) && <p className="label mb-6" role="status">Researching…</p>}
      <ol>
        {steps.map((s, i) => {
          const call = CALLS[s.key];
          // Bilt already lists it: the step is done, but its mark is a warning, not a tick.
          const state = s.key === "bilt" && s.state === "done" && r.bilt?.found ? "failed" : s.state;
          return (
            <li key={s.key} className="relative flex gap-4 pb-7 last:pb-0">
              {i < steps.length - 1 && <span aria-hidden className="absolute bottom-0 left-[8px] top-7 border-l border-line" />}
              <span aria-hidden className={`relative mt-[3px] flex size-[18px] shrink-0 items-center justify-center rounded-full text-[11px] font-bold leading-none ${DOT[state]}`}>{GLYPH[state]}</span>
              <div className={`min-w-0 flex-1 ${s.state === "waiting" || s.state === "skipped" ? "text-muted" : ""}`}>
                <h2 className="text-lg leading-tight">{call.title}<span className="sr-only">: {s.state}</span></h2>
                {s.state === "skipped" && <p className="mt-1 text-sm">{s.detail}.</p>}
                {s.state === "failed" && <p className="mt-1 text-sm font-medium text-bad" role="alert">{s.detail}.</p>}
                {s.state === "done" && <Found step={s.key} r={r} niche={niche} />}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
