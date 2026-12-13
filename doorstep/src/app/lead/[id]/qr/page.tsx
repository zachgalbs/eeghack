"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { Problem, QUIET, Screen } from "@/components/ui";
import { api, setStage, useLive, type LeadDetail } from "@/lib/backend";

/**
 * The address the owner's phone should open. "localhost" means nothing to another device, so on
 * this computer the code points at its address on the local network instead.
 */
function usePitchUrl(id: string) {
  const [state, setState] = useState<{ url: string; error: string }>({ url: "", error: "" });
  useEffect(() => {
    const { protocol, hostname, port, origin } = window.location;
    const local = hostname === "localhost" || hostname === "127.0.0.1";
    const base = !local ? Promise.resolve(origin) : api<{ lan: string | null }>("/health").then(({ lan }) => {
      if (!lan) throw new Error("This computer has no network address, so a phone cannot reach it.");
      return `${protocol}//${lan}:${port}`;
    });
    base.then((b) => setState({ url: `${b}/for/${id}`, error: "" }), (e: Error) => setState({ url: "", error: e.message }));
  }, [id]);
  return state;
}

export default function QrPage() {
  const id = useParams<{ id: string }>().id;
  const { data: lead, error } = useLive<LeadDetail>(`/leads/${id}`, 2000);
  const { url, error: urlError } = usePitchUrl(id);
  const [stageError, setStageError] = useState("");
  useEffect(() => { setStage(id, "shown").catch((e: Error) => setStageError(e.message)); }, [id]);

  const problem = error || stageError || urlError;
  const line =
    lead?.status === "interested" && lead.contact ? <>Interested: <span className="text-ink">{lead.contact.name}, <a className="underline underline-offset-4" href={`tel:${lead.contact.phone}`}>{lead.contact.phone}</a></span></>
    : lead?.status === "opened" ? "Opened on their phone"
    : "Waiting for a scan";

  return (
    <Screen className="items-center text-center">
      <h1 className="mt-6 text-3xl">{lead?.name ?? " "}</h1>
      <div className="flex flex-1 flex-col items-center justify-center py-8">
        {problem ? <Problem title="The QR code cannot be shown.">{problem}</Problem> : url && (
          <>
            <QRCodeSVG value={url} size={260} marginSize={3} fgColor="#1f2123" bgColor="#ffffff" className="rounded-2xl" level="M" title={`Pitch page for ${lead?.name ?? "this restaurant"}`} />
            <p className="mt-8 flex items-center gap-2 text-lg text-muted" role="status">
              <span aria-hidden className={`size-2.5 rounded-full ${lead?.status === "interested" ? "bg-ink" : lead?.status === "opened" ? "bg-accent" : "bg-line pulse"}`} />
              <span>{line}</span>
            </p>
            <p className="mt-3 break-all font-mono text-xs text-muted">{url}</p>
          </>
        )}
      </div>
      <Link href={`/venue/${id}`} className={QUIET}>Done</Link>
    </Screen>
  );
}
