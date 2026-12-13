// Published figures the owner pitch quotes, each with its source. Checked by web search on
// 12 December 2026 (Kate's owner pitch). Change these when Bilt's numbers change.
export type Cite = readonly [label: string, url: string];

export const MEMBERS = { millions: 6, source: ["Bilt", "https://dining.bilt.com/alliance"] as Cite } as const;
export const RESTAURANTS = { count: 20000, source: ["The Points Guy", "https://thepointsguy.com/news/bilt-dining"] as Cite } as const;

/** Bilt's own figures for its dining partners; no sample size is published. */
export const PARTNERS = { checkLift: 18, tipRate: 22, fiveStars: 810, source: ["Bilt", "https://dining.bilt.com/"] as Cite } as const;
/** Average tip on Toast, July to September 2026. Card and digital tips only, so not measured the same way as Bilt's. */
export const TYPICAL_TIP = { quick: 15.7, full: 19.2, source: ["Toast", "https://pos.toasttab.com/blog/data/restaurant-tipping-trends"] as Cite } as const;
/** Food is about a third of each sales dollar. */
export const COSTS = { foodShare: 0.33, source: ["National Restaurant Association", "https://restaurant.org/research-and-media/research/restaurant-economic-insights/analysis-commentary/restaurants-remain-resilient-despite-challenging-business-conditions/"] as Cite } as const;

/** New York restaurant groups that announced they were joining, November 2026. */
export const NYC_JOINED: Cite[] = [
  ["Bungalow", "https://newsroom.biltrewards.com/BungalowHospitalityManagement-neighborhoodOS"],
  ["Altamarea (Marea)", "https://newsroom.biltrewards.com/AltamareaGroup-neighborhoodOS"],
  ["Unapologetic Foods (Dhamaka)", "https://newsroom.biltrewards.com/UnapologeticFoods-neighborhoodOS"],
  ["LDV (Scarpetta)", "https://newsroom.biltrewards.com/LDVHospitality-neighborhoodOS"],
  ["Empellón", "https://newsroom.biltrewards.com/Empellon-neighborhoodOS"],
  ["VCR (Little Maven)", "https://newsroom.biltrewards.com/VCRHospitalityGroup-neighborhoodOS"],
];

export const PRICING = { setup: 1500, waivedThrough: "December 31, 2026", monthly: 495, source: ["Bilt pricing", "https://dining.bilt.com/"] as Cite } as const;

/** A month of extra guests, after their food and Bilt's subscription. Before any per-order fee and extra staff time. */
export function payoff(check: number, guestsPerWeek: number) {
  const perGuest = check * (1 - COSTS.foodShare);
  return {
    sales: Math.round((guestsPerWeek * check * 52) / 12),
    left: Math.round((guestsPerWeek * perGuest * 52) / 12 - PRICING.monthly),
    breakEven: Math.ceil(PRICING.monthly / perGuest),
  };
}
