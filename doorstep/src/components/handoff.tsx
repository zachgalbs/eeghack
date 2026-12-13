"use client";
import { useState } from "react";
import { CTA } from "@/components/ui";
import { host, openedPortal, sendInterest, type OwnerListing, type OwnerPitch } from "@/lib/backend";

const FIELD = "w-full rounded-xl border-2 border-sheet bg-sheet px-4 text-base text-ink placeholder:text-muted focus:border-mark focus:outline-none focus:ring-4 focus:ring-mark/60";
const INPUT = `${FIELD} h-14`;
const CAPTION = "mb-1.5 block font-mono text-[11px] uppercase tracking-widest text-sheet/75";
const QUIET = "inline-flex min-h-11 items-center text-sm text-sheet/85 underline decoration-2 underline-offset-4";

const ROLES = ["Owner", "Co-owner", "General manager", "Manager"];
/** Never pre-selected: the card terminal cannot be seen from outside, so the owner says. */
const CARD_SYSTEMS = ["Not sure", "Toast", "Clover", "Square", "MICROS", "Aloha", "Verifone", "Shift4", "Adyen"];
const OTHER = "Other";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className={CAPTION}>{label}</span>{children}</label>;
}

/** A list to pick from, with "Other" opening a box to type in. */
function Choice({ label, options, value, onChange }: { label: string; options: string[]; value: string; onChange: (v: string) => void }) {
  const [other, setOther] = useState(false);
  return (
    <>
      <Field label={label}>
        <select className={INPUT} required value={other ? OTHER : value} onChange={(e) => { const v = e.target.value; setOther(v === OTHER); onChange(v === OTHER ? "" : v); }}>
          <option value="" disabled>Choose…</option>
          {options.map((o) => <option key={o}>{o}</option>)}
          <option>{OTHER}</option>
        </select>
      </Field>
      {other && <input className={INPUT} aria-label={`${label}, in your words`} placeholder="Tell us which" required value={value} onChange={(e) => onChange(e.target.value)} />}
    </>
  );
}

/**
 * The owner's three steps: confirm what we found, say who they are, then go to Bilt's own portal
 * to apply. Their details are saved for the rep. Nothing is sent to Bilt from here, and nothing
 * here asks for tax, ownership or bank details: those are Bilt's to collect.
 */
export function Handoff({ id, pitch }: { id: string; pitch: OwnerPitch }) {
  const [step, setStep] = useState<1 | 2 | 3>(pitch.interested ? 3 : 1);
  const [restaurant, setRestaurant] = useState<OwnerListing>(pitch.listing);
  const [you, setYou] = useState({ name: "", role: "", phone: "", email: "", cardSystem: "", locations: "1", consent: false });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const place = (field: keyof OwnerListing) => ({ value: restaurant[field], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setRestaurant({ ...restaurant, [field]: e.target.value }) });
  const mine = (field: "name" | "phone" | "email" | "locations") => ({ value: you[field], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setYou({ ...you, [field]: e.target.value }) });

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSending(true);
    sendInterest(id, { restaurant, ...you, locations: Number(you.locations) })
      .then(() => setStep(3), (err: Error) => setError(err.message))
      .finally(() => setSending(false));
  };

  const canShare = typeof navigator !== "undefined" && "share" in navigator;
  const shareText = `Apply to join Bilt for ${restaurant.name}: ${pitch.portalUrl}`;

  return (
    <section className="on-ink -mx-2 mt-3 rounded-2xl bg-ink p-5 text-sheet shadow-[5px_5px_0_0_var(--color-mark)]">
      {step < 3 && <p className="mb-3 font-mono text-[11px] uppercase tracking-widest text-mark">Step {step} of 3</p>}

      {step === 1 && (
        <form onSubmit={(e) => { e.preventDefault(); setStep(2); }} className="space-y-4">
          <h2 className="text-[2rem] font-extrabold leading-tight">Is this your restaurant?</h2>
          <p className="text-sheet/85">This is what we found from public sources. Fix anything that is wrong, and leave blank anything you do not use.</p>
          <Field label="Name"><input className={INPUT} required autoComplete="organization" {...place("name")} /></Field>
          <Field label="Address"><input className={INPUT} autoComplete="street-address" {...place("address")} /></Field>
          <Field label="Kind of place"><input className={INPUT} {...place("category")} /></Field>
          <Field label="Restaurant phone"><input className={INPUT} type="tel" inputMode="tel" {...place("phone")} /></Field>
          <Field label="Website"><input className={INPUT} inputMode="url" autoCapitalize="none" {...place("website")} /></Field>
          <Field label="Hours"><textarea className={`${FIELD} py-3 leading-relaxed`} rows={Math.max(3, restaurant.hours.split("\n").length)} {...place("hours")} /></Field>
          <Field label="Booking system"><input className={INPUT} placeholder="None found" {...place("booking")} /></Field>
          <Field label="Online ordering"><input className={INPUT} placeholder="None found" {...place("ordering")} /></Field>
          <button type="submit" className={CTA}>That’s right</button>
        </form>
      )}

      {step === 2 && (
        <form onSubmit={save} className="space-y-4">
          <h2 className="text-[2rem] font-extrabold leading-tight">And about you</h2>
          <p className="text-sheet/85">This goes to your Bilt rep, so they can follow up. It is not an application to Bilt.</p>
          <Field label="Your name"><input className={INPUT} required autoComplete="name" {...mine("name")} /></Field>
          <Choice label="Your role" options={ROLES} value={you.role} onChange={(role) => setYou({ ...you, role })} />
          <Field label="Mobile"><input className={INPUT} required type="tel" inputMode="tel" autoComplete="tel" {...mine("phone")} /></Field>
          <Field label="Email"><input className={INPUT} required type="email" inputMode="email" autoComplete="email" autoCapitalize="none" {...mine("email")} /></Field>
          <Choice label="Card system at the counter" options={CARD_SYSTEMS} value={you.cardSystem} onChange={(cardSystem) => setYou({ ...you, cardSystem })} />
          <Field label="Number of locations"><input className={INPUT} required type="number" inputMode="numeric" min={1} max={999} {...mine("locations")} /></Field>
          <label className="flex items-start gap-3 py-1 text-sheet/90">
            <input type="checkbox" required className="mt-0.5 size-6 shrink-0 accent-[var(--color-mark)]" checked={you.consent} onChange={(e) => setYou({ ...you, consent: e.target.checked })} />
            <span>{pitch.consentText}</span>
          </label>
          {error && <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm font-medium text-bad">{error}</p>}
          <button type="submit" disabled={sending} className={CTA}>Send to my Bilt rep</button>
          <button type="button" onClick={() => setStep(1)} className={QUIET}>Back to the restaurant’s details</button>
        </form>
      )}

      {step === 3 && (
        <div role="status" className="space-y-4">
          <h2 className="stamp text-2xl text-mark">Sent to your rep</h2>
          <p className="pt-2 text-sheet/85">Your Bilt rep has your details and will be in touch. Nothing has been sent to Bilt, and you have not applied yet.</p>
          <h3 className="pt-2 font-display text-2xl font-bold leading-tight">To join, apply on Bilt’s own site.</h3>
          <p className="text-sheet/85">Bilt asks for the business’s details itself, and its team reviews what you send before anything goes live. Only someone who can sign for the business should apply.</p>
          <a href={pitch.portalUrl} target="_blank" rel="noreferrer" onClick={() => openedPortal(id)} className={CTA}>Apply on Bilt’s site</a>
          <p className="break-all font-mono text-xs text-sheet/70">{host(pitch.portalUrl)}</p>
          <p className="flex flex-col items-start">
            {canShare
              ? <button type="button" className={QUIET} onClick={() => { navigator.share({ text: shareText }).catch(() => {}); }}>Send myself this link for later</button>
              : <a className={QUIET} href={`sms:?&body=${encodeURIComponent(shareText)}`}>Text myself this link for later</a>}
            {!pitch.interested && <button type="button" onClick={() => setStep(1)} className={QUIET}>Change my details</button>}
          </p>
        </div>
      )}
    </section>
  );
}
