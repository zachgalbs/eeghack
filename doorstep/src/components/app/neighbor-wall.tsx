"use client";
import { motion } from "motion/react";
import { minutesBetween, neighbours, STATUS, type Spot } from "@/lib/data";
import { EASE, StatusChip } from "./shared";

/** The three closest places on Bilt, dealt in like cards. */
export function NeighborWall({ spot }: { spot: Spot }) {
  return (
    <section className="mx-auto w-full max-w-5xl px-5">
      <h2 className="text-center text-4xl sm:text-6xl">Already on your block.</h2>
      <ul className="mt-6 grid gap-3 sm:mt-10 sm:grid-cols-3 sm:gap-5">
        {neighbours(spot).map((n, i) => (
          <motion.li key={n.id} initial={{ opacity: 0, y: 160, rotate: [-9, 4, 9][i], filter: "brightness(0.5)" }} animate={{ opacity: 1, y: 0, rotate: 0, filter: "brightness(1)" }}
            transition={{ delay: 0.2 + i * 0.18, duration: 1.3, ease: EASE }} whileHover={{ scale: 1.03, rotate: -1 }}
            className="relative flex h-40 flex-col justify-between overflow-hidden rounded-[2rem] p-4 sm:h-[24rem] sm:rounded-[2.5rem] sm:p-6"
            style={{ background: `color-mix(in srgb, ${STATUS[n.status].color} 16%, white)` }}>
            <span aria-hidden className="poster absolute -right-2 -bottom-6 text-[8rem] leading-none opacity-90 sm:-right-4 sm:-bottom-10 sm:text-[15rem]" style={{ color: STATUS[n.status].color }}>
              {n.name.replace(/^The /, "")[0]}
            </span>
            <span className="relative self-start"><StatusChip status={n.status} /></span>
            <div className="relative max-w-[75%] rounded-2xl bg-[var(--surface)]/90 p-3 sm:max-w-none sm:rounded-3xl sm:p-4">
              <p className="display text-lg sm:text-2xl">{n.name}</p>
              <p className="mono mt-1 text-xs text-[var(--muted-ink)]">{n.cuisine} / {minutesBetween(n, spot)} min</p>
            </div>
          </motion.li>
        ))}
      </ul>
    </section>
  );
}
