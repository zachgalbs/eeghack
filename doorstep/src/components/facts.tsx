import { count, host, monthYear, type CityFacts, type Lead } from "@/lib/backend";

/** A label and its value on one ruled line. The building block for every list of facts. */
export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-4 border-t border-dashed border-line py-3 text-sm first:border-0">
      <dt className="label w-24 shrink-0 pt-0.5">{label}</dt>
      <dd className="min-w-0 flex-1">{children}</dd>
    </div>
  );
}

/** Closed by default: the rest of what a call brought back, for whoever wants to check it. */
export function More({ label = "All data", children }: { label?: string; children: React.ReactNode }) {
  return (
    <details className="group mt-2">
      <summary className="inline-flex h-11 cursor-pointer list-none items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-ink underline decoration-line decoration-2 underline-offset-4 [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="group-open:hidden">+</span><span aria-hidden className="hidden group-open:inline">−</span>{label}
      </summary>
      <div className="space-y-5 pb-1 pt-2 text-sm">{children}</div>
    </details>
  );
}

/** One titled group inside `More`. */
export function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return <section><h3 className="label mb-1.5">{title}</h3>{children}</section>;
}

const LINK = "underline decoration-line decoration-2 underline-offset-4";

/**
 * What public records say about a restaurant, before any research is run: who lives near the door
 * (NYC property records), its health inspections (NYC health department) and its liquor licence
 * (NY State Liquor Authority). A record the city or state does not hold is left out, not guessed.
 */
export function OnRecord({ lead }: { lead: Pick<Lead, "city" | "phone" | "website"> }) {
  const { city, phone, website } = lead;
  if (!city && !phone && !website) return null;
  return (
    <section aria-label="On record">
      <h2 className="label label-rule mb-1 font-normal">On record</h2>
      <dl>
        {city && (
          <Row label="Nearby">
            <span className="hl font-medium">{count(city.homes.units)} homes</span> within a 5 min walk
            {city.homes.largest[0] && <span className="block text-muted">Largest: {city.homes.largest.map((b) => `${b.address} (${count(b.units)})`).join(", ")}</span>}
          </Row>
        )}
        {city?.health && <Row label="Health"><Health health={city.health} /></Row>}
        {city?.liquor && (
          <Row label="Alcohol">
            Licensed{city.liquor.since ? ` since ${monthYear(city.liquor.since)}` : ""}
            <span className="block text-muted">{city.liquor.type} licence, held by {city.liquor.holder}</span>
          </Row>
        )}
        {(phone || website) && (
          <Row label="Contact">
            <span className="flex flex-wrap gap-x-4 gap-y-1">
              {phone && <a className={LINK} href={`tel:${phone}`}>{phone}</a>}
              {website && <a className={`${LINK} truncate`} href={website} target="_blank" rel="noreferrer">{host(website)}</a>}
            </span>
          </Row>
        )}
      </dl>
    </section>
  );
}

function Health({ health }: { health: NonNullable<CityFacts["health"]> }) {
  const critical = health.criticalViolations;
  return (
    <>
      {health.grade ? <><span className="font-medium">Grade {health.grade}</span>{health.gradedOn ? `, ${monthYear(health.gradedOn)}` : ""}</> : "Not graded yet"}
      <span className="block text-muted">
        Last inspected {monthYear(health.lastInspectedOn)}: {critical ? `${critical} critical violation${critical === 1 ? "" : "s"}` : "no critical violations"}. First inspected {monthYear(health.firstInspectedOn)}.
      </span>
    </>
  );
}
