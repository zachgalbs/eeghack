// Published figures the owner's pitch quotes, each with its source. From Kate's owner pitch
// (branch kate-storeowner-view), where they were checked by web search on 12 December 2026.
// Change these when Bilt's numbers change.
export type Cite = readonly [label: string, url: string];

/** Bilt's monthly subscription for a restaurant. */
export const PRICING = { monthly: 495, source: ["Bilt pricing", "https://dining.bilt.com/"] as Cite } as const;
/** Food is about a third of each sales dollar. */
export const COSTS = { foodShare: 0.33, source: ["National Restaurant Association", "https://restaurant.org/research-and-media/research/restaurant-economic-insights/analysis-commentary/restaurants-remain-resilient-despite-challenging-business-conditions/"] as Cite } as const;

/** A month of extra guests, after their food and Bilt's subscription. Before any per-order fee and extra staff time. */
export function payoff(check: number, guestsPerWeek: number) {
  const perGuest = check * (1 - COSTS.foodShare);
  return {
    left: Math.round((guestsPerWeek * perGuest * 52) / 12 - PRICING.monthly),
    /** Extra guests a week at which the month comes out even. */
    breakEven: Math.ceil((PRICING.monthly * 12) / 52 / perGuest),
  };
}
