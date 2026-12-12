// Words and rules for the rep's visit log and pipeline. Shared by the pitch page and the pipeline page.
import type { VenueOverview, Visit, VisitObjection, VisitOutcome } from "./backend";

export const OUTCOMES: { id: VisitOutcome; label: string }[] = [
  { id: "pitched", label: "Showed the pitch" },
  { id: "follow_up", label: "Interested, come back" },
  { id: "not_in", label: "Owner not in" },
  { id: "not_interested", label: "Not interested" },
];
export const OUTCOME_LABEL = Object.fromEntries(OUTCOMES.map((o) => [o.id, o.label])) as Record<VisitOutcome, string>;

export const OBJECTIONS: { id: VisitObjection; label: string }[] = [
  { id: "cost", label: "Cost" },
  { id: "hardware", label: "New hardware" },
  { id: "discounting", label: "Having to discount" },
  { id: "member_demand", label: "Doubts members come here" },
  { id: "timing", label: "Bad time, too busy" },
  { id: "other", label: "Something else (see note)" },
];
export const OBJECTION_LABEL = Object.fromEntries(OBJECTIONS.map((o) => [o.id, o.label])) as Record<VisitObjection, string>;

export const STAGE_LABEL: Record<VenueOverview["stage"], string> = {
  pitched: "Pitched",
  opened: "Owner opened the report",
  accepted: "Pilot accepted",
  ordered: "First member order",
  graduated: "Handed to onboarding",
};

export type Next = { label: string; href: (id: string) => string; rank: number; urgent?: boolean };

/** What the rep should do next with a restaurant, from what has happened so far. Lower rank comes first. */
export function nextStep(v?: VenueOverview): Next {
  const last: Visit | undefined = v?.lastVisit;
  if (v?.started && v.stage === "graduated") return { label: "Done: with onboarding", href: (id) => `/graduate/${id}`, rank: 9 };
  if (v?.health?.state === "no_orders") return { label: "Help them get a first order", href: (id) => `/report/${id}`, rank: 0, urgent: true };
  if (v?.health?.state === "quiet") return { label: "Check in: no orders this week", href: (id) => `/report/${id}`, rank: 1, urgent: true };
  if (v?.health?.state === "active") return { label: "Hand off to onboarding", href: (id) => `/graduate/${id}`, rank: 2 };
  if (v?.started && v.stage === "opened") return { label: "Ask for the pilot", href: (id) => `/pitch/${id}`, rank: 3 };
  if (last?.outcome === "follow_up") return { label: "Go back, they're interested", href: (id) => `/brief/${id}`, rank: 4 };
  if (last?.outcome === "not_in") return { label: "Try again when quiet", href: (id) => `/brief/${id}`, rank: 6 };
  if (last?.outcome === "not_interested") return { label: "Parked", href: (id) => `/brief/${id}`, rank: 8 };
  if (last?.outcome === "pitched") return { label: "Follow up on the pitch", href: (id) => `/pitch/${id}`, rank: 5 };
  return { label: "First visit", href: (id) => `/brief/${id}`, rank: 7 };
}
