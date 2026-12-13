"use client";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { QuietHours } from "@/components/quiet-hours";
import { Handoff } from "@/components/handoff";
import { Problem, Screen, Sources } from "@/components/ui";
import { api, count, dateTime, setStage, type OwnerPitch } from "@/lib/backend";

const LINK = "underline decoration-faint decoration-1 underline-offset-4";

const Card = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <section className="card mt-3">
    <h2 className="label mb-3">{label}</h2>
    {children}
  </section>
);

export default function OwnerPage() {
  const id = useParams<{ id: string }>().id;
  const [state, setState] = useState<{ pitch: OwnerPitch | null; error: string }>({ pitch: null, error: "" });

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

  return (
    <Screen>
      <p className="label mt-2 px-1">Bilt, for {pitch.name}</p>
      <h1 className="mb-3 mt-2 px-1 text-[1.75rem] leading-tight">{pitch.headline}</h1>

      {pitch.reputation && (
        <Card label="What your customers say">
          <p className="flex items-baseline gap-4">
            <span className="text-5xl font-bold leading-none tracking-tight">{pitch.reputation.rating.toFixed(1)}</span>
            <span className="text-muted">stars from {pitch.reputation.reviewCount.toLocaleString("en-US")} Google reviews</span>
          </p>
          {pitch.reputation.quote && <blockquote className="mt-6 rounded-2xl bg-wash p-4 text-base leading-snug">“{pitch.reputation.quote}”</blockquote>}
        </Card>
      )}

      {pitch.homesNearby !== undefined && (
        <Card label="Who lives near you">
          <p className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
            <span className="text-5xl font-bold leading-none tracking-tight">{count(pitch.homesNearby)}</span>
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
                <span className="min-w-0"><span className="block truncate text-base font-semibold">{n.name}</span><span className="text-sm text-muted">{n.category}</span></span>
                <span aria-hidden className="leader" />
                <span className="shrink-0 text-xs font-medium tabular-nums text-ink">{n.walkMinutes} min walk</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card label="How Bilt works for a restaurant">
        <ul className="space-y-3">
          <li>Bilt is a rewards programme for people who live nearby. Members earn points when they eat with you. Its programme for restaurants is called Neighborhood OS.</li>
          <li>You apply on Bilt’s own site. Bilt’s team reviews what you send and gets in touch before anything goes live.</li>
          <li>Bilt’s <a className={LINK} href="https://www.bilt.com/terms/OS-merchant-terms" target="_blank" rel="noreferrer">merchant terms</a> say the rewards members earn are funded by Bilt, and that you can cancel at any time by written notice, with no refund for the rest of that month.</li>
          <li>Bilt sets the price. It shows sample pricing for one venue on <a className={LINK} href="https://business.bilt.com/dining" target="_blank" rel="noreferrer">its own site</a>; this page does not quote it.</li>
          {pitch.biltSystems.map((x) => (
            <li key={x.provider}><span className="font-semibold">You use {x.provider}.</span> {x.bilt === "partner" ? "Bilt has announced it as a partner." : "Bilt lists it among the systems it connects to."}</li>
          ))}
          {pitch.biltSystems.length > 0 && <li className="text-sm text-muted">Bilt says these connections arrive in phases from 2027.</li>}
        </ul>
      </Card>

      <div className="mt-3"><Handoff id={id} pitch={pitch} /></div>

      <div className="mt-4 px-1">
        <Sources checks={pitch.checks.filter((c) => c.part !== "bilt")} note={pitch.gatheredAt && `Gathered ${dateTime(pitch.gatheredAt)} from public sources. Homes nearby are from city property records, and are not a count of Bilt members. The headline was written by AI from these facts.`} />
      </div>
    </Screen>
  );
}
