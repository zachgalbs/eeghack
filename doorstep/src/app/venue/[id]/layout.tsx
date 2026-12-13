import { Suspense } from "react";
import { VENUES } from "@/mock/data";

export function generateStaticParams() {
  return VENUES.map((v) => ({ id: v.id }));
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<main className="rep min-h-svh" />}>{children}</Suspense>;
}
