"use client";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { SPRING, TopBar } from "@/components/app/shared";
import { getSpot } from "@/lib/data";
import { usePilot } from "@/lib/pilot";

export default function Graduate() {
  const id = useParams<{ id: string }>().id;
  const spot = getSpot(id);
  const { pilot, advance, reached } = usePilot(id);
  if (!spot) return <><TopBar links={[{ href: "/classic", label: "Map" }]} /><p className="p-6">No restaurant with that ID.</p></>;
  const fields = [
    ["Restaurant", spot.name],
    ["Address", spot.address],
    ["Cuisine", spot.cuisine],
    ["Google rating", spot.rating != null ? `${spot.rating} ★ (${(spot.reviews ?? 0).toLocaleString()} reviews)` : "Not listed"],
    ["Pilot terms", "Accepted (draft)"],
    ["First member order", pilot?.order ? `$${pilot.order.total.toFixed(2)}, paid through Bilt Checkout (staging)` : "None yet"],
  ];
  const sent = reached("graduated");

  return (
    <>
      <TopBar links={[{ href: `/pitch/${id}`, label: "Back to pitch" }]} />
      <main className="mx-auto w-full max-w-2xl flex-1 overflow-x-clip px-4 py-8">
        <h1 className="text-center text-3xl sm:text-4xl">Hand {spot.name} to onboarding</h1>
        {!pilot ? <p className="mt-6">Loading pilot…</p> : !reached("accepted") ? (
          <p className="mt-6">The owner hasn’t accepted the pilot yet. <Link className="font-bold underline" href={`/pitch/${id}`}>Show them the QR</Link>.</p>
        ) : (
          <>
            <p className="mt-2 text-center text-[var(--muted-ink)]">Filled in from the visit. There is no Bilt onboarding API to send this to, so this only records the handoff here.</p>
            <motion.dl animate={sent ? { scale: 0.94, rotate: -1.5 } : { scale: 1, rotate: 0 }} transition={SPRING} className="relative mt-6 rounded-[2.5rem] bg-[var(--surface)] p-8">
              {fields.map(([k, v], i) => (
                <motion.div key={k} initial={{ opacity: 0, x: i % 2 ? 120 : -120, y: -20, rotate: i % 2 ? 5 : -5 }} animate={{ opacity: 1, x: 0, y: 0, rotate: 0 }} transition={{ ...SPRING, delay: 0.25 + i * 0.1 }}
                  className="flex justify-between gap-4 border-b py-3 last:border-0">
                  <dt className="text-[var(--muted-ink)]">{k}</dt><dd className="text-right">{v}</dd>
                </motion.div>
              ))}
              <AnimatePresence>
                {sent && (
                  <motion.div aria-hidden initial={{ scale: 3, opacity: 0, rotate: -30 }} animate={{ scale: 1, opacity: 1, rotate: -12 }} transition={{ type: "spring", stiffness: 500, damping: 22 }}
                    className="absolute -bottom-5 right-4 rounded-xl border-[6px] border-[var(--earns)] bg-[var(--surface)]/90 px-5 py-2 text-3xl text-[var(--earns)]">Sent</motion.div>
                )}
              </AnimatePresence>
            </motion.dl>
            <p role="status" className="sr-only">{sent ? "Marked as handed off. Nothing was sent to Bilt." : ""}</p>
            {sent ? (
              <Link href="/classic" className="mt-6 block rounded-full bg-[var(--ink)] py-4 text-center text-[var(--paper)]">Next restaurant</Link>
            ) : (
              <motion.button whileTap={{ scale: 0.97 }} onClick={() => advance("graduated")} className="mt-6 w-full rounded-full bg-[var(--ink)] py-4 text-[var(--paper)]">Mark as handed off (nothing is sent to Bilt)</motion.button>
            )}
          </>
        )}
      </main>
    </>
  );
}
