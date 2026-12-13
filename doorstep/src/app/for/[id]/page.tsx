"use client";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { QuietHours } from "@/components/quiet-hours";
import { Handoff } from "@/components/handoff";
import { Problem, Screen, Sources } from "@/components/ui";
import { api, count, dateTime, setStage, type OwnerPitch } from "@/lib/backend";

const LINK = "underline decoration-line decoration-2 underline-offset-4";

const Card = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <section className="py-7">
    <h2 className="label label-rule mb-5">{label}</h2>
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

      <Card label="How Bilt works for a restaurant">
        <ul className="space-y-3">
          <li>Bilt is a rewards programme for people who live nearby. Members earn points when they eat with you. Its programme for restaurants is called Neighborhood OS.</li>
          <li>You apply on Bilt’s own site. Bilt’s team reviews what you send and gets in touch before anything goes live.</li>
          <li>Bilt’s <a className={LINK} href="https://www.bilt.com/terms/OS-merchant-terms" target="_blank" rel="noreferrer">merchant terms</a> say the rewards members earn are funded by Bilt, and that you can cancel at any time by written notice, with no refund for the rest of that month.</li>
          <li>Bilt sets the price. It shows sample pricing for one venue on <a className={LINK} href="https://business.bilt.com/dining" target="_blank" rel="noreferrer">its own site</a>; this page does not quote it.</li>
          {pitch.biltSystems.map((x) => (
            <li key={x.provider}><span className="hl">You use {x.provider}.</span> {x.bilt === "partner" ? "Bilt has announced it as a partner." : "Bilt lists it among the systems it connects to."}</li>
          ))}
          {pitch.biltSystems.length > 0 && <li className="text-sm text-muted">Bilt says these connections arrive in phases from 2027.</li>}
        </ul>
      </Card>

      <Handoff id={id} pitch={pitch} />

      <div className="mt-10">
        <Sources checks={pitch.checks.filter((c) => c.part !== "bilt")} note={pitch.gatheredAt && `Gathered ${dateTime(pitch.gatheredAt)} from public sources. Homes nearby are from city property records, and are not a count of Bilt members. The headline was written by AI from these facts.`} />
      </div>
    </Screen>
  );
}
