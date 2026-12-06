"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "motion/react";
import {
  AlarmClock,
  ChefHat,
  ChevronRight,
  CircleCheck,
  Clock,
  Gauge,
  Heart,
  Hourglass,
  House,
  ShoppingBasket,
  Sprout,
  type LucideIcon,
} from "lucide-react";
import type { Advice, FoodItem, Recipe } from "@/lib/api";
import { cn } from "@/lib/cn";
import { StatusBadge } from "./status-badge";

/** Photo that works for /images/* (static) and /api/uploads/* (behind login). */
export function Photo({ src, alt, className, sizes = "200px", priority }: { src: string | null | undefined; alt: string; className?: string; sizes?: string; priority?: boolean }) {
  if (!src) return <div aria-hidden className={cn("bg-subtle", className)} />;
  const remote = src.startsWith("/api/") || src.startsWith("blob:");
  return (
    <div className={cn("relative overflow-hidden bg-subtle", className)}>
      <Image src={src} alt={alt} fill sizes={sizes} priority={priority} unoptimized={remote} className="object-cover" />
    </div>
  );
}

export function FoodCard({ item, layout = "row", href }: { item: FoodItem; layout?: "row" | "tile"; href?: string }) {
  const body = (
    <>
      <Photo
        src={item.image}
        alt={item.name}
        sizes={layout === "row" ? "72px" : "(min-width:1024px) 240px, 45vw"}
        className={layout === "row" ? "size-[72px] shrink-0 rounded-[12px]" : "aspect-[4/3] w-full rounded-[12px]"}
      />
      <div className={cn("min-w-0", layout === "row" ? "flex-1" : "mt-3")}>
        <h3 className="truncate text-h3 font-semibold">{item.name}</h3>
        <StatusBadge status={item.status} className="mt-1" />
        <p className="mt-1.5 text-small text-muted">{item.use_by}</p>
      </div>
    </>
  );
  const cls = cn(
    "card flex transition-shadow hover:shadow-[0_8px_24px_rgba(0,0,0,.12)]",
    layout === "row" ? "items-center gap-3 p-3" : "flex-col p-3",
  );
  return (
    <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }} className="h-full">
      {href ? (
        <Link href={href} className={cn(cls, "h-full")} aria-label={`${item.name}, ${item.status === "soon" ? "use soon" : item.status}, ${item.use_by}`}>
          {body}
        </Link>
      ) : (
        <div className={cn(cls, "h-full")}>{body}</div>
      )}
    </motion.div>
  );
}

const ADVICE_ICON: Record<Advice["kind"], LucideIcon> = { storage: House, expiry: Hourglass, recipe: ChefHat, nutrition: Heart };

export function HelperCard({ advice, spoiled }: { advice: Advice; spoiled?: boolean }) {
  const Icon = spoiled && advice.kind === "storage" ? Sprout : ADVICE_ICON[advice.kind];
  return (
    <div className="card flex h-full gap-3 p-4">
      <span className="grid size-12 shrink-0 place-items-center rounded-[12px] bg-primary-soft text-primary-text">
        <Icon aria-hidden className="size-6" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-small text-muted">{advice.label}</p>
        <p className="font-medium">{advice.title}</p>
        <p className="mt-1 text-muted">{advice.text}</p>
        <Link
          href={advice.href ?? (advice.kind === "recipe" ? "/recipes" : advice.kind === "nutrition" ? "/nutrition" : "/my-food")}
          className="mt-2 inline-flex min-h-12 items-center gap-1 font-semibold text-primary-text hover:underline"
        >
          See more <ChevronRight aria-hidden className="size-4" />
          <span className="sr-only">about {advice.label.toLowerCase()}</span>
        </Link>
      </div>
    </div>
  );
}

export function ConfidenceBar({ value }: { value: number }) {
  return (
    <div>
      <div className="flex items-center justify-between text-small">
        <span className="text-muted">How sure the AI is</span>
        <span className="font-medium text-main">{value}% sure</span>
      </div>
      <div
        role="meter"
        aria-label="How sure the AI is"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        className="mt-2 h-2.5 overflow-hidden rounded-full bg-subtle"
      >
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${value}%` }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1], delay: 0.15 }}
          className="h-full rounded-full bg-primary"
        />
      </div>
    </div>
  );
}

export function RecipeCard({ recipe, priority }: { recipe: Recipe; priority?: boolean }) {
  return (
    <article id={recipe.id} className="card flex h-full scroll-mt-24 flex-col p-3">
      <div className={cn("relative", !recipe.image && "hidden")}>
        <Photo src={recipe.image} alt={recipe.title} priority={priority} sizes="(min-width:1024px) 320px, (min-width:768px) 45vw, 90vw" className="aspect-[2/1] w-full rounded-[12px] lg:aspect-[16/9]" />
        {recipe.badge && (
          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-card/95 px-2.5 py-1 text-small font-medium text-main">
            <AlarmClock aria-hidden className="size-4" />
            {recipe.badge}
          </span>
        )}
      </div>
      <h3 className="mt-3 text-h3 font-semibold">{recipe.title}</h3>
      <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-small text-muted">
        <span className="inline-flex items-center gap-1">
          <Clock aria-hidden className="size-4" /> {recipe.minutes} min
        </span>
        <span className="inline-flex items-center gap-1">
          <Gauge aria-hidden className="size-4" /> {recipe.level}
        </span>
      </p>
      {recipe.you_have && recipe.you_have.length > 0 && (
        <p className="mt-3 flex items-start gap-2 rounded-[10px] bg-fresh-soft px-3 py-2 text-small text-main">
          <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-fresh-text" />
          You have: {recipe.needs.join(", ")}
        </p>
      )}
      {recipe.steps?.length > 0 && (
        <details className="group mt-3">
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-1 font-semibold text-primary-text">
            How to make it <ChevronRight aria-hidden className="size-4 transition-transform group-open:rotate-90" />
          </summary>
          <ol className="mt-1 list-decimal space-y-1 pl-5 text-muted">
            {recipe.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </details>
      )}
    </article>
  );
}

export function SettingsRow({
  icon: Icon,
  label,
  value,
  href,
  onClick,
  children,
}: {
  icon: LucideIcon;
  label: string;
  value?: string;
  href?: string;
  onClick?: () => void;
  children?: React.ReactNode;
}) {
  const inner = (
    <>
      <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-subtle">
        <Icon aria-hidden className="size-5" />
      </span>
      <span className="flex-1 text-left font-medium">{label}</span>
      {value && <span className="text-muted">{value}</span>}
      {children}
      {(href || onClick) && <ChevronRight aria-hidden className="size-5 text-muted" />}
    </>
  );
  const cls = "flex min-h-14 w-full items-center gap-3 px-4 py-2";
  if (href)
    return (
      <Link href={href} className={cn(cls, "hover:bg-subtle")}>
        {inner}
      </Link>
    );
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={cn(cls, "hover:bg-subtle")}>
        {inner}
      </button>
    );
  return <div className={cls}>{inner}</div>;
}

export function ShortcutCard({ icon: Icon, title, text, href }: { icon: LucideIcon; title: string; text: string; href: string }) {
  return (
    <motion.div whileHover={{ y: -3 }} whileTap={{ scale: 0.98 }} className="h-full">
      <Link href={href} className="card flex h-full flex-col gap-3 p-4 lg:flex-row lg:items-center">
        <span className="grid size-12 shrink-0 place-items-center rounded-[12px] bg-primary-soft text-primary-text">
          <Icon aria-hidden className="size-6" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-heading text-h3 font-semibold">{title}</span>
          <span className="block text-muted">{text}</span>
        </span>
        <ChevronRight aria-hidden className="hidden size-5 text-muted lg:block" />
      </Link>
    </motion.div>
  );
}

export function BasketIcon(props: React.ComponentProps<typeof ShoppingBasket>) {
  return <ShoppingBasket {...props} />;
}
