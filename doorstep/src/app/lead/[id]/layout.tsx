import { Suspense } from "react";

// Lead ids are only known at request time, so the pages below read them inside this boundary.
export default function Layout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<p className="p-6 text-muted">Loading…</p>}>{children}</Suspense>;
}
