"use client";
import { ago, useStatus, type ResearchCheck, type ServiceStatus } from "@/lib/backend";

const OK = "var(--earns)";
const BAD = "var(--miss)";
const IDLE = "var(--line)";

/** A red bar across the top of every page whenever the backend can't be reached. */
export function BackendBanner() {
  const { error } = useStatus();
  if (!error) return null;
  return (
    <p role="alert" className="sticky top-0 z-50 bg-[var(--miss)] px-4 py-2 text-center text-sm font-medium text-white">
      {error} Nothing on this page is live until it is back.
    </p>
  );
}

function Row({ color, title, children }: { color: string; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3 border-t border-[var(--line)] py-3 first:border-0">
      <span aria-hidden className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{ background: color }} />
      <span className="min-w-0"><span className="block font-medium">{title}</span><span className="block text-sm text-[var(--muted-ink)]">{children}</span></span>
    </li>
  );
}

function Service({ title, use, s }: { title: string; use: string; s: ServiceStatus }) {
  const failed = !s.configured || s.lastCall?.ok === false;
  return (
    <Row color={failed ? BAD : s.lastCall ? OK : IDLE} title={title}>
      {use}.{" "}
      {!s.configured ? <span className="font-medium text-[var(--miss)]">NOT CONNECTED: {s.missing}.</span>
        : !s.lastCall ? "Connected; not called since the backend started."
        : s.lastCall.ok ? `Last call worked, ${ago(s.lastCall.at)}.`
        : <span className="font-medium text-[var(--miss)]">LAST CALL FAILED {ago(s.lastCall.at)}: {s.lastCall.error}</span>}
    </Row>
  );
}

/** Where every number on these screens comes from, and whether each source is working right now. */
export function DataSources() {
  const { status, error } = useStatus();
  const date = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  return (
    <section className="rounded-[2.25rem] bg-[var(--surface)] p-6" aria-label="Data sources">
      <h2 className="text-xl">Where this data comes from</h2>
      {error ? <p role="alert" className="mt-3 font-medium text-[var(--miss)]">{error}</p> : !status ? <p className="mt-3 text-[var(--muted-ink)]">Checking the data sources…</p> : (
        <ul className="mt-2 grid gap-x-10 sm:grid-cols-2">
          <Row color={OK} title="Restaurants, addresses, ratings">{status.venueList.source}. {status.venueList.count} found on {date(status.venueList.fetchedAt)}; the best-ranked ones are shown here.</Row>
          <Row color={OK} title="Which restaurants are on Bilt">{status.biltStatus.source}, checked {date(status.biltStatus.checkedAt)}. Each pitch page checks again, live.</Row>
          <Service title="String" use="Reviews, busy hours and menus, fetched when you pitch a restaurant" s={status.services.string} />
          <Service title="Bilt Member MCP" use="Live Bilt lookup on each pitch page" s={status.services.biltMcp} />
          <Service title="Claude" use="Writes the talking points from the research" s={status.services.claude} />
          <Service title="Bilt Checkout (staging)" use="Takes the member’s payment" s={status.services.biltCheckout} />
        </ul>
      )}
    </section>
  );
}

const PART: Record<ResearchCheck["part"], string> = { listing: "Google listing", busy_hours: "Busy hours", reviews: "Reviews", menu: "Menu", summary: "Summary" };

/** One line per part of a restaurant's research: its source, and what came back or exactly why nothing did. */
export function ResearchChecks({ checks, className = "" }: { checks?: ResearchCheck[]; className?: string }) {
  if (!checks?.length) return null;
  return (
    <ul className={`space-y-1 text-xs ${className}`} aria-label="Where this research came from">
      {checks.map((c) => (
        <li key={c.part} className="flex gap-2">
          <span aria-hidden className="mt-1 size-2 shrink-0 rounded-full" style={{ background: c.ok ? OK : BAD }} />
          <span><span className="font-medium">{PART[c.part]}{c.ok ? "" : ": NOT AVAILABLE"}</span> <span className="text-[var(--muted-ink)]">· {c.source} · {c.detail}</span></span>
        </li>
      ))}
    </ul>
  );
}
