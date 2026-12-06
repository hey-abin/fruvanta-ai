"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { LoaderCircle, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "danger" | "ghost" | "soft";
type Common = {
  variant?: Variant;
  icon?: LucideIcon;
  iconRight?: LucideIcon;
  loading?: boolean;
  full?: boolean;
  size?: "md" | "sm";
  className?: string;
  children: React.ReactNode;
};

const styles: Record<Variant, string> = {
  primary: "bg-primary text-on-primary hover:bg-primary-hover",
  secondary: "border-2 border-primary bg-card text-primary-text hover:bg-primary-soft",
  danger: "bg-spoiled text-white hover:brightness-95 dark:text-[#1c2421]",
  ghost: "bg-subtle text-main hover:brightness-95",
  soft: "bg-primary-soft text-primary-text hover:brightness-95",
};

function classes({ variant = "primary", full, size = "md", className }: Common) {
  return cn(
    "inline-flex select-none items-center justify-center gap-2 rounded-[12px] font-sans font-semibold transition-colors",
    "disabled:cursor-not-allowed disabled:opacity-60",
    size === "md" ? "min-h-12 px-5 text-body" : "min-h-12 px-3 text-small",
    full && "w-full",
    styles[variant],
    className,
  );
}

function Inner({ icon: Icon, iconRight: IconRight, loading, children }: Common) {
  return (
    <>
      {loading ? <LoaderCircle aria-hidden className="size-5 animate-spin" /> : Icon && <Icon aria-hidden className="size-5 shrink-0" />}
      <span>{children}</span>
      {IconRight && <IconRight aria-hidden className="size-5 shrink-0" />}
    </>
  );
}

const MotionLink = motion.create(Link);
const tap = { scale: 0.97 };

export function Button(props: Common & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children" | keyof React.DOMAttributes<HTMLButtonElement>> & { onClick?: React.MouseEventHandler<HTMLButtonElement> }) {
  const { variant, icon, iconRight, loading, full, size, className, children, disabled, ...rest } = props;
  return (
    <motion.button
      whileTap={disabled || loading ? undefined : tap}
      className={classes({ variant, full, size, className, children })}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      <Inner icon={icon} iconRight={iconRight} loading={loading}>
        {children}
      </Inner>
    </motion.button>
  );
}

export function ButtonLink(props: Common & { href: string; "aria-label"?: string; prefetch?: boolean }) {
  const { variant, icon, iconRight, full, size, className, children, href, ...rest } = props;
  return (
    <MotionLink href={href} whileTap={tap} className={classes({ variant, full, size, className, children })} {...rest}>
      <Inner icon={icon} iconRight={iconRight}>
        {children}
      </Inner>
    </MotionLink>
  );
}
