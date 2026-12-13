"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { OnRecord } from "@/components/facts";
import { ResearchTrace } from "@/components/research-trace";
import { Back, PRIMARY, Problem, QUIET, Screen } from "@/components/ui";
import { resetPitch, startResearch, useLive, type LeadDetail } from "@/lib/backend";

export default function LeadPage() {
  const id = useParams<{ id: string }>().id;
  // Polled every second, so each call shows up as it starts and as it comes back.
  const { data: lead, error, refresh } = useLive<LeadDetail>(`/leads/${id}`, 1000);
  const [actionError, setActionError] = useState("");
  const run = (action: () => Promise<unknown>) => { setActionError(""); action().then(refresh, (e: Error) => setActionError(e.message)); };
  const research = (again = false) => run(() => startResearch(id, again));

  if (error) return <Screen><Back href="/leads" label="Leads" /><Problem title="This restaurant could not be loaded.">{error}</Problem></Screen>;
  if (!lead) return <Screen><p className="text-muted">Loading…</p></Screen>;

  const { status, research: r } = lead;
  const pitchable = status === "ready" || status === "shown" || status === "opened" || status === "interested";

  return (
    <Screen>
      <Back href="/leads" label="Leads" />
      <h1 className="text-4xl">{lead.name}</h1>
      <p className="mt-2 text-muted">{lead.category} · {lead.address}</p>

      <div className="mt-8 space-y-4 empty:hidden">
        {lead.contact && (
          <p className="rounded-2xl bg-accent-soft p-4">
            <span className="block text-sm text-accent">Interested</span>
            <span className="text-lg">{lead.contact.name} · <a className="underline underline-offset-4" href={`tel:${lead.contact.phone}`}>{lead.contact.phone}</a></span>
          </p>
        )}
        {status === "failed" && <Problem title="Research failed.">{r.error}</Problem>}
        {status === "thin" && <Problem title="Not enough to pitch from."><ul className="space-y-1">{lead.missing.map((m) => <li key={m}>{m}</li>)}</ul></Problem>}
        {r.bilt?.found && <Problem title={`Bilt already lists ${r.bilt.name ?? "this restaurant"}.`}>Found live on Bilt just now. It may be another branch; check before you pitch.</Problem>}
      </div>

      <div className="mt-8 empty:hidden"><OnRecord lead={lead} /></div>

      <div className="mt-8"><ResearchTrace research={r} neighbors={lead.neighbors} /></div>

      <div className="mt-auto pt-10">
        {status === "new" && <button type="button" onClick={() => research()} className={PRIMARY}>Research</button>}
        {(status === "failed" || status === "thin") && <button type="button" onClick={() => research(true)} className={PRIMARY}>Try again</button>}
        {pitchable && (
          <>
            <Link href={`/lead/${id}/qr`} className={PRIMARY}>Show QR code</Link>
            <p className="mt-4 flex justify-center gap-6">
              <button type="button" onClick={() => research(true)} className={QUIET}>Research again</button>
              {status !== "ready" && <button type="button" onClick={() => run(() => resetPitch(id))} className={QUIET}>Reset pitch</button>}
            </p>
          </>
        )}
        {actionError && <p role="alert" className="mt-4 text-sm font-medium text-bad">{actionError}</p>}
      </div>
    </Screen>
  );
}
