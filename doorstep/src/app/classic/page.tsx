"use client";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useState, ViewTransition } from "react";
import { DataSources } from "@/components/app/data-sources";
import { Directions } from "@/components/app/directions";
import { Rise } from "@/components/app/rise";
import { PILL, Reveal, Roll, SPRING, StatusChip, TopBar } from "@/components/app/shared";
import { StreetMap } from "@/components/app/street-map";
import { startResearch } from "@/lib/backend";
import { BILT_CHECKED_AT, RANKED, SPOTS, STATUS, getSpot, walkMinutes } from "@/lib/data";

// The map is for prospecting: only restaurants that are not on Bilt yet.
const LIST = RANKED.filter((s) => s.status === "missing");
const SHOWN = new Set(LIST.map((s) => s.id));

export default function Find() {
  const [selected, setSelected] = useState(LIST[0].id);
  const [scan, setScan] = useState(1);
  const list = LIST;
  const sel = getSpot(selected)!;

  return (
    <>
      <TopBar links={[{ href: "/pipeline", label: "Pipeline" }]} />
      <div className="px-4 pb-6 pt-8 text-center">
        <Rise text="Who should you visit next?" className="text-4xl sm:text-5xl" />
        <p className="mt-2 text-[var(--muted-ink)]"><Roll value={LIST.length} /> of <Roll value={SPOTS.length} /> restaurants around StuyTown aren’t on Bilt. Bilt status checked {new Date(BILT_CHECKED_AT).toLocaleDateString("en-US", { month: "long", day: "numeric" })}.</p>
      </div>

      <main className="mx-auto grid w-full max-w-6xl gap-4 px-4 pb-8 lg:h-[36rem] lg:grid-cols-[1fr_360px] lg:grid-rows-[minmax(0,1fr)]">
        <Reveal className="flex min-w-0 flex-col gap-3 lg:relative lg:block lg:min-h-0">
          <div className="relative h-[52vh] overflow-hidden rounded-[2.25rem] lg:absolute lg:inset-0 lg:h-auto">
            <StreetMap className="absolute inset-0 size-full" visible={SHOWN} selected={selected} onSelect={setSelected} scanKey={scan} />
            <motion.button whileTap={{ scale: 0.95 }} onClick={() => setScan((n) => n + 1)} className="absolute right-4 top-4 rounded-full bg-[var(--surface)] px-4 py-2 text-sm shadow-md">Scan again</motion.button>
          </div>
          <AnimatePresence mode="popLayout">
            <motion.div key={sel.id} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 20, opacity: 0 }} transition={SPRING}
              className="rounded-3xl bg-[var(--surface)] p-5 shadow-[0_20px_40px_-24px_rgba(31,33,35,0.35)] lg:absolute lg:left-4 lg:top-4 lg:w-80">
              <ViewTransition name={`spot-${sel.id}`} share="morph" default="none"><h2 className="text-2xl">{sel.name}</h2></ViewTransition>
              <p className="mt-1 text-sm text-[var(--muted-ink)]">{sel.cuisine} · {walkMinutes(sel)} min walk</p>
              {sel.rating != null && <p className="mt-1 text-sm text-[var(--muted-ink)]">{sel.rating} ★ from {(sel.reviews ?? 0).toLocaleString()} Google reviews</p>}
              <div className="mt-3"><StatusChip status={sel.status} /></div>
              <Link href={`/brief/${sel.id}`} className={`${PILL} mt-4 w-full border border-[var(--line)] bg-[var(--surface)]`}>Read the brief</Link>
              <Directions spot={sel} className="mt-2" />
              <>
                  {sel.reasons?.length ? <ul className="mt-3 space-y-1 text-sm">{sel.reasons.map((r) => <li key={r} className="flex gap-2"><span aria-hidden className="text-[var(--teal)]">+</span>{r}</li>)}</ul> : null}
                  <Link href={`/pitch/${sel.id}`} onClick={() => { startResearch(sel.id).catch(() => {}); /* the pitch page shows any failure */ }} className={`${PILL} mt-2 w-full bg-[var(--ink)] text-[var(--paper)]`}>Pitch this spot</Link>
              </>
            </motion.div>
          </AnimatePresence>
        </Reveal>

        <section className="rounded-[2.25rem] bg-[var(--surface)] p-2 lg:min-h-0 lg:overflow-y-auto" aria-label="Visit order">
          <h2 className="px-4 py-3 text-xl">Visit next</h2>
          <motion.ol layout>
            <AnimatePresence mode="popLayout">
              {list.map((s, i) => (
                <motion.li layout key={s.id} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ ...SPRING, delay: Math.min(i, 8) * 0.04 }}>
                  <button onClick={() => setSelected(s.id)} aria-pressed={s.id === selected} className="relative flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left">
                    {s.id === selected && <motion.span layoutId="row" className="absolute inset-0 rounded-2xl bg-[var(--wash)]" transition={SPRING} />}
                    <span className="relative w-5 text-sm text-[var(--muted-ink)]">{i + 1}</span>
                    <span className="relative min-w-0 flex-1">
                      <span className="block truncate">{s.name}</span>
                      <span className="block text-xs text-[var(--muted-ink)]">{walkMinutes(s)} min · {s.cuisine}</span>
                    </span>
                    <span aria-label={STATUS[s.status].label} role="img" className="relative size-2.5 rounded-full" style={{ background: STATUS[s.status].color }} />
                  </button>
                </motion.li>
              ))}
            </AnimatePresence>
          </motion.ol>
        </section>
      </main>
      <div className="mx-auto w-full max-w-6xl px-4 pb-10">
        <DataSources />
        <p className="mt-3 px-2 text-xs text-[var(--muted-ink)]">Walking times are measured along real streets (OpenStreetMap) from 1st Ave and E 14th St. That starting point is fixed; it is not your live location.</p>
      </div>
    </>
  );
}
