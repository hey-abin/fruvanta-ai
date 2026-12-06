"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { Check, Flame, Sparkles, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { useUser } from "@/components/providers/user";
import { ErrorNote, Skeleton } from "@/components/ui/feedback";
import { Segmented } from "@/components/ui/form";
import { CountUp, Stagger, StaggerItem } from "@/components/ui/motion";
import { rupees } from "@/lib/format";

export default function ReportsPage() {
  const [period, setPeriod] = useState<"week" | "month">("month");
  const { data, error, loading, reload } = useApi(`/reports?period=${period}`, () => api.reports(period));
  const { user } = useUser();
  const max = Math.max(1, ...(data?.bars.map((b) => Math.max(b.saved, b.wasted)) ?? [1]));
  const word = period === "week" ? "this week" : "this month";

  return (
    <div>
      <header className="mb-4">
        <h1 className="font-heading text-h1 font-bold">Your report</h1>
        <p className="text-muted lg:hidden">How much food you saved.</p>
      </header>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="space-y-4 lg:order-1">
          <div className="lg:hidden">
            <Segmented label="Report period" value={period} onChange={setPeriod} options={[{ value: "week", label: "This week" }, { value: "month", label: "This month" }]} />
          </div>
          {error && !data && <ErrorNote message={error.message} onRetry={reload} />}
          {loading && !data ? (
            <Skeleton className="h-32" />
          ) : (
            data && (
              <motion.div
                key={period}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-center gap-4 rounded-[16px] bg-accent-soft p-5"
              >
                <motion.span
                  initial={{ rotate: -30, scale: 0.5 }}
                  animate={{ rotate: 0, scale: 1 }}
                  transition={{ type: "spring", stiffness: 260, damping: 12 }}
                  className="grid size-16 shrink-0 place-items-center rounded-full bg-card text-accent"
                >
                  <Sparkles aria-hidden className="size-7" />
                </motion.span>
                <div>
                  <p className="font-heading text-h2 font-bold">
                    You saved <CountUp value={data.saved} prefix="₹" /> {word}
                  </p>
                  <p>
                    That&apos;s about {data.kg} kg of food not wasted. Great job{user ? `, ${user.name.split(" ")[0]}` : ""}!
                  </p>
                </div>
              </motion.div>
            )
          )}

          <section aria-labelledby="chart-h" className="card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="chart-h" className="font-heading text-h3 font-semibold">
                Saved vs wasted
              </h2>
              <p className="flex items-center gap-3 text-small" aria-hidden>
                <span className="inline-flex items-center gap-1">
                  <span className="size-3 rounded-full bg-primary" /> Saved
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="size-3 rounded-full bg-spoiled" /> Wasted
                </span>
              </p>
            </div>
            {data ? (
              <>
                <div
                  role="img"
                  aria-label={`Items saved and wasted ${word}: ${data.bars.map((b) => `${b.label} ${b.saved} saved, ${b.wasted} wasted`).join("; ")}`}
                  className="mt-4 flex h-56 items-end justify-around gap-2"
                >
                  {data.bars.map((b, i) => (
                    <div key={`${period}-${b.label}`} className="flex h-full flex-1 flex-col items-center justify-end">
                      <div className="flex h-full items-end gap-1.5">
                        {[
                          { v: b.saved, cls: "bg-primary" },
                          { v: b.wasted, cls: "bg-spoiled" },
                        ].map((bar, j) => (
                          <div key={j} className="flex h-full w-4 flex-col items-center justify-end md:w-6">
                            <span className="text-small font-medium">{bar.v}</span>
                            <motion.div
                              initial={{ height: 0 }}
                              animate={{ height: `${(bar.v / max) * 78}%` }}
                              transition={{ duration: 0.7, delay: 0.1 + i * 0.08 + j * 0.05, ease: [0.22, 1, 0.36, 1] }}
                              className={`w-full rounded-t-[6px] ${bar.cls}`}
                              style={{ minHeight: bar.v ? 4 : 0 }}
                            />
                          </div>
                        ))}
                      </div>
                      <span className="mt-2 text-small text-muted">{b.label}</span>
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-small text-muted">Items per {period === "week" ? "day" : "week"}</p>
              </>
            ) : (
              <Skeleton className="mt-4 h-56" />
            )}
          </section>
        </div>

        <div className="space-y-3 lg:order-2">
          <div className="hidden lg:block">
            <Segmented label="Report period" value={period} onChange={setPeriod} options={[{ value: "week", label: "This week" }, { value: "month", label: "This month" }]} />
          </div>
          {data && (
            <Stagger key={period} className="grid grid-cols-3 gap-2 lg:grid-cols-1 lg:gap-3">
              <StaggerItem className="rounded-[12px] bg-fresh-soft p-3 lg:p-4">
                <p className="flex items-center gap-1 font-heading text-h3 font-bold">
                  <Check aria-hidden className="size-5 text-fresh-text" strokeWidth={3} /> <CountUp value={data.eaten} />
                </p>
                <p className="text-small">Items eaten</p>
              </StaggerItem>
              <StaggerItem className="rounded-[12px] bg-spoiled-soft p-3 lg:p-4">
                <p className="flex items-center gap-1 font-heading text-h3 font-bold">
                  <Trash2 aria-hidden className="size-5 text-spoiled-text" /> <CountUp value={data.thrown} />
                </p>
                <p className="text-small">Thrown away</p>
              </StaggerItem>
              <StaggerItem className="rounded-[12px] bg-accent-soft p-3 lg:p-4">
                <p className="flex items-center gap-1 font-heading text-h3 font-bold">
                  <Flame aria-hidden className="size-5 text-accent" /> <CountUp value={data.best_streak} />
                  <span className="text-body font-semibold"> days</span>
                </p>
                <p className="text-small">Best streak</p>
              </StaggerItem>
            </Stagger>
          )}
          {data && <p className="text-small text-muted">Money saved counts food you ate while it was in &quot;use soon&quot;. Total {rupees(data.saved)}.</p>}
        </div>
      </div>
    </div>
  );
}
