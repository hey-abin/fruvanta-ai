"use client";

import Image from "next/image";
import { motion } from "motion/react";
import { Leaf } from "lucide-react";

/** Desktop: photo on the left, 640px form panel on the right. Mobile: just the panel. */
export function AuthShell({
  photo,
  photoAlt,
  caption = true,
  children,
}: {
  photo: string;
  photoAlt: string;
  caption?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh">
      <div className="relative hidden flex-1 overflow-hidden lg:block">
        <motion.div initial={{ scale: 1.08 }} animate={{ scale: 1 }} transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }} className="absolute inset-0">
          <Image src={photo} alt={photoAlt} fill priority sizes="(min-width:1024px) 60vw, 0px" className="object-cover" />
        </motion.div>
        {caption && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4, type: "spring", stiffness: 200, damping: 24 }}
            className="absolute bottom-8 left-8 max-w-[300px] rounded-[16px] bg-card p-4 shadow-[var(--shadow-card)]"
          >
            <Leaf aria-hidden className="size-5 text-primary-text" />
            <p className="mt-2 font-semibold">Less waste. More good meals.</p>
            <p className="text-small text-muted">Made for families who love fresh food.</p>
          </motion.div>
        )}
      </div>
      <div className="w-full bg-page lg:w-[640px] lg:shrink-0 lg:overflow-y-auto">
        <div className="mx-auto w-full max-w-[480px] px-4 py-6 md:py-10 lg:mx-0 lg:max-w-none lg:px-16 lg:py-12">{children}</div>
      </div>
    </div>
  );
}
