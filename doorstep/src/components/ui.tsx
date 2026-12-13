"use client";
import Link from "next/link";
import { useLive, type Check, type LeadStatus } from "@/lib/backend";

/** One narrow column: a phone screen, centred on anything wider. */
export function Screen({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <main className={`mx-auto flex w-full max-w-md flex-1 flex-col px-5 pb-10 pt-6 ${className}`}>{children}</main>;
}

const BUTTON = "flex h-14 w-full items-center justify-center rounded-full text-base font-medium transition active:scale-[0.98] disabled:opacity-40";
export const PRIMARY = `${BUTTON} bg-ink text-paper`;
export const QUIET = "text-sm text-muted underline underline-offset-4";

export function Back({ href, label }: { href: string; label: string }) {
  return <Link href={href} className="-ml-1 mb-6 inline-flex h-11 items-center gap-1 self-start text-sm text-muted"><span aria-hidden>←</span> {label}</Link>;
}

/** A failure, in red, with the real reason. Never used for anything else. */
export function Problem({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div role="alert" className="rounded-2xl border border-bad p-4 text-bad">
      <p className="font-medium">{title}</p>
      {children && <div className="mt-1 text-sm">{children}</div>}
    </div>
  );
}

/** A red bar across the top of every page whenever the backend can't be reached. */
export function BackendBanner() {
  const { error } = useLive<{ ok: boolean }>("/health", 5000);
  if (!error) return null;
  return <p role="alert" className="sticky top-0 z-50 bg-bad px-4 py-2 text-center text-sm font-medium text-paper">{error}</p>;
}

const STATUS: Record<LeadStatus, { label: string; dot: string }> = {
  new: { label: "", dot: "" },
  researching: { label: "Researching", dot: "bg-accent pulse" },
  failed: { label: "Failed", dot: "bg-bad" },
  thin: { label: "Not enough data", dot: "bg-bad" },
  ready: { label: "Ready", dot: "bg-accent" },
  shown: { label: "Shown", dot: "bg-accent" },
  opened: { label: "Opened", dot: "bg-accent" },
  interested: { label: "Interested", dot: "bg-ink" },
};

export function StatusTag({ status, onDark = false }: { status: LeadStatus; onDark?: boolean }) {
  const s = STATUS[status];
  if (!s.label) return null;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 text-xs ${onDark ? "text-paper/70" : "text-muted"}`}>
      <span aria-hidden className={`size-2 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
}

const PART: Record<Check["part"], string> = { listing: "Google listing", busy_hours: "Busy hours", reviews: "Reviews", menu: "Menu", bilt: "Bilt lookup", summary: "Summary" };

/** Where each part of the research came from, and what came back or exactly why nothing did. Closed by default. */
export function Sources({ checks, note }: { checks?: Check[]; note?: string }) {
  if (!checks?.length) return null;
  const failed = checks.filter((c) => !c.ok).length;
  return (
    <details className="text-sm text-muted">
      <summary className="cursor-pointer py-2">Sources{failed ? <span className="text-bad"> · {failed} not available</span> : ""}</summary>
      <ul className="space-y-2 pb-2 pt-1">
        {checks.map((c) => (
          <li key={c.part} className="flex gap-2">
            <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${c.ok ? "bg-accent" : "bg-bad"}`} />
            <span><span className={c.ok ? "text-ink" : "text-bad"}>{PART[c.part]}{c.ok ? "" : ", not available"}</span><br />{c.source}. {c.detail}.</span>
          </li>
        ))}
      </ul>
      {note && <p className="pb-2">{note}</p>}
    </details>
  );
}
