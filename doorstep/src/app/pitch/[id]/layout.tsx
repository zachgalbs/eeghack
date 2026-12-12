import { Suspense } from "react";
import { SPOTS } from "@/lib/data";

export function generateStaticParams() {
  return SPOTS.map((s) => ({ id: s.id }));
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<p className="p-6">Loading…</p>}>{children}</Suspense>;
}
