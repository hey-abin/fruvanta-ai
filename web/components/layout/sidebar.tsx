"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { useUser } from "@/components/providers/user";
import { cn } from "@/lib/cn";
import { Logo } from "./logo";
import { SIDEBAR } from "./nav-items";

export function Sidebar() {
  const pathname = usePathname();
  const { user } = useUser();
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col border-r border-line bg-subtle/60 px-4 py-6 backdrop-blur lg:flex">
      <Link href="/home" aria-label="Fruvanta AI home" className="rounded-[12px] px-2">
        <Logo />
      </Link>
      <nav aria-label="Main" className="mt-8 flex-1 overflow-y-auto no-scrollbar">
        <ul className="space-y-1">
          {SIDEBAR.map((n) => {
            const active = n.match(pathname);
            return (
              <li key={n.href}>
                <Link
                  href={n.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex min-h-12 items-center gap-3 rounded-[12px] px-3 text-body transition-colors",
                    active ? "font-semibold text-primary-text" : "text-muted hover:bg-card hover:text-main",
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="sidebar-active"
                      transition={{ type: "spring", stiffness: 500, damping: 40 }}
                      className="absolute inset-0 rounded-[12px] bg-primary-soft"
                    />
                  )}
                  <n.icon aria-hidden className="relative size-5" />
                  <span className="relative">{n.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <Link href="/profile" className="mt-4 flex min-h-14 items-center gap-3 rounded-[12px] bg-card p-3 shadow-[var(--shadow-card)]">
        <span className="grid size-10 place-items-center rounded-full bg-accent-soft font-heading font-semibold text-main">
          {user?.name?.[0]?.toUpperCase() ?? "·"}
        </span>
        <span className="min-w-0 leading-tight">
          <span className="block truncate font-medium">{user?.name?.split(" ")[0] ?? "Loading…"}</span>
          <span className="block text-small text-muted">{user?.plan ?? ""}</span>
        </span>
      </Link>
    </aside>
  );
}
