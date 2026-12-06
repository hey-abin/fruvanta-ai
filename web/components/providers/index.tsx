"use client";

import { MotionConfig } from "motion/react";
import { LookProvider } from "./settings";
import { ToastProvider } from "./toast";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <LookProvider>
        <ToastProvider>{children}</ToastProvider>
      </LookProvider>
    </MotionConfig>
  );
}
