"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { motion } from "motion/react";
import { Check, Pill, ShoppingBasket, Sprout } from "lucide-react";
import { api, ApiError, type Scan, type ScanItem, type Status } from "@/lib/api";
import { scannedAgo } from "@/lib/format";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/providers/toast";
import { StickyBar } from "@/components/layout/sticky-bar";
import { ResultPhoto } from "@/components/scan/result-photo";
import { Button } from "@/components/ui/button";
import { AlertBox } from "@/components/ui/feedback";
import { Stagger, StaggerItem } from "@/components/ui/motion";
import { StatusBadge } from "@/components/ui/status-badge";
import { MedicineNotes } from "@/components/medicines/medicine-notes";

const ease = [0.22, 1, 0.36, 1] as const;
const DOT: Record<Status | "other", string> = {
  fresh: "bg-fresh",
  soon: "bg-soon",
  spoiled: "bg-spoiled",
  other: "bg-[#64748b]",
};
const SEGMENTS: { key: Status | "other"; word: string }[] = [
  { key: "fresh", word: "Fresh" },
  { key: "soon", word: "Eat soon" },
  { key: "spoiled", word: "Spoiled" },
  { key: "other", word: "Not checked" },
];

const kindOf = (it: ScanItem): Status | "other" => (it.tracked ? it.status : "other");

/** Result for a photo with several fruits/vegetables: summary bar + one card per item. */
export function MultiResult({ scan, onChange }: { scan: Scan; onChange: () => void }) {
  const { show } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const items = scan.items;
  const counts = SEGMENTS.map((s) => ({ ...s, n: items.filter((it) => kindOf(it) === s.key).length }));
  const good = items.filter((it) => it.tracked && it.status !== "spoiled" && !it.outcome);
  const bad = items.filter((it) => it.tracked && it.status === "spoiled" && !it.outcome);

  async function run(key: string, fn: () => Promise<unknown>, message: string) {
    setBusy(key);
    try {
      await fn();
      show({ tone: "success", message });
      onChange();
    } catch (e) {
      show({ tone: "error", message: e instanceof ApiError ? e.message : "Could not save. Try again." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-6">
      <div className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.4 }}>
          <ResultPhoto image={scan.image} heatmap={scan.heatmap} alt="Photo of your food" label="Show what AI found" defaultOn contain />
        </motion.div>

        <section aria-labelledby="sum-h" className="card p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h2 id="sum-h" className="font-heading text-h2 font-bold">
              We found {items.length} items
            </h2>
            <span className="text-small text-muted">{scannedAgo(scan.created_at)}</span>
          </div>
          {/* stacked bar: share of fresh / eat soon / spoiled / not tracked */}
          <div
            role="img"
            aria-label={counts.filter((c) => c.n).map((c) => `${c.n} ${c.word.toLowerCase()}`).join(", ")}
            className="mt-4 flex h-4 gap-1 overflow-hidden rounded-full bg-subtle"
          >
            {counts
              .filter((c) => c.n)
              .map((c, i) => (
                <motion.span
                  key={c.key}
                  initial={{ width: 0 }}
                  animate={{ width: `${(c.n / items.length) * 100}%` }}
                  transition={{ duration: 0.8, delay: 0.2 + i * 0.12, ease }}
                  className={cn("h-full first:rounded-l-full last:rounded-r-full", DOT[c.key])}
                />
              ))}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
            {counts
              .filter((c) => c.n)
              .map((c) => (
                <li key={c.key} className="flex items-center gap-2 text-small">
                  <span aria-hidden className={cn("size-3 rounded-full", DOT[c.key])} />
                  <span className="font-semibold">{c.n}</span> {c.word}
                </li>
              ))}
          </ul>
          {scan.note && <p className="mt-3 text-small text-muted">{scan.note}</p>}
        </section>

        {bad.length > 0 && (
          <AlertBox tone="danger" title={`Do not eat ${bad.length === 1 ? "the item" : `the ${bad.length} items`} marked red`} role="alert">
            Spoiled food can make you sick. Put it in the compost or wet-waste bin.
          </AlertBox>
        )}

        <div className="hidden gap-3 lg:grid">
          {good.length > 0 && (
            <Button icon={ShoppingBasket} full loading={busy === "all"} onClick={() => run("all", () => api.scans.saveAll(scan.id), `${good.length} items saved to My Food.`)}>
              Save {good.length} good {good.length === 1 ? "item" : "items"} to My Food
            </Button>
          )}
          {bad.length > 0 && (
            <Button variant="secondary" icon={Sprout} full loading={busy === "compost"} onClick={() => run("compost", () => api.scans.compostAll(scan.id), "Marked as composted. Thank you!")}>
              Compost {bad.length} spoiled
            </Button>
          )}
        </div>
      </div>

      <section aria-labelledby="items-h">
        <h2 id="items-h" className="font-heading text-h3 font-semibold">
          Item by item
        </h2>
        <Stagger className="mt-3 grid gap-3" delay={0.15}>
          {items.map((it) => (
            <StaggerItem key={it.index}>
              <ItemCard
                n={it.index + 1}
                item={it}
                busy={busy === `i${it.index}`}
                onSave={() => run(`i${it.index}`, () => api.scans.save(scan.id, it.index), `${it.name} saved to My Food.`)}
                onCompost={() => run(`i${it.index}`, () => api.scans.compost(scan.id, it.index), `${it.name} marked as composted.`)}
              />
            </StaggerItem>
          ))}
        </Stagger>
      </section>

      {(good.length > 0 || bad.length > 0) && (
        <StickyBar desktopInline={false}>
          <div className="flex gap-2">
            {good.length > 0 && (
              <Button icon={ShoppingBasket} full loading={busy === "all"} onClick={() => run("all", () => api.scans.saveAll(scan.id), `${good.length} items saved to My Food.`)}>
                Save {good.length} good
              </Button>
            )}
            {bad.length > 0 && (
              <Button variant="secondary" icon={Sprout} full loading={busy === "compost"} onClick={() => run("compost", () => api.scans.compostAll(scan.id), "Marked as composted. Thank you!")}>
                Compost {bad.length}
              </Button>
            )}
          </div>
        </StickyBar>
      )}
    </div>
  );
}

function ItemCard({ n, item, busy, onSave, onCompost }: { n: number; item: ScanItem; busy: boolean; onSave: () => void; onCompost: () => void }) {
  const kind = kindOf(item);
  const spoiled = item.status === "spoiled";
  const storage = item.advice?.find((a) => a.kind === "storage");
  const expiry = item.advice?.find((a) => a.kind === "expiry");
  return (
    <article className={cn("card p-4", item.outcome && "opacity-70")}>
      <div className="flex items-start gap-3">
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-full font-heading font-bold text-white", DOT[kind])} aria-label={`Item ${n}`}>
          {n}
        </span>
        {item.image && (
          <span className="relative hidden size-12 shrink-0 overflow-hidden rounded-[10px] bg-subtle sm:block">
            <Image src={item.image} alt="" fill sizes="48px" className="object-cover" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-heading text-h3 font-semibold capitalize">{item.name}</h3>
            {item.tracked ? <StatusBadge status={item.status} /> : <span className="rounded-full border border-line px-2.5 py-0.5 text-small text-muted">Not sure</span>}
          </div>
          {item.tracked && (
            <>
              <div className="mt-2 flex items-center gap-3">
                <div
                  role="meter"
                  aria-label={`How sure the AI is about item ${n}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={item.confidence}
                  className="h-2 flex-1 overflow-hidden rounded-full bg-subtle"
                >
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${item.confidence}%` }}
                    transition={{ duration: 0.8, ease, delay: 0.3 + Math.min(n, 8) * 0.06 }}
                    className={cn("h-full rounded-full", DOT[kind])}
                  />
                </div>
                <span className="shrink-0 whitespace-nowrap text-right text-small font-medium tabular-nums">{item.confidence}% sure</span>
              </div>
              {item.model_agrees === true && <p className="mt-1 text-xsmall text-muted">Two AI checks agree.</p>}
              {item.model_agrees === false && <p className="mt-1 text-xsmall text-soon-text">The AI checks did not fully agree. Have a quick look yourself.</p>}
              {expiry && storage && (
                <p className="mt-2 text-small">
                  <span className="font-medium">{expiry.title}</span>
                  <span className="text-muted"> · {storage.title}</span>
                </p>
              )}
            </>
          )}
          {!item.tracked && <p className="mt-1 text-small text-muted">We could not check this one. Scan it again on its own for a full check.</p>}
          {item.tracked && item.status !== "spoiled" && <MedicineNotes notes={item.medicine_notes} food={item.name} compact />}

          {item.tracked && (
            <div className="mt-3 flex flex-wrap gap-2">
              {item.outcome ? (
                <span className="inline-flex min-h-10 items-center gap-1.5 text-small font-medium text-fresh-text">
                  <Check aria-hidden className="size-4" />
                  {item.outcome === "saved" ? "Saved to My Food" : "Composted"}
                </span>
              ) : spoiled ? (
                <Button size="sm" variant="danger" icon={Sprout} loading={busy} onClick={onCompost}>
                  Compost
                </Button>
              ) : (
                <Button size="sm" icon={ShoppingBasket} loading={busy} onClick={onSave}>
                  Save
                </Button>
              )}
              {!spoiled && item.food && (
                <Link
                  href={`/medicine-check?food=${item.food}`}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-[10px] px-3 text-small font-semibold text-primary-text hover:bg-primary-soft"
                >
                  <Pill aria-hidden className="size-4" /> Medicine check
                </Link>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
