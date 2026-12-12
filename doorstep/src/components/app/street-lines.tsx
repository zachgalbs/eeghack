"use client";
import { motion, useScroll, useTransform } from "motion/react";

/** Faint tilted street grid behind hero copy, drifting slowly as you scroll. */
export function StreetLines() {
  const { scrollY } = useScroll();
  const y = useTransform(scrollY, [0, 800], [0, 160]);
  return (
    <motion.div aria-hidden style={{ y, maskImage: "radial-gradient(70% 70% at 50% 45%, #000 30%, transparent 100%)" }} className="pointer-events-none absolute inset-0 -z-10">
      <svg className="size-full" viewBox="0 0 800 500" preserveAspectRatio="xMidYMid slice">
        <g transform="rotate(28 400 250)" stroke="var(--teal-soft)" fill="none" opacity="0.6">
          {Array.from({ length: 22 }, (_, i) => (
            <motion.path key={`h${i}`} d={`M -200 ${i * 34 - 100} H 1000`} strokeWidth={i % 5 === 0 ? 7 : 2.5} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 2.4, delay: i * 0.04, ease: "easeOut" }} />
          ))}
          {Array.from({ length: 20 }, (_, i) => (
            <motion.path key={`v${i}`} d={`M ${i * 62 - 180} -200 V 700`} strokeWidth={i % 4 === 0 ? 7 : 2.5} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 2.4, delay: 0.3 + i * 0.04, ease: "easeOut" }} />
          ))}
        </g>
      </svg>
    </motion.div>
  );
}
