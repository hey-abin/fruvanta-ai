"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { LayoutGrid, List, ListFilter, Plus, ScanLine, ShoppingBasket } from "lucide-react";
import { api, type FoodItem } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { AddFoodDialog } from "@/components/food/add-food-dialog";
import { Button, ButtonLink } from "@/components/ui/button";
import { FoodCard } from "@/components/ui/cards";
import { EmptyState, ErrorNote, Skeleton } from "@/components/ui/feedback";
import { FilterChip, SearchField } from "@/components/ui/form";
import { cn } from "@/lib/cn";

const FILTERS = [
  { value: "", label: "All" },
  { value: "fresh", label: "Fresh" },
  { value: "soon", label: "Use soon" },
  { value: "spoiled", label: "Spoiled" },
];

function MyFood() {
  const params = useSearchParams();
  const [status, setStatus] = useState(params.get("status") ?? "");
  const [q, setQ] = useState(params.get("q") ?? "");
  const [view, setView] = useState<"list" | "grid">("list");
  const [adding, setAdding] = useState(false);
  const { data, error, loading, reload } = useApi("/foods", () => api.foods.list());

  const items = useMemo(() => {
    let list: FoodItem[] = data?.items ?? [];
    if (status) list = list.filter((i) => i.status === status);
    if (q.trim()) list = list.filter((i) => i.name.toLowerCase().includes(q.trim().toLowerCase()));
    return list;
  }, [data, status, q]);
  const total = data?.total ?? 0;

  return (
    <div>
      <header className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-h1 font-bold">My Food</h1>
          <p className="text-muted lg:hidden">{data ? (total ? `${total} ${total === 1 ? "item" : "items"} in your basket` : "Nothing here yet") : " "}</p>
        </div>
        <Button variant="secondary" icon={Plus} onClick={() => setAdding(true)} className="lg:border-0 lg:bg-subtle lg:text-main">
          <span className="lg:hidden">Add</span>
          <span className="hidden lg:inline">Add food</span>
        </Button>
      </header>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <SearchField value={q} onChange={(e) => setQ(e.target.value)} className="lg:w-[320px]" />
        <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <FilterChip key={f.value} active={status === f.value} onClick={() => setStatus(f.value)}>
              {f.label}
            </FilterChip>
          ))}
        </div>
        <div className="flex items-center justify-between gap-2 lg:ml-auto">
          <p className="flex items-center gap-1.5 text-small text-muted">
            <ListFilter aria-hidden className="size-4" />
            <span className="lg:hidden">Sorted: use soonest first</span>
            <span className="hidden lg:inline">Use soonest first</span>
          </p>
          <div role="group" aria-label="Layout" className="flex gap-1 lg:hidden">
            {(["list", "grid"] as const).map((v) => (
              <button
                key={v}
                aria-pressed={view === v}
                aria-label={v === "list" ? "Show as list" : "Show as grid"}
                onClick={() => setView(v)}
                className={cn("grid size-12 place-items-center rounded-[10px]", view === v ? "bg-primary-soft text-primary-text" : "text-muted")}
              >
                {v === "list" ? <List aria-hidden className="size-5" /> : <LayoutGrid aria-hidden className="size-5" />}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-4">
        {error && !data && <ErrorNote message={error.message} onRetry={reload} />}
        {loading && !data && (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-24 lg:h-56" />
            ))}
          </div>
        )}
        {data && total === 0 && (
          <EmptyState
            icon={ShoppingBasket}
            title="Your basket is empty"
            text="Scan your first fruit!"
            action={
              <ButtonLink href="/scan" icon={ScanLine} full>
                Scan food
              </ButtonLink>
            }
          />
        )}
        {data && total > 0 && items.length === 0 && <p className="card p-6 text-center text-muted">Nothing matches. Try another word or filter.</p>}
        {items.length > 0 && (
          <motion.ul layout className={cn("grid gap-3", view === "grid" ? "grid-cols-2 md:grid-cols-3" : "md:grid-cols-2", "lg:grid-cols-4")}>
            <AnimatePresence initial={true} mode="popLayout">
              {items.map((it, i) => (
                <motion.li
                  key={it.id}
                  layout
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0, transition: { delay: Math.min(i, 8) * 0.04 } }}
                  exit={{ opacity: 0, scale: 0.95 }}
                >
                  <span className={cn(view === "grid" ? "hidden" : "lg:hidden")}>
                    <FoodCard item={it} href={`/my-food/${it.id}`} />
                  </span>
                  <span className={cn(view === "grid" ? "block" : "hidden lg:block")}>
                    <FoodCard item={it} layout="tile" href={`/my-food/${it.id}`} />
                  </span>
                </motion.li>
              ))}
            </AnimatePresence>
          </motion.ul>
        )}
      </div>
      <AddFoodDialog open={adding} onClose={() => setAdding(false)} onAdded={reload} />
    </div>
  );
}

export default function MyFoodPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <MyFood />
    </Suspense>
  );
}
