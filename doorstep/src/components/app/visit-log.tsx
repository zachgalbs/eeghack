"use client";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { ago, logVisit, useVisits, type VisitObjection, type VisitOutcome } from "@/lib/backend";
import { OBJECTION_LABEL, OBJECTIONS, OUTCOME_LABEL, OUTCOMES } from "@/lib/field";
import { Reveal, SPRING } from "./shared";

const CHIP = "rounded-full border px-3 py-1.5 text-sm transition-colors";

/** One-tap log of what happened on this visit, with the objections raised. Saved on the backend. */
export function VisitLog({ venueId, name, className = "" }: { venueId: string; name: string; className?: string }) {
  const [outcome, setOutcome] = useState<VisitOutcome | null>(null);
  const [objections, setObjections] = useState<VisitObjection[]>([]);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(0);
  const { data, error: loadError } = useVisits(venueId, saved);
  const toggle = (o: VisitObjection) => setObjections((xs) => (xs.includes(o) ? xs.filter((x) => x !== o) : [...xs, o]));

  const save = async () => {
    if (!outcome) return;
    setSaving(true);
    setError("");
    try {
      await logVisit(venueId, { outcome, objections, note });
      setOutcome(null);
      setObjections([]);
      setNote("");
      setSaved((n) => n + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Reveal className={`rounded-[2.5rem] bg-[var(--surface)] p-8 ${className}`}>
      <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr]">
        <div>
          <h2 className="text-2xl">Log this visit</h2>
          <p className="mt-1 text-sm text-[var(--muted-ink)]">What happened at {name}? It goes on your pipeline.</p>
          <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Outcome">
            {OUTCOMES.map((o) => (
              <button key={o.id} type="button" aria-pressed={outcome === o.id} onClick={() => setOutcome(o.id)}
                className={`${CHIP} ${outcome === o.id ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]" : "border-[var(--line)] hover:bg-[var(--wash)]"}`}>{o.label}</button>
            ))}
          </div>
          <p className="mt-5 text-sm font-medium">Objections raised</p>
          <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Objections raised">
            {OBJECTIONS.map((o) => (
              <button key={o.id} type="button" aria-pressed={objections.includes(o.id)} onClick={() => toggle(o.id)}
                className={`${CHIP} ${objections.includes(o.id) ? "border-[var(--teal)] bg-[var(--teal-light)]" : "border-[var(--line)] hover:bg-[var(--wash)]"}`}>{o.label}</button>
            ))}
          </div>
          <label className="mt-5 block text-sm font-medium" htmlFor="visit-note">Note (optional)</label>
          <textarea id="visit-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} placeholder="Who you spoke to, when to come back"
            className="mt-2 w-full rounded-2xl border border-[var(--line)] p-3 text-sm" />
          {error && <p role="alert" className="mt-2 text-sm font-medium text-[var(--miss)]">Not saved. {error}</p>}
          <button type="button" onClick={save} disabled={!outcome || saving} className="mt-4 w-full rounded-full bg-[var(--ink)] py-3 text-[var(--paper)] disabled:opacity-40">
            {saving ? "Saving…" : outcome ? "Save visit" : "Pick what happened first"}
          </button>
        </div>
        <div>
          <h3 className="text-lg">Earlier visits</h3>
          {loadError ? <p role="alert" className="mt-2 text-sm font-medium text-[var(--miss)]">Visits not loading. {loadError}</p>
            : !data ? <p className="mt-2 text-sm text-[var(--muted-ink)]">Loading…</p>
            : !data.visits.length ? <p className="mt-2 text-sm text-[var(--muted-ink)]">None yet. This is the first.</p>
            : (
              <ol className="mt-2 divide-y divide-[var(--line)]">
                <AnimatePresence initial={false}>
                  {data.visits.map((v) => (
                    <motion.li key={v.id} layout initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} transition={SPRING} className="py-3">
                      <p className="flex justify-between gap-3"><span className="font-medium">{OUTCOME_LABEL[v.outcome]}</span><span className="shrink-0 text-xs text-[var(--muted-ink)]">{ago(v.at)}</span></p>
                      {v.objections.length > 0 && <p className="text-sm text-[var(--muted-ink)]">Objections: {v.objections.map((o) => OBJECTION_LABEL[o]).join(", ")}</p>}
                      {v.note && <p className="mt-1 text-sm">{v.note}</p>}
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ol>
            )}
        </div>
      </div>
    </Reveal>
  );
}
