"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { AlarmClock, Bell, Camera, Check, ChefHat, ChevronRight, Hand, Heart, IndianRupee, Pill } from "lucide-react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { relativeDay } from "@/lib/format";
import { useUser } from "@/components/providers/user";
import { FoodCard, Photo, ShortcutCard } from "@/components/ui/cards";
import { ErrorNote, Skeleton } from "@/components/ui/feedback";
import { SearchField } from "@/components/ui/form";
import { CountUp, Stagger, StaggerItem } from "@/components/ui/motion";
import { StatusBadge } from "@/components/ui/status-badge";
import { cn } from "@/lib/cn";

function Pill_({ href, icon: Icon, label, badge, outline }: { href: string; icon: typeof Bell; label: string; badge?: number; outline?: boolean }) {
  return (
    <motion.div whileTap={{ scale: 0.95 }}>
      <Link
        href={href}
        aria-label={badge ? `${label}, ${badge}` : label}
        className={cn(
          "relative flex min-h-14 min-w-16 flex-col items-center justify-center rounded-[12px] border px-2 text-small lg:min-h-12 lg:flex-row lg:gap-2 lg:px-4",
          outline ? "border-2 border-primary bg-card font-semibold text-primary-text" : "border-line bg-card text-main",
        )}
      >
        <Icon aria-hidden className="size-5" />
        {label}
        {!!badge && (
          <motion.span
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 500, damping: 15, delay: 0.3 }}
            className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-accent text-[11px] font-bold text-white"
          >
            {badge}
          </motion.span>
        )}
      </Link>
    </motion.div>
  );
}

export default function HomePage() {
  const { user } = useUser();
  const router = useRouter();
  const { data, error, loading, reload } = useApi("/home", api.home);
  const first = user?.name?.split(" ")[0] ?? "";

  return (
    <div>
      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-2 font-heading text-h1 font-bold">
            Hi {first || "there"}
            <motion.span
              aria-hidden
              initial={{ rotate: 0 }}
              animate={{ rotate: [0, 18, -8, 18, 0] }}
              transition={{ duration: 1.2, delay: 0.4 }}
              style={{ originX: 0.7, originY: 0.9 }}
              className="inline-block text-accent"
            >
              <Hand className="size-7" />
            </motion.span>
          </h1>
          <p className="text-muted">Let&apos;s save some food today.</p>
        </div>
        <form
          role="search"
          className="hidden w-[300px] lg:block"
          onSubmit={(e) => {
            e.preventDefault();
            const q = new FormData(e.currentTarget).get("q");
            router.push(`/my-food${q ? `?q=${encodeURIComponent(String(q))}` : ""}`);
          }}
        >
          <SearchField name="q" />
        </form>
        <div className="flex gap-2">
          <Pill_ href="/medicines" icon={Pill} label="Medicines" badge={data?.medicines} />
          <span className="lg:hidden">
            <Pill_ href="/reminders" icon={Bell} label="Alerts" badge={data?.alerts} />
          </span>
          <span className="hidden lg:block">
            <Pill_ href="/reminders" icon={Bell} label="Reminders" outline />
          </span>
        </div>
      </header>

      {/* Scan food card */}
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 260, damping: 26 }} className="mt-4">
        <Link
          href="/scan"
          className="group flex items-center gap-4 overflow-hidden rounded-[16px] bg-primary p-5 text-on-primary shadow-[var(--shadow-card)] lg:p-6"
        >
          <span className="ring-pulse grid size-[76px] shrink-0 place-items-center rounded-full bg-white ring-[7px] ring-accent lg:size-[84px]">
            <Camera aria-hidden className="size-8 text-primary" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-heading text-h2 font-bold">Scan food</span>
            <span className="block opacity-95">
              <span className="lg:hidden">Take a photo of a fruit or vegetable</span>
              <span className="hidden lg:inline">Take or upload a photo of a fruit or vegetable. We tell you if it is fresh.</span>
            </span>
          </span>
          <ChevronRight aria-hidden className="size-7 shrink-0 transition-transform group-hover:translate-x-1 lg:hidden" />
          <span className="hidden min-h-12 items-center gap-1 rounded-[12px] bg-white px-5 font-semibold text-primary lg:inline-flex">
            Start scan <ChevronRight aria-hidden className="size-5 transition-transform group-hover:translate-x-1" />
          </span>
        </Link>
      </motion.div>

      {error && !data && (
        <div className="mt-4">
          <ErrorNote message={error.message} onRetry={reload} />
        </div>
      )}

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* This month */}
        <section aria-labelledby="month-h" className="lg:card lg:p-4">
          <h2 id="month-h" className="sr-only font-heading text-h3 font-semibold lg:not-sr-only">
            This month
          </h2>
          <Stagger className="grid grid-cols-3 gap-2 lg:mt-3 lg:grid-cols-1 lg:gap-3">
            {[
              { icon: Check, n: data?.stats.fresh, label: "Items fresh", cls: "bg-fresh-soft", ic: "text-fresh-text" },
              { icon: AlarmClock, n: data?.stats.soon, label: "Use soon", cls: "bg-soon-soft", ic: "text-soon-text" },
              { icon: IndianRupee, n: data?.stats.saved, label: "Saved this month", cls: "bg-accent-soft", ic: "text-accent" },
            ].map((s) => (
              <StaggerItem key={s.label} className={cn("rounded-[12px] p-3 lg:flex lg:items-center lg:gap-3", s.cls)}>
                <p className="flex items-center gap-1 font-heading text-h3 font-bold lg:text-h3">
                  <s.icon aria-hidden className={cn("size-5", s.ic)} strokeWidth={2.5} />
                  {loading && !data ? <Skeleton className="h-6 w-8" /> : <CountUp value={s.n ?? 0} />}
                </p>
                <p className="text-small font-medium lg:text-body">{s.label}</p>
              </StaggerItem>
            ))}
          </Stagger>
        </section>

        {/* Eat these soon */}
        <section aria-labelledby="soon-h" className="lg:card lg:p-4">
          <div className="flex items-center justify-between">
            <h2 id="soon-h" className="font-heading text-h3 font-semibold">
              Eat these soon
            </h2>
            <Link href="/my-food?status=soon" className="inline-flex min-h-12 items-center gap-0.5 font-semibold text-primary-text">
              See all <ChevronRight aria-hidden className="size-4" />
            </Link>
          </div>
          {loading && !data ? (
            <div className="mt-2 grid grid-cols-2 gap-3 lg:grid-cols-1">
              <Skeleton className="h-56 lg:h-24" />
              <Skeleton className="h-56 lg:h-24" />
            </div>
          ) : data?.eat_soon.length ? (
            <Stagger className="mt-2 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-1">
              {data.eat_soon.map((it, i) => (
                <StaggerItem key={it.id} className={cn(i > 1 && "hidden md:block")}>
                  <span className="lg:hidden">
                    <FoodCard item={it} layout="tile" href={`/my-food/${it.id}`} />
                  </span>
                  <span className="hidden lg:block">
                    <FoodCard item={it} href={`/my-food/${it.id}`} />
                  </span>
                </StaggerItem>
              ))}
            </Stagger>
          ) : (
            <p className="mt-2 rounded-[12px] bg-fresh-soft p-4 text-main">Nothing needs eating soon. Nice!</p>
          )}
        </section>

        {/* Recent scans (desktop) */}
        <section aria-labelledby="recent-h" className="card hidden p-4 lg:block">
          <h2 id="recent-h" className="font-heading text-h3 font-semibold">
            Recent scans
          </h2>
          <Stagger as="ul" className="mt-3 space-y-1">
            {data?.recent_scans.map((s) => (
              <StaggerItem as="li" key={s.id}>
                <Link href={`/result/${s.id}`} className="flex min-h-14 items-center gap-3 rounded-[12px] px-1 py-1 hover:bg-subtle">
                  <Photo src={s.image} alt={s.name ?? "Scan"} className="size-11 shrink-0 rounded-[10px]" sizes="44px" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{s.name}</span>
                    <span className="block text-small text-muted">{relativeDay(s.created_at, true)}</span>
                  </span>
                  <StatusBadge status={s.status} />
                </Link>
              </StaggerItem>
            ))}
            {data && data.recent_scans.length === 0 && <li className="text-muted">No scans yet.</li>}
          </Stagger>
        </section>
      </div>

      {/* shortcuts */}
      <Stagger className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-4" delay={0.15}>
        <StaggerItem>
          <ShortcutCard icon={ChefHat} title="Recipes" text="Use it up — ideas for food that expires first" href="/recipes" />
        </StaggerItem>
        <StaggerItem>
          <ShortcutCard icon={Heart} title="Nutrition" text="Find foods that help your body" href="/nutrition" />
        </StaggerItem>
        <StaggerItem className="col-span-2 lg:col-span-1">
          <ShortcutCard icon={Pill} title="My medicines" text="Update your medicine list" href="/medicines" />
        </StaggerItem>
      </Stagger>
    </div>
  );
}
