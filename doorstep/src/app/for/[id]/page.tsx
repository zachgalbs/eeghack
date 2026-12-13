"use client";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { OwnerDeck } from "@/components/owner-deck";
import { Problem, Screen } from "@/components/ui";
import { api, setStage, type OwnerPitch } from "@/lib/backend";

export default function OwnerPage() {
  const id = useParams<{ id: string }>().id;
  const [state, setState] = useState<{ pitch: OwnerPitch | null; error: string }>({ pitch: null, error: "" });

  // Opening the page tells the rep's phone the owner has it.
  useEffect(() => {
    let live = true;
    api<OwnerPitch>(`/pitch/${id}`).then((pitch) => live && setState({ pitch, error: "" }), (e: Error) => live && setState({ pitch: null, error: e.message }));
    setStage(id, "opened").catch(() => {}); // if this fails, the load above fails too and says why
    return () => { live = false; };
  }, [id]);

  const { pitch, error } = state;
  if (error) return <Screen><Problem title="This page could not be loaded.">{error}</Problem></Screen>;
  if (!pitch) return <Screen><p className="text-muted">Loading…</p></Screen>;

  return <OwnerDeck id={id} pitch={pitch} />;
}
