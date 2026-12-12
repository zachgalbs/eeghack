// Shared by the server route and the client hook, so no "use client" here.
export const STAGES = ["pitched", "opened", "accepted", "ordered", "graduated"] as const;
export type Stage = (typeof STAGES)[number];
export interface Order { items: { name: string; quantity: number; price: number }[]; total: number }
export interface Pilot { stage: Stage; order?: Order }
