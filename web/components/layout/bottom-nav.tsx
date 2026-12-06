"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { cn } from "@/lib/cn";
import { BOTTOM } from "./nav-items";

export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-card/95 backdrop-blur lg:hidden">
      <ul className="mx-auto flex h-20 max-w-[720px] items-end justify-around px-2 pb-2">
        {BOTTOM.map((n) => {
          const active = n.match(pathname);
          if (n.href === "/scan")
            return (
              <li key={n.href} className="flex flex-col items-center">
                <Link href="/scan" aria-current={active ? "page" : undefined} className="group -mt-8 flex flex-col items-center gap-1">
                  <motion.span
                    whileTap={{ scale: 0.92 }}
                    className="ring-pulse grid size-[68px] place-items-center rounded-full bg-primary text-on-primary ring-[5px] ring-accent/60"
                  >
                    <n.icon aria-hidden className="size-7" />
                  </motion.span>
                  <span className={cn("text-small", active ? "font-semibold text-primary-text" : "text-main")}>{n.label}</span>
                </Link>
              </li>
            );
          return (
            <li key={n.href}>
              <Link
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={cn("flex min-h-14 min-w-16 flex-col items-center justify-end gap-1 text-small", active ? "font-medium text-primary-text" : "text-muted")}
              >
                <span className="relative grid h-8 w-14 place-items-center">
                  {active && (
                    <motion.span
                      layoutId="bottom-active"
                      transition={{ type: "spring", stiffness: 500, damping: 38 }}
                      className="absolute inset-0 rounded-full bg-primary-soft"
                    />
                  )}
                  <n.icon aria-hidden className="relative size-5" />
                </span>
                {n.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
