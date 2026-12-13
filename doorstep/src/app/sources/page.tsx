"use client";
import { Back, Problem, Screen } from "@/components/ui";
import { count, dateTime, useLive, type Leads, type ServiceStatus, type Status } from "@/lib/backend";

function Row({ title, state, children }: { title: string; state: "ok" | "bad" | "idle"; children: React.ReactNode }) {
  return (
    <li className="flex gap-3.5 border-t-[1.5px] border-dashed border-line py-4">
      <span aria-hidden className={`mt-[9px] flex size-3 shrink-0 items-center justify-center rounded-full text-[8px] font-bold leading-none text-white ${state === "ok" ? "mark-dot" : state === "bad" ? "bg-bad" : "hollow-dot"}`}>{state === "bad" ? "!" : ""}</span>
      <span><span className="block font-display text-xl font-bold leading-snug">{title}</span><span className="text-sm text-muted">{children}</span></span>
    </li>
  );
}

function Service({ title, use, s }: { title: string; use: string; s: ServiceStatus }) {
  const bad = !s.configured || s.lastCall?.ok === false;
  return (
    <Row title={title} state={bad ? "bad" : s.lastCall ? "ok" : "idle"}>
      {use}.{" "}
      {!s.configured ? <span className="font-medium text-bad">Not connected: {s.missing}.</span>
        : !s.lastCall ? "Connected; not called since the backend started."
        : s.lastCall.ok ? `Last call worked, ${dateTime(s.lastCall.at)}.`
        : <span className="font-medium text-bad">Last call failed, {dateTime(s.lastCall.at)}: {s.lastCall.error}</span>}
    </Row>
  );
}

export default function SourcesPage() {
  const { data: status, error } = useLive<Status>("/status", 5000);
  const live = useLive<Leads>("/leads", 5000).data?.liveCheck;
  return (
    <Screen>
      <Back href="/" label="Map" />
      <h1 className="mb-6 text-[2.6rem] font-extrabold leading-[1.02]">Sources</h1>
      {error ? <Problem title="The sources could not be checked.">{error}</Problem> : !status ? <p className="text-muted">Checking…</p> : (
        <ul className="border-b-[1.5px] border-dashed border-line">
          <Row title="Restaurants" state="ok">{status.venueList.source}. {status.venueList.count} found on {dateTime(status.venueList.fetchedAt)}.</Row>
          <Row title="Who is on Bilt" state="ok">{status.biltStatus.source}, checked {dateTime(status.biltStatus.checkedAt)}.</Row>
          {live && (
            <Row title="Live Bilt check" state={live.error ? "bad" : live.checked === live.total ? "ok" : "idle"}>
              The {live.total} highest-scoring restaurants are looked up on Bilt before you see them, and any other when you research it. {live.checked} of {live.total} checked.
              {live.removed.length > 0 && ` Removed because Bilt already lists them: ${live.removed.join(", ")}.`}
              {live.error && <span className="font-medium text-bad"> Could not be checked: {live.failed.join(", ")} ({live.error}).</span>}
            </Row>
          )}
 {status.city ? (
            <>
              <Row title="Homes nearby" state="ok">New York City property records (PLUTO). Homes in buildings centred within {status.city.homesRadiusMeters} m of the door, about a 5 minute walk. All {count(status.city.matched.homes)} restaurants, read {dateTime(status.city.fetchedAt)}. These are homes, not Bilt members.</Row>
              <Row title="Health inspections" state="ok">New York City health department. Matched by address and name to {status.city.matched.health} of {status.city.venues} restaurants; the rest have no record under a matching name (delis and markets are inspected by the state).</Row>
              <Row title="Liquor licences" state="ok">New York State Liquor Authority. {status.city.matched.liquor} of {status.city.venues} restaurants hold a licence to serve on the premises under a matching name.</Row>
            </>
          ) : <Row title="Public records" state="bad"><span className="font-medium text-bad">Not built. Run `npm run data:city`.</span></Row>}
          <Service title="String" use="Reviews, busy hours and menus, read when you research a restaurant" s={status.services.string} />
          <Service title="Bilt Member MCP" use="A live Bilt lookup with each piece of research" s={status.services.biltMcp} />
          <Service title="Claude" use="Writes the talking points from the research" s={status.services.claude} />
        </ul>
      )}
      {status && (
        <section className="mt-8">
          <h2 className="label label-rule">What has come back</h2>
          <ul className="mt-2 text-sm">
            {([
              ["Rating and review count", status.coverage.rating, status.coverage.venues],
              ["Phone number", status.coverage.phone, status.coverage.venues],
              ["Website", status.coverage.website, status.coverage.venues],
              ["Reviews read", status.coverage.reviews, status.coverage.researched],
              ["Busy hours", status.coverage.busyHours, status.coverage.researched],
              ["Menu with prices", status.coverage.menu, status.coverage.researched],
              ["Ordering or booking system named", status.coverage.systems, status.coverage.researched],
              ["…one that is a Bilt partner", status.coverage.biltPartnerSystem, status.coverage.researched],
            ] as const).map(([label, have, of]) => (
              <li key={label} className="flex items-baseline gap-3 py-2"><span>{label}</span><span aria-hidden className="leader" /><span className="shrink-0 font-mono text-xs text-ink">{have} of {of}</span></li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">The first three are out of every restaurant found; the rest are out of the {status.coverage.researched} researched so far.</p>
        </section>
      )}
      <p className="mt-6 text-sm text-muted">The priority is a rule of thumb, not a prediction, and has not been checked against sign-ups. Each restaurant scores up to 30 for homes within a five-minute walk (15,000 or more earns all 30), 30 for strong reviews, 20 for a state liquor licence, 10 for a sit-down category and 10 for a way to follow up. 85 points and up is high priority, 65 and up is medium, and the rest is low.</p>
    </Screen>
  );
}
