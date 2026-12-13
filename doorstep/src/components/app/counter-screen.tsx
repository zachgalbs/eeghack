"use client";
import { AnimatePresence, motion } from "motion/react";
import type { Order } from "@/lib/stages";
import { EASE, Roll, SPRING } from "./shared";

export const FEE = 0.08; // assumed rate, not a Bilt quote

/** What the store owner sees at the counter: the order arriving and what they keep. */
export function CounterScreen({ name, order, scanning, example }: { name: string; order?: Order; scanning?: boolean; example?: boolean }) {
  const total = order?.total ?? 0;
  const state = order ? "paid" : scanning ? "scanning" : "waiting";
  return (
    <div className="w-full overflow-hidden tabular-nums rounded-[2.25rem] border border-[var(--line)] bg-[var(--surface)] shadow-[0_30px_70px_-35px_rgba(31,33,35,0.35)]">
      <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] px-6 py-4">
        <div>
          <p className="font-medium">{name}</p>
          <p className="text-xs text-[var(--muted-ink)]">Counter{example ? " · example, using items from your menu" : ""}</p>
        </div>
        <span className="flex items-center gap-2 rounded-full bg-[var(--wash)] px-3 py-1.5 text-xs">
          <motion.span aria-hidden className="size-2 rounded-full bg-[var(--teal)]" animate={{ opacity: [1, 0.25, 1] }} transition={{ duration: 1.8, repeat: Infinity }} />
          Live
        </span>
      </div>

      <div className="grid grid-cols-3 divide-x divide-[var(--line)] border-b border-[var(--line)]">
        {([["Member sales", total], ["Fee (8%, assumed)", total * FEE], ["You keep", total * (1 - FEE)]] as const).map(([label, v], i) => (
          <div key={label} className="px-4 py-4 sm:px-6">
            <p className="text-xs text-[var(--muted-ink)]">{label}</p>
            <p className={`mt-1 text-xl sm:text-3xl ${i === 2 ? "text-[var(--teal)]" : ""}`}><Roll value={v} prefix="$" decimals={2} /></p>
          </div>
        ))}
      </div>

      <div className="relative h-72 bg-[var(--wash)]" aria-live="polite">
        <AnimatePresence mode="wait">
          {state === "paid" ? (
            <motion.div key="paid" className="absolute inset-0 overflow-hidden px-6 pt-5" exit={{ opacity: 0 }}>
              <motion.div initial={{ y: "-105%" }} animate={{ y: 0 }} transition={{ duration: 1.5, ease: EASE }} className="rounded-3xl bg-[var(--surface)] p-5 shadow-[0_14px_30px_-18px_rgba(31,33,35,0.4)]">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-lg">New order</p>
                  <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ ...SPRING, delay: 0.7 }} className="rounded-full bg-[var(--teal)] px-3 py-1 text-xs font-medium text-black">Paid</motion.span>
                </div>
                <p className="text-xs text-[var(--muted-ink)]">Bilt member · at your counter</p>
                <ul className="mt-3 max-h-24 overflow-y-auto border-t border-dashed border-[var(--line)]">
                  {order!.items.map((it, i) => (
                    <motion.li key={it.name} initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.5 + i * 0.12, duration: 0.8, ease: EASE }} className="flex justify-between pt-2 text-sm">
                      <span>{it.quantity} × {it.name}</span><span>${(it.price * it.quantity).toFixed(2)}</span>
                    </motion.li>
                  ))}
                </ul>
                <p className="mt-3 flex justify-between border-t border-dashed border-[var(--line)] pt-3 font-medium"><span>Total</span><span>${total.toFixed(2)}</span></p>
              </motion.div>
            </motion.div>
          ) : (
            <motion.div key={state} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }} transition={{ duration: 0.5 }} className="absolute inset-0 grid place-content-center justify-items-center text-center">
              <div className="relative grid size-20 place-items-center">
                {[0, 1].map((i) => (
                  <motion.span key={i} aria-hidden className="absolute inset-0 rounded-full border border-[var(--teal)]" animate={{ scale: [0.6, 1.5], opacity: [0.8, 0] }} transition={{ duration: scanning ? 1.1 : 2.6, delay: i * (scanning ? 0.55 : 1.3), repeat: Infinity, ease: "easeOut" }} />
                ))}
                <span className="size-4 rounded-full bg-[var(--teal)]" />
              </div>
              <p className="mt-4 text-lg">{scanning ? "A member is scanning" : "Ready for a member"}</p>
              <p className="text-sm text-[var(--muted-ink)]">{scanning ? "Their order will appear here." : "Keep your QR code by the register."}</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
