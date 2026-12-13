"use client";
import { useState } from "react";
import { hourLabel, type OwnerPitch } from "@/lib/backend";

/**
 * Typical busyness by hour, with the slowest three hours in the accent colour. One series, so no
 * legend: the sentence underneath names the highlighted stretch, and tapping a bar reads its value.
 */
export function QuietHours({ quiet }: { quiet: NonNullable<OwnerPitch["quiet"]> }) {
  const { hours, window } = quiet;
  const [picked, setPicked] = useState<number | null>(null);
  const days = window.days.toLowerCase();
  const inWindow = (h: number) => h >= window.startHour && h < window.endHour;
  const shown = hours.find((h) => h.hour === picked);
  const ticks = hours.filter((h) => h.hour % 3 === 0);

  return (
    <figure>
      <div className="flex h-32 items-end gap-[2px]" onPointerLeave={() => setPicked(null)}>
        {hours.map((h) => (
          <button
            key={h.hour}
            type="button"
            aria-label={`${hourLabel(h.hour)} on ${days}: ${h.pct}% of your busiest hour`}
            onPointerEnter={() => setPicked(h.hour)}
            onFocus={() => setPicked(h.hour)}
            onBlur={() => setPicked(null)}
            onClick={() => setPicked(h.hour)}
            className="flex h-full min-w-0 flex-1 items-end"
          >
            <span
              className={`block w-full rounded-t-[3px] transition-opacity ${inWindow(h.hour) ? "bar-hi" : "bg-bar"} ${picked !== null && picked !== h.hour ? "opacity-50" : ""}`}
              style={{ height: `${Math.max(h.pct, 3)}%` }}
            />
          </button>
        ))}
      </div>
      <div className="relative mt-1 h-4 border-t border-line text-[11px] tabular-nums text-muted" aria-hidden>
        {ticks.map((t) => (
          <span key={t.hour} className="absolute top-1 -translate-x-1/2" style={{ left: `${((hours.indexOf(t) + 0.5) / hours.length) * 100}%` }}>{hourLabel(t.hour)}</span>
        ))}
      </div>
      <figcaption className="mt-4 min-h-12 text-lg leading-snug" aria-live="polite">
        {shown
          ? <>{hourLabel(shown.hour)} on {days}: <span className="text-muted">{shown.pct}% as busy as your busiest hour.</span></>
          : <>Your slowest three hours: <span className="font-semibold">{days}, {hourLabel(window.startHour)} to {hourLabel(window.endHour)}</span>.</>}
      </figcaption>
    </figure>
  );
}
