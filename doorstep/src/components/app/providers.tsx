"use client";
import { MotionConfig } from "motion/react";
import { BackendBanner } from "./data-sources";

export function Providers({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user"><BackendBanner />{children}</MotionConfig>;
}
