"use client";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { QuietHours } from "@/components/quiet-hours";
import { CTA, Problem, Screen, Sources } from "@/components/ui";
import { api, count, dateTime, sendInterest, setStage, type OwnerPitch } from "@/lib/backend";

const Card = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <section className="py-7">
    <h2 className="label label-rule mb-5">{label}</h2>
    {children}
  </section>
);

const FIELD = "h-14 w-full rounded-xl border-2 border-sheet bg-sheet px-4 text-base text-ink placeholder:text-muted focus:border-mark focus:outline-none focus:ring-4 focus:ring-mark/60";

export default function OwnerPage() {
  const id = useParams<{ id: string }>().id;
  const [state, setState] = useState<{ pitch: OwnerPitch | null; error: string }>({ pitch: null, error: "" });
  const [form, setForm] = useState({ name: "", phone: "" });
  const [sent, setSent] = useState<"" | "sending" | "done">("");
  const [formError, setFormError] = useState("");

  // Opening the page tells the rep's phone the owner has it.
  useEffect(() => {
    let live = true;
    api<OwnerPitch>(`/pitch/${id}`).then((pitch) => live && setState({ pitch, error: "" }), (e: Error) => live && setState({ pitch: null, error: e.message }));
    setStage(id, "opened").catch(() => {}); // if this fails, the load above fails too and says why
    return () => { live = false; };
  }, [id]);

  const { pitch, error } = state;
  if (error) return <Screen><Problem title="This page could not be loaded.">{error}</Problem></Screen>;
  if (!pitch) return <Screen><p className="text-muted">Loading…</p></Screen>;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    setSent("sending");
    sendInterest(id, form.name, form.phone).then(() => setSent("done"), (err: Error) => { setSent(""); setFormError(err.message); });
  };
  const done = sent === "done" || pitch.interested;

  return (
    <Screen>
      <p className="label label-rule mt-2">Bilt, for {pitch.name}</p>
      <h1 className="mb-6 mt-5 text-[2.3rem] font-extrabold leading-[1.06]">{pitch.headline}</h1>

      {pitch.reputation && (
        <Card label="What your customers say">
          <p className="flex items-baseline gap-4">
            <span className="hl font-display text-[5rem] font-black leading-[0.9] tracking-tight">{pitch.reputation.rating.toFixed(1)}</span>
            <span className="text-muted">stars from {pitch.reputation.reviewCount.toLocaleString("en-US")} Google reviews</span>
          </p>
          {pitch.reputation.quote && <blockquote className="mt-6 border-l-4 border-mark pl-4 font-display text-lg italic leading-snug">“{pitch.reputation.quote}”</blockquote>}
        </Card>
      )}

      {pitch.homesNearby !== undefined && (
        <Card label="Who lives near you">
          <p className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
            <span className="hl font-display text-[4.5rem] font-black leading-[0.9] tracking-tight">{count(pitch.homesNearby)}</span>
            <span className="text-muted">homes within a 5 minute walk of your door</span>
          </p>
          <p className="mt-3 text-sm text-muted">Counted from New York City property records.</p>
        </Card>
      )}

      {pitch.quiet && <Card label="When you have room"><QuietHours quiet={pitch.quiet} /></Card>}

      {pitch.neighbors.length > 0 && (
        <Card label="Already on Bilt near you">
          <ul className="space-y-4">
            {pitch.neighbors.map((n) => (
              <li key={n.name} className="flex items-baseline gap-3">
                <span className="min-w-0"><span className="block truncate font-display text-lg font-semibold">{n.name}</span><span className="text-sm text-muted">{n.category}</span></span>
                <span aria-hidden className="leader" />
                <span className="shrink-0 font-mono text-xs text-ink">{n.walkMinutes} min walk</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <section className="on-ink -mx-2 mt-3 rounded-2xl bg-ink p-5 text-sheet shadow-[5px_5px_0_0_var(--color-mark)]">
        {done ? (
          <div role="status" className="py-4 text-center">
            <h2 className="stamp text-3xl text-mark">Thank you.</h2>
            <p className="mt-5 text-sheet/85">Your Bilt rep has your details and will be in touch.</p>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <h2 className="text-[2rem] font-extrabold leading-tight">Want to hear more?</h2>
            <p className="pb-2 text-sheet/85">Bilt is a rewards programme for people who live nearby. Members earn points when they eat with you.</p>
            <input className={FIELD} placeholder="Your name" aria-label="Your name" autoComplete="name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <input className={FIELD} placeholder="Phone number" aria-label="Phone number" type="tel" inputMode="tel" autoComplete="tel" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            {formError && <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm font-medium text-bad">{formError}</p>}
            <button type="submit" disabled={sent === "sending"} className={CTA}>I’m interested</button>
          </form>
        )}
      </section>

      <div className="mt-10">
        <Sources checks={pitch.checks.filter((c) => c.part !== "bilt")} note={pitch.gatheredAt && `Gathered ${dateTime(pitch.gatheredAt)} from public sources. Homes nearby are from city property records, and are not a count of Bilt members. The headline was written by AI from these facts.`} />
      </div>
    </Screen>
  );
}
