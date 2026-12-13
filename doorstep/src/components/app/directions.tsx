import { appleMaps, googleMaps } from "@/lib/directions";
import type { Spot } from "@/lib/data";

const LINK = "inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface)] px-4 py-2 text-sm whitespace-nowrap hover:bg-[var(--wash)]";

/** Walking directions to a restaurant in Apple Maps or Google Maps. */
export function Directions({ spot, className = "" }: { spot: Spot; className?: string }) {
  return (
    <div className={`flex gap-2 ${className}`} role="group" aria-label={`Walking directions to ${spot.name}`}>
      <a href={appleMaps(spot)} target="_blank" rel="noreferrer" className={LINK}>Apple Maps <span aria-hidden>↗</span></a>
      <a href={googleMaps(spot)} target="_blank" rel="noreferrer" className={LINK}>Google Maps <span aria-hidden>↗</span></a>
    </div>
  );
}
