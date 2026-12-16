"use client";

import { AnimatePresence, motion } from "motion/react";
import { Minus, Plus, X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Photo } from "@/components/ui/cards";
import { cn } from "@/lib/cn";

/** Add a food by hand (without scanning). */
export function AddFoodDialog({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: () => void }) {
  const [catalog, setCatalog] = useState<{ key: string; name: string; image: string }[]>([]);
  const [pick, setPick] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const titleId = useId();

  useEffect(() => {
    if (open && !catalog.length) api.foods.catalog().then((r) => setCatalog(r.foods), () => setErr("Could not load the food list."));
  }, [open, catalog.length]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const chosen = typed.trim() || pick;

  async function add() {
    if (!chosen) return;
    setBusy(true);
    try {
      await api.foods.add(chosen, qty);
      onAdded();
      onClose();
      setPick(null);
      setTyped("");
      setQty(1);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Could not add. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/40" onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 34 }}
            className="relative max-h-[90dvh] w-full overflow-y-auto rounded-t-[20px] bg-card p-5 md:max-w-[520px] md:rounded-[20px]"
          >
            <div className="flex items-center justify-between">
              <h2 id={titleId} className="font-heading text-h3 font-semibold">
                Add food
              </h2>
              <button onClick={onClose} aria-label="Close" className="grid size-12 place-items-center rounded-full hover:bg-subtle">
                <X aria-hidden className="size-5" />
              </button>
            </div>
            <p className="text-muted">Type any food, or pick one below. Scan it later to check how fresh it is.</p>
            <label className="mt-4 block">
              <span className="sr-only">Food name</span>
              <input
                value={typed}
                onChange={(e) => {
                  setTyped(e.target.value);
                  if (e.target.value) setPick(null);
                }}
                maxLength={30}
                placeholder="e.g. Bread, Paneer, Onion"
                className="h-12 w-full rounded-[12px] border-2 border-line bg-card px-4 outline-none focus:border-primary"
              />
            </label>
            <ul className="mt-4 grid grid-cols-3 gap-2">
              {catalog.map((f) => (
                <li key={f.key}>
                  <button
                    type="button"
                    aria-pressed={pick === f.key}
                    onClick={() => {
                      setPick(f.key);
                      setTyped("");
                    }}
                    className={cn("w-full rounded-[12px] border-2 p-1.5 text-small font-medium", pick === f.key ? "border-primary bg-primary-soft" : "border-line")}
                  >
                    <Photo src={f.image} alt="" className="aspect-square w-full rounded-[8px]" sizes="120px" />
                    <span className="mt-1 block">{f.name}</span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex items-center justify-between">
              <span className="font-medium">How many?</span>
              <div className="flex items-center gap-2">
                <button aria-label="One less" onClick={() => setQty((q) => Math.max(1, q - 1))} className="grid size-12 place-items-center rounded-full bg-subtle">
                  <Minus aria-hidden className="size-5" />
                </button>
                <span className="w-8 text-center font-heading text-h3" aria-live="polite">
                  {qty}
                </span>
                <button aria-label="One more" onClick={() => setQty((q) => Math.min(99, q + 1))} className="grid size-12 place-items-center rounded-full bg-subtle">
                  <Plus aria-hidden className="size-5" />
                </button>
              </div>
            </div>
            {err && <p role="alert" className="mt-2 text-spoiled-text">{err}</p>}
            <Button full className="mt-4" icon={Plus} disabled={!chosen} loading={busy} onClick={add}>
              Add to My Food
            </Button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
