import { Suspense } from "react";

// The restaurant id is only known at request time, so the page reads it inside this boundary.
export default function Layout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<p className="p-6 text-muted">Loading…</p>}>{children}</Suspense>;
}
