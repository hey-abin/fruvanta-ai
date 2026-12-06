"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bell, Heart, ShoppingBasket } from "lucide-react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { ButtonLink } from "@/components/ui/button";
import { Photo } from "@/components/ui/cards";
import { Disclaimer, ErrorNote, Skeleton } from "@/components/ui/feedback";
import { FilterChip } from "@/components/ui/form";

const NUTRIENTS = [
  { key: "iron", label: "Iron" },
  { key: "vitamin_c", label: "Vitamin C" },
  { key: "calcium", label: "Calcium" },
  { key: "fibre", label: "Fibre" },
  { key: "potassium", label: "Potassium" },
  { key: "protein", label: "Protein" },
];

function Nutrition() {
  const params = useSearchParams();
  const [n, setN] = useState(params.get("n") ?? "vitamin_c");
  const { data, error, loading, reload } = useApi(`/nutrition?n=${n}`, () => api.nutrition(n));
  const label = NUTRIENTS.find((x) => x.key === n)?.label ?? "Vitamin C";

  return (
    <div>
      <header className="mb-4 flex items-start justify-between gap-3">
        <h1 className="sr-only font-heading text-h1 font-bold lg:not-sr-only">Nutrition</h1>
        <span className="hidden lg:block">
          <ButtonLink href="/reminders" variant="ghost" size="sm" icon={Bell}>
            Reminders
          </ButtonLink>
        </span>
      </header>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="space-y-4">
          <div>
            <h2 className="font-heading text-h1 font-bold lg:text-h3 lg:font-semibold">What does your body need?</h2>
            <p className="mt-1 text-muted">Pick one. We will show foods that help.</p>
          </div>
          <div role="group" aria-label="Pick a nutrient" className="flex flex-wrap gap-2">
            {NUTRIENTS.map((x) => (
              <FilterChip key={x.key} active={n === x.key} onClick={() => setN(x.key)}>
                {x.label}
              </FilterChip>
            ))}
          </div>
          <AnimatePresence mode="wait">
            <motion.div
              key={n}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="flex items-center gap-3 rounded-[16px] bg-accent-soft p-4"
            >
              <Heart aria-hidden className="size-6 shrink-0 text-accent" />
              <div>
                <p className="font-heading text-h3 font-semibold">{label}</p>
                <p>{data?.nutrient.key === n ? data.nutrient.why : " "}</p>
              </div>
            </motion.div>
          </AnimatePresence>
          <div className="hidden lg:block">
            <Disclaimer text="Simple guide only. Not medical advice. Ask your doctor about your diet." />
          </div>
        </div>

        <section aria-labelledby="rich-h">
          <h2 id="rich-h" className="font-heading text-h3 font-semibold">
            Foods rich in {label}
          </h2>
          {error && !data && <ErrorNote message={error.message} onRetry={reload} />}
          {loading && !data ? (
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-24" />
              ))}
            </div>
          ) : (
            <ul className="mt-3 grid gap-3 md:grid-cols-2">
              {data?.foods.map((f, i) => (
                <motion.li
                  key={`${n}-${f.food}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                  className="card flex items-center gap-3 p-3"
                >
                  <Photo src={f.image} alt={f.name} className="size-16 shrink-0 rounded-[10px]" sizes="64px" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                      <p className="min-w-0 truncate font-medium">{f.name}</p>
                      {f.have && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-fresh-soft px-2 py-0.5 text-xsmall font-medium text-fresh-text">
                          <ShoppingBasket aria-hidden className="size-3.5" /> You have it
                        </span>
                      )}
                    </div>
                    <div
                      className="mt-2 h-2 overflow-hidden rounded-full bg-subtle"
                      role="meter"
                      aria-label={`${label} in ${f.name}`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={f.percent}
                      aria-valuetext={`${f.level}, ${f.value} ${f.unit} per 100 g`}
                    >
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.max(f.percent, 4)}%` }}
                        transition={{ duration: 0.8, delay: 0.1 + i * 0.05, ease: [0.22, 1, 0.36, 1] }}
                        className="h-full rounded-full bg-primary"
                      />
                    </div>
                    <p className="mt-1 text-small text-muted">
                      {f.level} · {f.value} {f.unit} per 100 g
                    </p>
                  </div>
                </motion.li>
              ))}
            </ul>
          )}
          <div className="mt-4 lg:hidden">
            <Disclaimer text="Simple guide only. Not medical advice. Ask your doctor about your diet." />
          </div>
        </section>
      </div>
    </div>
  );
}

export default function NutritionPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Nutrition />
    </Suspense>
  );
}
