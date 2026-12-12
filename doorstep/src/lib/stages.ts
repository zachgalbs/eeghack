// Shared by the screens and the backend's pilot API.
export const STAGES = ["pitched", "opened", "accepted", "ordered", "graduated"] as const;
export type Stage = (typeof STAGES)[number];
export interface Order {
  items: { name: string; quantity: number; price: number }[];
  total: number;
  /** Always Bilt Checkout (staging). There is no stand-in payment. */
  payment: "bilt_checkout_staging";
  /** The Bilt Checkout session that took the payment. */
  reference: string;
}
export interface Pilot { stage: Stage; order?: Order }
