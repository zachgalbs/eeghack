import { dateTime, type OwnerContact, type OwnerListing } from "@/lib/backend";

const LINK = "underline decoration-2 underline-offset-4";
const FIELD: Record<keyof OwnerListing, string> = { name: "Name", address: "Address", category: "Category", phone: "Phone", website: "Website", hours: "Hours", booking: "Booking", ordering: "Ordering" };

/** What the owner left on the pitch page: who they are, what they corrected, and whether they went on to Bilt's portal. */
export function OwnerDetails({ contact: c }: { contact: OwnerContact }) {
  return (
    <section className="card">
      <h2 className="chip mb-3 bg-accent-soft text-accent">{c.listing ? "Details confirmed" : "Interested"}</h2>
      <p className="text-lg font-semibold">{c.name}{c.role && <span className="font-normal text-muted"> · {c.role}</span>}</p>
      <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
        <a className={LINK} href={`tel:${c.phone}`}>{c.phone}</a>
        {c.email && <a className={`${LINK} break-all`} href={`mailto:${c.email}`}>{c.email}</a>}
      </p>
      {(c.cardSystem || c.locations) && (
        <p className="mt-3 text-sm">
          {[c.cardSystem && `Card system: ${c.cardSystem}`, c.locations && `${c.locations} location${c.locations === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}
        </p>
      )}
      {c.corrections && (
        c.corrections.length ? (
          <div className="mt-4">
            <h3 className="label">The owner corrected</h3>
            <ul className="mt-2 space-y-2 text-sm">
              {c.corrections.map((x) => (
                <li key={x.field}>
                  <span className="font-medium">{FIELD[x.field]}:</span> <span className="whitespace-pre-line">{x.theirs || "removed"}</span>
                  <span className="block whitespace-pre-line text-muted">We had: {x.ours || "nothing"}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : <p className="mt-3 text-sm text-muted">The owner changed nothing in what we found.</p>
      )}
      {c.listing && (
        <p className="mt-4 border-t border-line pt-3 text-sm">
          {c.portalOpenedAt
            ? <>Opened Bilt’s portal {dateTime(c.portalOpenedAt)}. <span className="text-muted">Whether they applied is for Bilt to say.</span></>
            : "Has not opened Bilt’s portal yet."}
        </p>
      )}
      {c.consent && <p className="mt-2 text-xs text-muted">Agreed {dateTime(c.consent.at)}: “{c.consent.text}”</p>}
    </section>
  );
}
