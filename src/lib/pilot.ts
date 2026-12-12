"use client";
import { useCallback, useEffect, useState } from "react";
import { STAGES, type Order, type Pilot, type Stage } from "./stages";


/** Shared pilot state, polled so the rep's screen and both phones stay in step. */
export function usePilot(id: string) {
  const [pilot, setPilot] = useState<Pilot | null>(null);
  useEffect(() => {
    let live = true;
    const tick = () =>
      fetch(`/api/pilot/${id}`, { cache: "no-store" })
        .then((r) => r.json())
        .then((p: Pilot) => live && setPilot((old) => (old && JSON.stringify(old) === JSON.stringify(p) ? old : p)))
        .catch(() => {});
    tick();
    const t = setInterval(tick, 1200);
    return () => { live = false; clearInterval(t); };
  }, [id]);
  const advance = useCallback(
    async (stage: Stage, order?: Order) => {
      const res = await fetch(`/api/pilot/${id}`, { method: "POST", body: JSON.stringify({ stage, order }) });
      setPilot(await res.json());
    },
    [id],
  );
  const reset = useCallback(async () => {
    const res = await fetch(`/api/pilot/${id}`, { method: "DELETE" });
    setPilot(await res.json());
  }, [id]);
  return { pilot, advance, reset, reached: (s: Stage) => !!pilot && STAGES.indexOf(pilot.stage) >= STAGES.indexOf(s) };
}
