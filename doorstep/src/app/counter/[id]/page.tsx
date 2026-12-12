"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CounterScreen } from "@/components/app/counter-screen";
import { Reveal, TopBar } from "@/components/app/shared";
import { getSpot } from "@/lib/data";
import { usePilot } from "@/lib/pilot";

export default function Counter() {
  const id = useParams<{ id: string }>().id;
  const spot = getSpot(id);
  const { pilot, reached } = usePilot(id);
  return (
    <>
      <TopBar />
      <main className="mx-auto grid w-full max-w-2xl flex-1 content-center px-4 py-8">
        {!spot ? <p>No restaurant with that ID.</p> : !pilot ? <p>Loading counter…</p> : !reached("accepted") ? (
          <p className="text-center">The counter opens once the pilot is accepted. <Link href={`/report/${id}`} className="underline">Read the pilot</Link>.</p>
        ) : (
          <Reveal><h1 className="sr-only">{spot.name} counter</h1><CounterScreen name={spot.name} order={pilot.order} /></Reveal>
        )}
      </main>
    </>
  );
}
