import { SPOTS } from "./data";

// What the owner is told, checked by web search on 12 December 2026. Change these when Bilt's numbers change.
export const MEMBERS = { millions: 6, source: ["Bilt", "https://dining.bilt.com/alliance"] } as const;
export const RESTAURANTS = { count: 20000, source: ["The Points Guy", "https://thepointsguy.com/news/bilt-dining"] } as const;

/** Restaurants around StuyTown where members earn points, from the Bilt Member MCP snapshot in spots.json. */
export const NEARBY_JOINED: number | null = SPOTS.filter((s) => s.status === "earns").length || null;

/** New York restaurant groups that announced they were joining, November 2026. */
export const NYC_JOINED: [name: string, url: string][] = [
  ["Bungalow", "https://newsroom.biltrewards.com/BungalowHospitalityManagement-neighborhoodOS"],
  ["Altamarea (Marea)", "https://newsroom.biltrewards.com/AltamareaGroup-neighborhoodOS"],
  ["Unapologetic Foods (Dhamaka)", "https://newsroom.biltrewards.com/UnapologeticFoods-neighborhoodOS"],
  ["LDV (Scarpetta)", "https://newsroom.biltrewards.com/LDVHospitality-neighborhoodOS"],
  ["Empellón", "https://newsroom.biltrewards.com/Empellon-neighborhoodOS"],
  ["VCR (Little Maven)", "https://newsroom.biltrewards.com/VCRHospitalityGroup-neighborhoodOS"],
];

export const PRICING = { setup: 1500, waivedThrough: "December 31, 2026", monthly: 495, source: ["Bilt pricing", "https://dining.bilt.com/"] } as const;
