"use client";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { QuietHours } from "@/components/quiet-hours";
import { PRIMARY, Problem, Screen, Sources } from "@/components/ui";
import { api, count, dateTime, sendInterest, setStage, type OwnerPitch } from "@/lib/backend";

const Card = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <section className="mt-4 rounded-[1.25rem] bg-surface p-6 shadow-[0_20px_60px_-24px_rgba(4,38,32,0.45)]">
    <h2 className="mono mb-4 text-xs uppercase tracking-wide text-accent">{label}</h2>
    {children}
  </section>
);

const FIELD = "h-14 w-full rounded-2xl border border-line bg-surface px-4 text-base placeholder:text-muted focus:border-ink focus:outline-none";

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
      <p className="mono text-xs text-muted">Bilt, for {pitch.name}</p>
      <h1 className="mb-6 mt-4 text-[2.1rem] leading-[1.12] text-accent">{pitch.headline}</h1>

      {pitch.reputation && (
        <Card label="What your customers say">
          <p className="flex items-baseline gap-3">
            <span className="font-display text-6xl tabular-nums text-accent">{pitch.reputation.rating.toFixed(1)}</span>
            <span className="text-muted">stars from {pitch.reputation.reviewCount.toLocaleString("en-US")} Google reviews</span>
          </p>
          {pitch.reputation.quote && <blockquote className="mt-5 border-l-2 border-accent pl-4">“{pitch.reputation.quote}”</blockquote>}
        </Card>
      )}

      {pitch.homesNearby !== undefined && (
        <Card label="Who lives near you">
          <p className="flex items-baseline gap-3">
            <span className="font-display text-6xl tabular-nums text-accent">{count(pitch.homesNearby)}</span>
            <span className="text-muted">homes within a 5 minute walk of your door</span>
          </p>
          <p className="mt-3 text-sm text-muted">Counted from New York City property records.</p>
        </Card>
      )}

      {pitch.quiet && <Card label="When you have room"><QuietHours quiet={pitch.quiet} /></Card>}

      {pitch.neighbors.length > 0 && (
        <Card label="Already on Bilt near you">
          <ul className="space-y-3">
            {pitch.neighbors.map((n) => (
              <li key={n.name} className="flex items-baseline justify-between gap-4">
                <span className="min-w-0"><span className="block truncate text-lg">{n.name}</span><span className="text-sm text-muted">{n.category}</span></span>
                <span className="shrink-0 text-sm text-muted">{n.walkMinutes} min walk</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <section className="mt-4 rounded-[1.25rem] bg-surface p-6 shadow-[0_20px_60px_-24px_rgba(4,38,32,0.45)]">
        {done ? (
          <div role="status">
            <h2 className="text-3xl text-accent">Thank you.</h2>
            <p className="mt-2 text-muted">Your Bilt rep has your details and will be in touch.</p>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <h2 className="text-3xl text-accent">Want to hear more?</h2>
            <p className="pb-2 text-muted">Bilt is a rewards programme for people who live nearby. Members earn points when they eat with you.</p>
            <input className={FIELD} placeholder="Your name" aria-label="Your name" autoComplete="name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <input className={FIELD} placeholder="Phone number" aria-label="Phone number" type="tel" inputMode="tel" autoComplete="tel" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            {formError && <p role="alert" className="text-sm font-medium text-bad">{formError}</p>}
            <button type="submit" disabled={sent === "sending"} className={PRIMARY}>I’m interested</button>
          </form>
        )}
      </section>

      <div className="mt-10">
        <Sources checks={pitch.checks.filter((c) => c.part !== "bilt")} note={pitch.gatheredAt && `Gathered ${dateTime(pitch.gatheredAt)} from public sources. Homes nearby are from city property records, and are not a count of Bilt members. The headline was written by AI from these facts.`} />
      </div>
    </Screen>
  );
}
