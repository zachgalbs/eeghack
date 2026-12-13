"use client";
// Text animations for the pitch. Timings follow one set of rules: the main move takes 500 to 800ms,
// arrivals ease out, letters stagger about 30ms apart and words about 130ms. Only transform, opacity
// and filter move. Screen readers get each string once, and reduced motion shows the final state.
import { motion, useReducedMotion } from "motion/react";
import { createElement, useEffect, useState } from "react";

export const OUT = [0.16, 1, 0.3, 1] as const; // things arriving
export const IN_OUT = [0.65, 0, 0.35, 1] as const; // things travelling

/** Mask rise: each letter comes up through its own line and straightens out. */
export function MaskRise({ text, as = "h2", className, delay = 0 }: { text: string; as?: "h1" | "h2" | "p"; className?: string; delay?: number }) {
  const reduce = useReducedMotion();
  let n = 0;
  return createElement(as, { className, "aria-label": text },
    text.split(" ").map((word, w) => (
      <span key={w} aria-hidden className="inline-block overflow-hidden pb-[0.14em] align-bottom whitespace-nowrap">
        {[...word].map((ch, j) => {
          const i = n++;
          return (
            <motion.span key={j} className="inline-block origin-bottom-left"
              initial={reduce ? false : { y: "110%", rotate: 9 }} animate={{ y: "0%", rotate: 0 }}
              transition={{ duration: 0.62, ease: OUT, delay: delay + i * 0.03 }}>{ch}</motion.span>
          );
        })}
        {w < text.split(" ").length - 1 && " "}
      </span>
    )));
}

/** Word stagger: words fall into place out of a blur, one after another. */
export function WordStagger({ text, className, delay = 0 }: { text: string; className?: string; delay?: number }) {
  const reduce = useReducedMotion();
  return (
    <p className={className} aria-label={text}>
      {text.split(" ").map((word, i) => (
        <motion.span key={i} aria-hidden className="inline-block whitespace-pre"
          initial={reduce ? false : { opacity: 0, y: -18, filter: "blur(8px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 0.52, ease: OUT, delay: delay + i * 0.13 }}>{word}{" "}</motion.span>
      ))}
    </p>
  );
}

/** Odometer: every digit rolls to its place, the right-hand columns spinning further and landing later. */
export function Odometer({ value, prefix = "", suffix = "", delay = 0 }: { value: number; prefix?: string; suffix?: string; delay?: number }) {
  const reduce = useReducedMotion();
  const [go, setGo] = useState(Boolean(reduce));
  useEffect(() => {
    if (reduce) return;
    const t = setTimeout(() => setGo(true), 30 + delay * 1000);
    return () => clearTimeout(t);
  }, [reduce, delay]);
  const text = value.toLocaleString("en-US");
  let column = 0;
  return (
    <span aria-label={`${prefix}${text}${suffix}`} className="inline-flex tabular-nums">
      <span aria-hidden>{prefix}</span>
      {[...text].map((ch, i) => {
        if (!/\d/.test(ch)) return <span key={i} aria-hidden>{ch}</span>;
        const c = column++;
        const turns = c + 1; // further right, more full turns
        const target = turns * 10 + Number(ch);
        return (
          <span key={i} aria-hidden className="relative inline-block h-[1em] overflow-hidden leading-none [mask-image:linear-gradient(transparent,#000_22%,#000_78%,transparent)]">
            <span className="invisible">{ch}</span>
            <span className="absolute inset-x-0 top-0 flex flex-col items-center"
              style={{
                transform: `translateY(-${go ? target : 0}em)`,
                transition: reduce ? "none" : `transform ${800 + c * 70}ms cubic-bezier(0.16, 1, 0.3, 1)`,
              }}>
              {Array.from({ length: (turns + 1) * 10 }, (_, k) => <span key={k} className="h-[1em] leading-none">{k % 10}</span>)}
            </span>
          </span>
        );
      })}
      <span aria-hidden>{suffix}</span>
    </span>
  );
}

/** Strike and replace: a line through the old figure, which shrinks away while the new one rises in gold. */
export function StrikeReplace({ from, to, delay = 0.3, className }: { from: string; to: string; delay?: number; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <span className={`relative inline-flex items-end gap-3 ${className ?? ""}`} aria-label={`${to}, down from ${from}`}>
      <motion.span aria-hidden className="relative inline-block origin-bottom-left text-[var(--muted-ink)]"
        initial={reduce ? false : { y: 0, scale: 1, opacity: 1 }} animate={{ y: "-0.15em", scale: 0.55, opacity: 0.45 }}
        transition={{ duration: 0.45, ease: OUT, delay: delay + 0.4 }}>
        {from}
        <motion.span className="absolute top-1/2 -right-1 -left-1 h-[0.09em] origin-left -rotate-3 rounded-full bg-[var(--miss)]"
          initial={reduce ? false : { scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.35, ease: IN_OUT, delay }} />
      </motion.span>
      <motion.span aria-hidden className="gold-text relative inline-block"
        initial={reduce ? false : { y: "0.5em", opacity: 0, filter: "blur(10px)" }} animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
        transition={{ duration: 0.45, ease: OUT, delay: delay + 0.55 }}>
        {to}
      </motion.span>
    </span>
  );
}
