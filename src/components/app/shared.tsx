"use client";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import Link from "next/link";
import { useEffect } from "react";
import { STATUS, type Status } from "@/lib/data";

export const EASE = [0.19, 1, 0.22, 1] as const; // long, soft landing
export const SPRING = { type: "spring", stiffness: 260, damping: 30 } as const;
export const PILL = "inline-flex items-center justify-center rounded-full px-6 py-3 text-sm font-medium transition-transform hover:-translate-y-0.5 active:scale-[0.97]";

/** A number that rolls to its new value. */
export function Roll({ value, prefix = "", decimals = 0 }: { value: number; prefix?: string; decimals?: number }) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => `${prefix}${v.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`);
  useEffect(() => {
    const c = animate(mv, value, { duration: reduce ? 0 : 1.1, ease: EASE });
    return () => c.stop();
  }, [value, mv, reduce]);
  return <motion.span>{text}</motion.span>;
}

export function StatusChip({ status }: { status: Status }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--line)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--ink)]">
      <span aria-hidden className="size-2 rounded-full" style={{ background: STATUS[status].color }} />
      {STATUS[status].label}
    </span>
  );
}

export function Reveal({ children, delay = 0, className }: { children: React.ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 56 }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }} transition={{ opacity: { duration: 0.9, delay }, y: { duration: 1.6, delay, ease: EASE } }}>
      {children}
    </motion.div>
  );
}

export function TopBar({ links = [] }: { links?: { label: string; href?: string; onClick?: () => void }[] }) {
  return (
    <header className="sticky top-0 z-30 flex items-center justify-between gap-3 bg-white px-4 py-3 sm:px-8">
      <Link href="/" className="text-lg font-semibold tracking-[0.18em]">DOORSTEP</Link>
      {links.length > 0 && (
        <nav className="flex items-center gap-1 rounded-full bg-white p-1 text-sm shadow-[0_2px_16px_-6px_rgba(31,33,35,0.14)]">
          {links.map((l) => l.href
            ? <Link key={l.label} href={l.href} className="rounded-full px-3 py-1.5 whitespace-nowrap hover:bg-[var(--wash)]">{l.label}</Link>
            : <button key={l.label} type="button" onClick={l.onClick} className="rounded-full px-3 py-1.5 whitespace-nowrap hover:bg-[var(--wash)]">{l.label}</button>)}
        </nav>
      )}
      <span className="hidden rounded-full bg-[var(--ink)] px-3 py-1.5 text-xs text-white sm:block">Prototype · demo data</span>
    </header>
  );
}
