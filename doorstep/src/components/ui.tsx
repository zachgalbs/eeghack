"use client";
import Link from "next/link";
import { useLive, type Check, type LeadStatus } from "@/lib/backend";

/** One narrow column: a phone screen, centred on anything wider. */
export function Screen({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <main className={`feed mx-auto flex w-full max-w-md flex-1 flex-col px-4 pb-8 pt-4 ${className}`}>{children}</main>;
}

/** The one main action on a screen: an ink pill. Styled in globals.css. */
export const PRIMARY = "btn";
/** The action beside it: the same pill, outlined. */
export const SECONDARY = "btn btn-ghost";
export const QUIET = "inline-flex min-h-11 items-center text-sm text-muted underline decoration-faint decoration-1 underline-offset-4";

export function Back({ href, label }: { href: string; label: string }) {
  return <Link href={href} className="tag-card mb-5 inline-flex h-11 items-center gap-1.5 self-start rounded-full px-4 text-sm font-semibold"><span aria-hidden>←</span> {label}</Link>;
}

/** A failure, in red, with the real reason. Never used for anything else. */
export function Problem({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div role="alert" className="rounded-3xl bg-bad-soft p-5 text-bad">
      <p className="text-base font-semibold leading-snug">{title}</p>
      {children && <div className="mt-1 text-sm">{children}</div>}
    </div>
  );
}

/** A red bar across the top of every page whenever the backend can't be reached. */
export function BackendBanner() {
  const { error } = useLive<{ ok: boolean }>("/health", 5000);
  if (!error) return null;
  return <p role="alert" className="sticky top-0 z-50 bg-bad px-4 py-2 text-center text-sm font-medium text-white">{error}</p>;
}

const STATUS: Record<LeadStatus, { label: string; dot: string }> = {
  new: { label: "", dot: "" },
  researching: { label: "Researching", dot: "bg-mark pulse" },
  failed: { label: "Failed", dot: "bg-bad" },
  thin: { label: "Not enough data", dot: "bg-bad" },
  ready: { label: "Ready", dot: "mark-dot" },
  shown: { label: "Shown", dot: "mark-dot" },
  opened: { label: "Opened", dot: "mark-dot" },
  interested: { label: "Interested", dot: "bg-accent" },
};

export function StatusTag({ status, onDark = false }: { status: LeadStatus; onDark?: boolean }) {
  const s = STATUS[status];
  if (!s.label) return null;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 text-xs font-medium ${onDark ? "text-sheet/75" : "text-muted"}`}>
      <span aria-hidden className={`size-2 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
}

const PART: Record<Check["part"], string> = { listing: "Google listing", busy_hours: "Busy hours", reviews: "Reviews", momentum: "Recent reviews", rivals: "Competition", site: "Website", social: "Instagram", press: "Press", yelp: "Yelp", bilt: "Bilt lookup", summary: "Summary" };

/** Where each part of the research came from, and what came back or exactly why nothing did. Closed by default. */
export function Sources({ checks, note }: { checks?: Check[]; note?: string }) {
  if (!checks?.length) return null;
  const failed = checks.filter((c) => !c.ok).length;
  return (
    <details className="text-sm text-muted">
      <summary className="cursor-pointer py-3">Sources{failed ? <span className="text-bad"> · {failed} not available</span> : ""}</summary>
      <ul className="space-y-2 pb-2 pt-1">
        {checks.map((c) => (
          <li key={c.part} className="flex gap-2">
            <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${c.ok ? "mark-dot" : "bg-bad"}`} />
            <span><span className={c.ok ? "text-ink" : "text-bad"}>{PART[c.part]}{c.ok ? "" : ", not available"}</span><br />{c.source}. {c.detail}.</span>
          </li>
        ))}
      </ul>
      {note && <p className="pb-2">{note}</p>}
    </details>
  );
}
