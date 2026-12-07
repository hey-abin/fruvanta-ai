"use client";

import { Check, Eye, EyeOff, Search, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import { useId, useState } from "react";
import { cn } from "@/lib/cn";

export function Input({
  label,
  icon: Icon,
  error,
  className,
  id,
  type,
  hint,
  ...rest
}: React.InputHTMLAttributes<HTMLInputElement> & { label?: string; icon?: LucideIcon; error?: string; hint?: React.ReactNode }) {
  const auto = useId();
  const inputId = id ?? auto;
  const isPassword = type === "password";
  const [reveal, setReveal] = useState(false);
  return (
    <div className={className}>
      {label && (
        <label htmlFor={inputId} className="mb-2 block text-body font-medium lg:text-body">
          {label}
        </label>
      )}
      <div className="relative">
        {Icon && <Icon aria-hidden className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted" />}
        <input
          id={inputId}
          type={isPassword && reveal ? "text" : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${inputId}-err` : undefined}
          className={cn(
            "min-h-14 w-full rounded-[12px] border-2 bg-card px-4 text-body text-main placeholder:text-muted transition-colors",
            "border-line focus:border-primary focus:outline-none",
            Icon && "pl-12",
            isPassword && "pr-14",
            error && "border-spoiled",
          )}
          {...rest}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setReveal((v) => !v)}
            aria-label={reveal ? "Hide password" : "Show password"}
            aria-pressed={reveal}
            aria-controls={inputId}
            className="absolute right-1 top-1/2 grid size-12 -translate-y-1/2 place-items-center rounded-[10px] text-muted transition-colors hover:text-main focus-visible:outline-2 focus-visible:outline-primary"
          >
            {reveal ? <EyeOff aria-hidden className="size-5" /> : <Eye aria-hidden className="size-5" />}
          </button>
        )}
      </div>
      {hint && !error && <div className="mt-2">{hint}</div>}
      {error && (
        <p id={`${inputId}-err`} className="mt-1.5 text-small text-spoiled-text">
          {error}
        </p>
      )}
    </div>
  );
}

export function SearchField({ label = "Search your food", className, ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  return (
    <div className={cn("relative", className)}>
      <Search aria-hidden className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted" />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        className="min-h-12 w-full rounded-full border border-line bg-card pl-12 pr-4 text-body text-main placeholder:text-muted focus:border-primary focus:outline-none"
        {...rest}
      />
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  showState = true,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  showState?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex min-h-12 shrink-0 items-center gap-2 rounded-full disabled:opacity-60"
    >
      {showState && <span className="text-small text-muted">{checked ? "On" : "Off"}</span>}
      <span className={cn("relative h-8 w-[52px] rounded-full transition-colors", checked ? "bg-primary" : "bg-[#5b6660]")}>
        <motion.span
          layout
          transition={{ type: "spring", stiffness: 600, damping: 34 }}
          className={cn("absolute top-1 size-6 rounded-full bg-white shadow", checked ? "right-1" : "left-1")}
        />
      </span>
    </button>
  );
}

export function Checkbox({ checked, className }: { checked: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-7 shrink-0 place-items-center rounded-[8px] border-2 transition-colors",
        checked ? "border-primary bg-primary text-on-primary" : "border-muted bg-card",
        className,
      )}
    >
      {checked && (
        <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 20 }}>
          <Check className="size-5" strokeWidth={3} />
        </motion.span>
      )}
    </span>
  );
}

export function FilterChip({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.95 }}
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-12 items-center gap-1.5 whitespace-nowrap rounded-full border-2 px-4 text-body transition-colors",
        active ? "border-primary bg-primary-soft font-medium text-primary-text" : "border-line bg-card text-main hover:border-muted",
      )}
    >
      {active && <Check aria-hidden className="size-4" strokeWidth={3} />}
      {children}
    </motion.button>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  className?: string;
}) {
  const id = useId();
  return (
    <div role="radiogroup" aria-label={label} className={cn("flex rounded-[12px] bg-subtle p-1", className)}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cn("relative flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-[10px] text-body transition-colors", on ? "font-semibold text-main" : "text-muted")}
          >
            {on && (
              <motion.span
                layoutId={`seg-${id}`}
                transition={{ type: "spring", stiffness: 500, damping: 38 }}
                className="absolute inset-0 rounded-[10px] bg-card shadow-[0_2px_8px_rgba(0,0,0,.08)]"
              />
            )}
            <span className="relative flex items-center gap-1.5">
              {on && <Check aria-hidden className="size-4 text-primary-text" strokeWidth={3} />}
              {o.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
