"use client";
import { animate, stagger } from "animejs";
import { Fragment, useEffect, useRef } from "react";

/** Mask rise: each letter comes up through its own line and straightens. */
export function Rise({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const letters = ref.current?.querySelectorAll("[data-letter]");
    if (!letters) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const run = animate(letters, {
      translateY: ["110%", "0%"],
      rotate: [9, 0],
      duration: reduce ? 0 : 620,
      delay: reduce ? 0 : stagger(28),
      ease: "cubicBezier(0.16, 1, 0.3, 1)",
    });
    return () => { run.pause(); };
  }, [text]);

  return (
    <h1 ref={ref} className={className} aria-label={text}>
      {text.split(" ").map((word, i) => (
        <Fragment key={i}>
          <span aria-hidden className="inline-block overflow-hidden whitespace-nowrap pb-[0.12em] align-bottom">
            {[...word].map((ch, j) => (
              <span key={j} data-letter className="inline-block origin-bottom-left motion-reduce:!transform-none" style={{ transform: "translateY(110%)" }}>{ch}</span>
            ))}
          </span>{" "}
        </Fragment>
      ))}
    </h1>
  );
}
