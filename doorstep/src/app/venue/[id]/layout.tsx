import { Suspense } from "react";

// Venue ids are real leads, known only once the backend answers, so the pages below read them inside this boundary.
export default function Layout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<main className="rep min-h-svh" />}>{children}</Suspense>;
}
