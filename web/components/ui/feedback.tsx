"use client";

import { motion } from "motion/react";
import { CircleCheck, Info, TriangleAlert, X, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

type Tone = "info" | "success" | "warning" | "danger";
const TONE: Record<Tone, { Icon: LucideIcon; box: string; dot: string }> = {
  info: { Icon: Info, box: "border-info bg-info-soft", dot: "bg-info" },
  success: { Icon: CircleCheck, box: "border-fresh bg-fresh-soft", dot: "bg-fresh" },
  warning: { Icon: TriangleAlert, box: "border-soon bg-soon-soft", dot: "bg-soon" },
  danger: { Icon: X, box: "border-spoiled bg-spoiled-soft", dot: "bg-spoiled" },
};

export function AlertBox({
  tone = "info",
  title,
  children,
  icon,
  className,
  role,
}: {
  tone?: Tone;
  title: string;
  children?: React.ReactNode;
  icon?: LucideIcon;
  className?: string;
  role?: "alert" | "status";
}) {
  const t = TONE[tone];
  const Icon = icon ?? t.Icon;
  return (
    <motion.div
      role={role}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 380, damping: 30 }}
      className={cn("flex gap-3 rounded-[16px] border p-4", t.box, className)}
    >
      <span className={cn("grid size-8 shrink-0 place-items-center rounded-full text-white dark:text-[#0f1412]", t.dot)}>
        <Icon aria-hidden className="size-5" strokeWidth={2.5} />
      </span>
      <div className="min-w-0 text-main">
        <p className="font-medium">{title}</p>
        {children && <div className="mt-0.5">{children}</div>}
      </div>
    </motion.div>
  );
}

export function Disclaimer({ text = "General information, not medical advice. Ask your doctor or pharmacist." }: { text?: string }) {
  return (
    <AlertBox tone="info" title="Good to know">
      {text}
    </AlertBox>
  );
}

export function EmptyState({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text: string; action?: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      className="card mx-auto flex w-full max-w-[420px] flex-col items-center px-6 py-8 text-center"
    >
      <motion.span
        initial={{ scale: 0.6, rotate: -8 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 14 }}
        className="grid size-30 place-items-center rounded-full bg-accent-soft text-accent"
      >
        <Icon aria-hidden className="size-12" />
      </motion.span>
      <h2 className="mt-6 text-h3 font-semibold">{title}</h2>
      <p className="mt-2 text-muted">{text}</p>
      {action && <div className="mt-6 w-full">{action}</div>}
    </motion.div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden className={cn("skeleton block", className)} />;
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <AlertBox tone="warning" title="Could not load this" role="alert">
      <p>{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="mt-2 min-h-12 font-semibold text-primary-text underline underline-offset-4">
          Try again
        </button>
      )}
    </AlertBox>
  );
}
