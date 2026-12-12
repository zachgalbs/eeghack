"use client";
import { AnimatePresence, motion } from "motion/react";
import { useParams } from "next/navigation";
import { useState } from "react";
import ReceiptPrinter from "@/components/kokonutui/receipt-printer";
import SlideToConfirm from "@/components/kokonutui/slide-to-confirm";
import { Roll, SPRING } from "@/components/app/shared";
import { getSpot } from "@/lib/data";
import { usePilot } from "@/lib/pilot";

const MENU = [
  { name: "House plate", price: 16 },
  { name: "Small bite", price: 7.5 },
  { name: "Cold drink", price: 4 },
];

export default function OrderPage() {
  const id = useParams<{ id: string }>().id;
  const spot = getSpot(id);
  const { pilot, advance, reached } = usePilot(id);
  const [qty, setQty] = useState<Record<string, number>>({ "House plate": 1 });
  const items = MENU.filter((m) => qty[m.name]).map((m) => ({ ...m, quantity: qty[m.name] }));
  const total = items.reduce((t, i) => t + i.price * i.quantity, 0);
  const add = (n: string, d: number) => setQty((q) => ({ ...q, [n]: Math.min(9, Math.max(0, (q[n] ?? 0) + d)) }));

  if (!spot) return <p className="p-6">This counter code doesn’t match a restaurant.</p>;
  const paid = pilot?.order;

  // Stand-in for Bilt Checkout (staging).
  const pay = async () => {
    await new Promise((r) => setTimeout(r, 1200));
    await advance("ordered", { items, total });
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col bg-white ">
      <header className="border-b border-[var(--line)] p-6 text-center">
        <h1 className="text-3xl">{spot.name}</h1>
        <p className="text-sm text-[var(--muted-ink)]">Sample menu, not this restaurant’s · checkout is simulated</p>
      </header>
      {!pilot ? <p className="p-6">Loading menu…</p> : !reached("accepted") ? (
        <p className="p-6">This counter isn’t live yet. The owner needs to accept the pilot first.</p>
      ) : paid ? (
        <motion.div initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={SPRING} className="p-6">
          <h2 className="mb-3 text-center text-2xl text-[var(--teal)]">Order paid</h2>
          <ReceiptPrinter merchant={spot.name} order="#D-001" date="Today · demo order" items={paid.items} tax={0} />
        </motion.div>
      ) : (
        <>
          <ul className="px-6">
            {MENU.map((m, i) => (
              <motion.li key={m.name} initial={{ opacity: 0, x: 60 }} animate={{ opacity: 1, x: 0 }} transition={{ ...SPRING, delay: 0.2 + i * 0.09 }} className="flex items-center justify-between border-b py-4">
                <span><span className="block ">{m.name}</span><span className="text-sm text-slate-600">${m.price.toFixed(2)}</span></span>
                <span className="flex items-center gap-3">
                  <motion.button whileTap={{ scale: 0.8 }} onClick={() => add(m.name, -1)} disabled={!qty[m.name]} aria-label={`Remove one ${m.name}`} className="size-11 rounded-full bg-[var(--wash)] text-xl font-bold disabled:opacity-40">−</motion.button>
                  <span className="relative block h-7 w-5 overflow-hidden text-center text-lg font-black">
                    <AnimatePresence initial={false} mode="popLayout">
                      <motion.span key={qty[m.name] ?? 0} initial={{ y: 24 }} animate={{ y: 0 }} exit={{ y: -24 }} className="block">{qty[m.name] ?? 0}</motion.span>
                    </AnimatePresence>
                  </span>
                  <motion.button whileTap={{ scale: 0.8 }} onClick={() => add(m.name, 1)} aria-label={`Add one ${m.name}`} className="size-11 rounded-full bg-[var(--ink)] text-xl font-bold text-white">+</motion.button>
                </span>
              </motion.li>
            ))}
          </ul>
          <div className="mt-auto p-6">
            <p className="mb-4 flex items-baseline justify-between font-bold"><span>Total</span><span className="text-4xl"><Roll value={Math.floor(total)} prefix="$" />.{total.toFixed(2).split(".")[1]}</span></p>
            <SlideToConfirm label={total ? `Slide to pay $${total.toFixed(2)}` : "Add something first"} disabled={!total} onConfirm={pay} resetAfter={null} className="w-full" />
          </div>
        </>
      )}
    </div>
  );
}
