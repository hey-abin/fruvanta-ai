"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bell, Sparkles } from "lucide-react";
import { api, ApiError, type Recipe } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { Button, ButtonLink } from "@/components/ui/button";
import { RecipeCard } from "@/components/ui/cards";
import { AlertBox, ErrorNote, Skeleton } from "@/components/ui/feedback";
import { FilterChip } from "@/components/ui/form";

const FILTERS = [
  { value: "expiring", label: "Expiring first" },
  { value: "quick", label: "Quick" },
  { value: "kids", label: "Kids love it" },
  { value: "nocook", label: "No cooking" },
];

export default function RecipesPage() {
  const [filter, setFilter] = useState("expiring");
  const { data, error, loading, reload } = useApi(`/recipes?filter=${filter}`, () => api.recipes.list(filter));
  const [ai, setAi] = useState<{ recipes: Recipe[]; note?: string } | null>(null);
  const [aiBusy, setAiBusy] = useState(false);

  async function askAi() {
    setAiBusy(true);
    try {
      const r = await api.recipes.ai();
      setAi({ recipes: r.recipes, note: r.message });
    } catch (e) {
      setAi({ recipes: [], note: e instanceof ApiError ? e.message : "Could not get ideas right now." });
    } finally {
      setAiBusy(false);
    }
  }

  return (
    <div>
      <header className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-h1 font-bold">Use it up</h1>
          <p className="text-muted">Recipes for the food that goes bad first.</p>
        </div>
        <span className="hidden lg:block">
          <ButtonLink href="/reminders" variant="ghost" size="sm" icon={Bell}>
            Reminders
          </ButtonLink>
        </span>
      </header>
      <div role="group" aria-label="Filter recipes" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <FilterChip key={f.value} active={filter === f.value} onClick={() => setFilter(f.value)}>
            {f.label}
          </FilterChip>
        ))}
      </div>

      <div className="mt-4">
        {error && !data && <ErrorNote message={error.message} onRetry={reload} />}
        {loading && !data ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-80" />
            ))}
          </div>
        ) : (
          <motion.ul layout className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <AnimatePresence mode="popLayout">
              {data?.recipes.map((r, i) => (
                <motion.li
                  key={r.id}
                  layout
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0, transition: { delay: Math.min(i, 6) * 0.05 } }}
                  exit={{ opacity: 0, scale: 0.96 }}
                >
                  <RecipeCard recipe={r} priority={i < 2} />
                </motion.li>
              ))}
            </AnimatePresence>
          </motion.ul>
        )}
      </div>

      <section aria-labelledby="ai-h" className="mt-8">
        <div className="card flex flex-col gap-3 p-4 md:flex-row md:items-center">
          <span className="grid size-12 shrink-0 place-items-center rounded-[12px] bg-accent-soft text-accent">
            <Sparkles aria-hidden className="size-6" />
          </span>
          <div className="flex-1">
            <h2 id="ai-h" className="font-heading text-h3 font-semibold">
              New ideas from AI
            </h2>
            <p className="text-muted">Get fresh recipe ideas made for what is in your basket.</p>
          </div>
          <Button variant="secondary" icon={Sparkles} loading={aiBusy} onClick={askAi}>
            Get ideas
          </Button>
        </div>
        {ai?.note && (
          <AlertBox tone="info" title="AI ideas are not switched on" className="mt-3">
            {ai.note}
          </AlertBox>
        )}
        {ai && ai.recipes.length > 0 && (
          <ul className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {ai.recipes.map((r) => (
              <motion.li key={r.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
                <RecipeCard recipe={{ ...r, image: null }} />
              </motion.li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
