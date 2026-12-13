"use client";
import { AnimatePresence, motion } from "motion/react";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import ReceiptPrinter from "@/components/kokonutui/receipt-printer";
import SlideToConfirm from "@/components/kokonutui/slide-to-confirm";
import { Roll, SPRING } from "@/components/app/shared";
import { confirmOrder, placeOrder, useMenu } from "@/lib/backend";
import { getSpot } from "@/lib/data";
import { usePilot } from "@/lib/pilot";

const Problem = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div role="alert" className="m-6 rounded-2xl border border-[var(--miss)] p-4">
    <p className="font-medium text-[var(--miss)]">{title}</p>
    <p className="mt-1 text-sm">{children}</p>
  </div>
);

export default function OrderPage() {
  const id = useParams<{ id: string }>().id;
  const spot = getSpot(id);
  const { pilot, reached } = usePilot(id);
  const { data: menu, error: menuError } = useMenu(id);
  const [picked, setPicked] = useState<Record<string, number> | null>(null);
  const [error, setError] = useState("");
  // One of the first item by default, until the member changes anything.
  const qty = picked ?? (menu?.items.length ? { [menu.items[0].name]: 1 } : {});
  const items = (menu?.items ?? []).filter((m) => qty[m.name]).map((m) => ({ ...m, quantity: qty[m.name] }));
  const total = items.reduce((t, i) => t + i.price * i.quantity, 0);
  const add = (n: string, d: number) => setPicked({ ...qty, [n]: Math.min(9, Math.max(0, (qty[n] ?? 0) + d)) });

  // Back from Bilt Checkout: the server confirms the payment with Bilt before the order counts.
  useEffect(() => {
    const orderId = new URLSearchParams(window.location.search).get("order");
    if (!orderId) return;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout>;
    const check = () =>
      confirmOrder(orderId)
        .then((o) => {
          if (o.status === "OPEN" && ++tries < 10) timer = setTimeout(check, 2000);
          else if (o.status !== "COMPLETED") setError(`Bilt Checkout reports this payment as ${o.status}. The order was not recorded.`);
        })
        .catch((e: Error) => setError(`Could not confirm the payment with Bilt Checkout. ${e.message}`));
    check();
    return () => clearTimeout(timer);
  }, []);

  if (!spot) return <p className="p-6">This counter code doesn’t match a restaurant.</p>;
  const paid = pilot?.order;
  const canPay = menu?.checkout === "bilt_checkout_staging";

  // The server prices the order and returns the Bilt Checkout page to pay on.
  const pay = async () => {
    setError("");
    try {
      const res = await placeOrder(id, items.map(({ name, quantity }) => ({ name, quantity })));
      window.location.assign(res.checkoutUrl);
    } catch (e) {
      setError((e as Error).message);
      throw e;
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col bg-[var(--surface)] ">
      <header className="border-b border-[var(--line)] p-6 text-center">
        <h1 className="text-3xl">{spot.name}</h1>
        <p className="text-sm text-[var(--muted-ink)]">Member order · paid through Bilt Checkout (staging, test cards only)</p>
      </header>
      {menuError ? <Problem title="The menu could not be loaded.">{menuError}</Problem> : !pilot || !menu ? <p className="p-6">Loading menu…</p> : !reached("accepted") ? (
        <p className="p-6">This counter isn’t live yet. The owner needs to accept the pilot first.</p>
      ) : paid ? (
        <motion.div initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={SPRING} className="p-6">
          <h2 className="mb-3 text-center text-2xl text-[var(--teal)]">Order paid</h2>
          <ReceiptPrinter merchant={spot.name} order={`#${paid.reference.slice(-8)}`} date="Today · Bilt Checkout (staging)" items={paid.items} tax={0} />
        </motion.div>
      ) : !menu.items.length ? (
        <Problem title="There is no menu to order from.">{menu.problem} No stand-in menu is shown.</Problem>
      ) : (
        <>
          <ul className="px-6">
            {menu.items.map((m, i) => (
              <motion.li key={m.name} initial={{ opacity: 0, x: 60 }} animate={{ opacity: 1, x: 0 }} transition={{ ...SPRING, delay: 0.2 + i * 0.09 }} className="flex items-center justify-between gap-3 border-b py-4">
                <span className="min-w-0"><span className="block ">{m.name}</span><span className="text-sm text-[var(--muted-ink)]">${m.price.toFixed(2)}</span></span>
                <span className="flex shrink-0 items-center gap-3">
                  <motion.button whileTap={{ scale: 0.8 }} onClick={() => add(m.name, -1)} disabled={!qty[m.name]} aria-label={`Remove one ${m.name}`} className="size-11 rounded-full bg-[var(--wash)] text-xl font-bold disabled:opacity-40">−</motion.button>
                  <span className="relative block h-7 w-5 overflow-hidden text-center text-lg font-black">
                    <AnimatePresence initial={false} mode="popLayout">
                      <motion.span key={qty[m.name] ?? 0} initial={{ y: 24 }} animate={{ y: 0 }} exit={{ y: -24 }} className="block">{qty[m.name] ?? 0}</motion.span>
                    </AnimatePresence>
                  </span>
                  <motion.button whileTap={{ scale: 0.8 }} onClick={() => add(m.name, 1)} aria-label={`Add one ${m.name}`} className="size-11 rounded-full bg-[var(--ink)] text-xl font-bold text-[var(--paper)]">+</motion.button>
                </span>
              </motion.li>
            ))}
          </ul>
          <p className="px-6 pt-3 text-xs text-[var(--muted-ink)]">
            Items and prices: {menu.source}{menu.sourceUrl && <>, from <a className="underline" href={menu.sourceUrl} target="_blank" rel="noreferrer">{new URL(menu.sourceUrl).hostname}</a></>}.
          </p>
          <div className="mt-auto p-6">
            <p className="mb-4 flex items-baseline justify-between font-bold"><span>Total</span><span className="text-4xl"><Roll value={Math.floor(total)} prefix="$" />.{total.toFixed(2).split(".")[1]}</span></p>
            {!canPay && <p role="alert" className="mb-3 rounded-2xl border border-[var(--miss)] p-3 text-sm font-medium text-[var(--miss)]">PAYMENT IS NOT CONNECTED. Bilt Checkout has no key on the backend (BILT_CLIENT_SECRET), so this order cannot be placed.</p>}
            {error && <p role="alert" className="mb-3 text-sm font-medium text-[var(--miss)]">{error}</p>}
            <SlideToConfirm label={!canPay ? "Payment not connected" : total ? `Slide to pay $${total.toFixed(2)}` : "Add something first"} disabled={!total || !canPay} onConfirm={pay} resetAfter={null} className="w-full" />
          </div>
        </>
      )}
    </div>
  );
}
