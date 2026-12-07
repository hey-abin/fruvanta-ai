"use client";

import Image from "next/image";
import { motion } from "motion/react";
import { BellRing, Leaf, Pill, ScanLine, Sparkles } from "lucide-react";

const FEATURES = [
  { icon: ScanLine, text: "Scan a fruit and know in seconds if it is fresh" },
  { icon: BellRing, text: "Get a reminder before food goes bad" },
  { icon: Pill, text: "Check food against your medicines" },
];

const ease = [0.22, 1, 0.36, 1] as const;

/**
 * Desktop: photo on the left with a headline and feature list, 640px form panel on the right.
 * Mobile/tablet: just the form panel.
 */
export function AuthShell({
  photo,
  photoAlt,
  credit,
  caption = true,
  children,
}: {
  photo: string;
  photoAlt: string;
  /** Photo credit line, required for CC BY photos. */
  credit?: string;
  caption?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh">
      <div className="relative hidden h-dvh flex-1 self-start overflow-hidden bg-[#0f1412] lg:sticky lg:top-0 lg:block">
        <motion.div initial={{ scale: 1.08 }} animate={{ scale: 1 }} transition={{ duration: 1.6, ease }} className="absolute inset-0">
          <Image src={photo} alt={photoAlt} fill priority quality={85} sizes="(min-width:1024px) 60vw, 0px" className="object-cover" />
        </motion.div>
        {/* readability: dark fade at top and bottom, light in the middle so the photo still shows */}
        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-black/40" />

        {caption && (
          <>
            <motion.div
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3, duration: 0.6, ease }}
              className="absolute left-10 top-10 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/15 px-4 py-2 text-small font-medium text-white backdrop-blur-md"
            >
              <Sparkles aria-hidden className="size-4" />
              AI food helper for families
            </motion.div>

            <motion.div
              initial={{ opacity: 0, x: 24, y: 8 }}
              animate={{ opacity: 1, x: 0, y: 0 }}
              transition={{ delay: 0.7, type: "spring", stiffness: 160, damping: 20 }}
              className="absolute right-10 top-28 hidden w-[240px] rounded-[20px] border border-white/30 bg-white/85 p-4 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.45)] backdrop-blur-md xl:block"
            >
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-full bg-[#1a7f3c] text-white">
                  <Leaf aria-hidden className="size-5" />
                </span>
                <div>
                  <p className="text-xsmall text-[#4b5563]">Banana</p>
                  <p className="whitespace-nowrap font-semibold text-[#111827]">Fresh · 94% sure</p>
                </div>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#e5e7eb]">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: "94%" }}
                  transition={{ delay: 1.1, duration: 1, ease }}
                  className="h-full rounded-full bg-[#1a7f3c]"
                />
              </div>
              <p className="mt-2 text-xsmall text-[#4b5563]">Eat within 3 days</p>
            </motion.div>

            <div className="absolute inset-x-10 bottom-10 max-w-[560px] text-white">
              <motion.h2
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.35, duration: 0.7, ease }}
                className="font-heading text-[40px] font-bold leading-[1.15] tracking-tight xl:text-[48px]"
              >
                Less waste.
                <br />
                More good meals.
              </motion.h2>
              <ul className="mt-6 space-y-3">
                {FEATURES.map(({ icon: Icon, text }, i) => (
                  <motion.li
                    key={text}
                    initial={{ opacity: 0, x: -16 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.55 + i * 0.1, duration: 0.5, ease }}
                    className="flex items-center gap-3 text-body"
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/15 backdrop-blur-sm">
                      <Icon aria-hidden className="size-[18px]" />
                    </span>
                    {text}
                  </motion.li>
                ))}
              </ul>
            </div>
          </>
        )}
        {credit && <p className="absolute bottom-2 right-3 text-[11px] text-white/60">Photo: {credit}</p>}
      </div>

      <div className="relative w-full overflow-hidden bg-page lg:w-[640px] lg:shrink-0 lg:overflow-y-auto">
        {/* soft brand glow behind the form */}
        <div aria-hidden className="pointer-events-none absolute -right-32 -top-32 size-80 rounded-full bg-primary-soft opacity-70 blur-3xl" />
        <div className="relative mx-auto w-full max-w-[480px] px-4 py-6 md:py-10 lg:mx-0 lg:max-w-none lg:px-16 lg:py-12">{children}</div>
      </div>
    </div>
  );
}
