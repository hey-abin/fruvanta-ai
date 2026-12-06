"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useId, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BookOpen, Check, ChevronRight, CircleAlert, Pill, Search, TriangleAlert } from "lucide-react";
import { api, ApiError, type InteractionResult, type Scan } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { PageHeader } from "@/components/layout/page-header";
import { StickyBar } from "@/components/layout/sticky-bar";
import { Button, ButtonLink } from "@/components/ui/button";
import { Photo } from "@/components/ui/cards";
import { AlertBox, Disclaimer, Skeleton } from "@/components/ui/feedback";
import { StatusBadge } from "@/components/ui/status-badge";
import { cn } from "@/lib/cn";

function ResultView({ result }: { result: InteractionResult }) {
  if (result.state === "interaction")
    return (
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 300, damping: 26 }}
        role="alert"
        className="rounded-[16px] border-2 border-spoiled bg-spoiled-soft p-4"
      >
        <div className="flex items-center gap-3">
          <motion.span
            initial={{ rotate: -20, scale: 0.6 }}
            animate={{ rotate: [0, -10, 10, 0], scale: 1 }}
            transition={{ duration: 0.6 }}
            className="grid size-11 shrink-0 place-items-center rounded-full bg-spoiled text-white dark:text-[#0f1412]"
          >
            <TriangleAlert aria-hidden className="size-6" />
          </motion.span>
          <div>
            <p className="font-heading text-h3 font-semibold">Interaction found</p>
            <p className="text-small">
              {result.food} + {result.medicine}
            </p>
          </div>
        </div>
        <ul className="mt-3 space-y-2">
          {[
            { icon: CircleAlert, label: "Effect", text: result.effect },
            { icon: TriangleAlert, label: "Caution", text: result.caution },
            { icon: BookOpen, label: "Source", text: result.source },
          ].map((r, i) => (
            <motion.li
              key={r.label}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.15 + i * 0.1 }}
              className="flex gap-3 rounded-[12px] bg-card p-3"
            >
              <r.icon aria-hidden className="mt-0.5 size-5 shrink-0 text-spoiled" />
              <span>
                <span className="block text-small text-muted">{r.label}</span>
                <span className="block">{r.text}</span>
              </span>
            </motion.li>
          ))}
        </ul>
      </motion.div>
    );
  if (result.state === "none")
    return (
      <AlertBox tone="success" title="No documented interaction found" role="status">
        We found nothing known between {result.food.toLowerCase()} and {result.medicine.toLowerCase()}.
      </AlertBox>
    );
  return (
    <AlertBox tone="warning" title="Not in our list" role="status">
      We don&apos;t know &quot;{result.medicine}&quot; yet. Check the spelling, or ask your pharmacist.
    </AlertBox>
  );
}

function MedicineCheck() {
  const params = useSearchParams();
  const router = useRouter();
  const scanId = params.get("scan");
  const foodParam = params.get("food");
  const listId = useId();

  const scanQ = useApi<{ scan: Scan } | null>(scanId ? `/scans/${scanId}` : null, () => api.scans.get(scanId!));
  const recent = useApi<{ scans: Scan[] } | null>(scanId ? null : "/scans", api.scans.list);
  const meds = useApi("/medicines", api.medicines.list);
  const scan = scanQ.data?.scan ?? recent.data?.scans.find((s) => !foodParam || s.food === foodParam) ?? null;

  const [name, setName] = useState("");
  const [fetched, setFetched] = useState<string[]>([]);
  const [result, setResult] = useState<InteractionResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [picked, setPicked] = useState(false);

  const typing = !picked && !result && name.trim().length >= 2;
  const suggestions = typing ? fetched : [];
  useEffect(() => {
    if (!typing) return;
    const t = setTimeout(() => {
      api.medicines.suggest(name.trim()).then((r) => setFetched(r.suggestions.slice(0, 3)), () => setFetched([]));
    }, 200);
    return () => clearTimeout(t);
  }, [name, typing]);

  async function check(med = name) {
    if (!med.trim() || !scan?.food) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await api.interactions.check({ scan_id: scan.id, food: scan.food, medicine: med });
      setResult(r.result);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Could not check. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function choose(m: string) {
    setName(m);
    setPicked(true);
    setResult(null);
    check(m);
  }

  const resultBlock = (
    <section aria-labelledby="res-h" aria-live="polite">
      <h2 id="res-h" className={cn("font-heading text-h3 font-semibold", !result && "hidden lg:block")}>
        Result
      </h2>
      <div className="mt-3 space-y-4">
        <AnimatePresence mode="wait">
          {result ? (
            <motion.div key={`${result.state}-${result.medicine}`} exit={{ opacity: 0 }}>
              <ResultView result={result} />
            </motion.div>
          ) : (
            <motion.div key="empty" exit={{ opacity: 0 }} className="card hidden flex-col items-center p-8 text-center lg:flex">
              <span className="grid size-20 place-items-center rounded-full bg-accent-soft text-accent">
                <Pill aria-hidden className="size-9" />
              </span>
              <p className="mt-4 font-semibold">Your result will show here</p>
              <p className="text-small text-muted">Type a medicine name and press Check.</p>
            </motion.div>
          )}
        </AnimatePresence>
        {result?.state === "unknown" && (
          <Button
            variant="secondary"
            icon={Search}
            full
            onClick={() => {
              setResult(null);
              setName("");
              setPicked(false);
              document.getElementById(`${listId}-input`)?.focus();
            }}
          >
            Try another name
          </Button>
        )}
        <Disclaimer />
      </div>
    </section>
  );

  const backHref = scan ? `/result/${scan.id}` : "/scan";
  return (
    <div>
      <PageHeader
        title="Medicine check"
        back={backHref}
        action={
          <span className="hidden lg:block">
            <ButtonLink href="/medicines" variant="ghost" size="sm" icon={Pill}>
              My medicines
            </ButtonLink>
          </span>
        }
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start lg:gap-6">
        <div className="space-y-4 lg:card lg:p-4">
          {/* Checking with */}
          {scan ? (
            <div className="card flex items-center gap-3 p-2 pr-3 lg:shadow-none">
              <Photo src={scan.image} alt={scan.name ?? ""} className="size-14 shrink-0 rounded-[10px]" sizes="56px" />
              <div className="min-w-0 flex-1">
                <p className="text-small text-muted">Checking with</p>
                <p className="truncate font-heading text-h3 font-semibold">{scan.name}</p>
              </div>
              <StatusBadge status={scan.status} />
            </div>
          ) : scanQ.loading || recent.loading ? (
            <Skeleton className="h-[72px]" />
          ) : (
            <AlertBox tone="info" title="Scan a food first">
              Scan a fruit or vegetable, then check it with your medicine.
            </AlertBox>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              check();
            }}
            className="space-y-4"
          >
            <div>
              <label htmlFor={`${listId}-input`} className="mb-2 block font-medium">
                Your medicine
              </label>
              <div className="relative">
                <Pill aria-hidden className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted" />
                <input
                  id={`${listId}-input`}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setPicked(false);
                    setResult(null);
                  }}
                  role="combobox"
                  aria-expanded={suggestions.length > 0}
                  aria-controls={listId}
                  aria-autocomplete="list"
                  autoComplete="off"
                  placeholder="Type a medicine name"
                  className="min-h-14 w-full rounded-[12px] border-2 border-line bg-card pl-12 pr-4 text-body focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <AnimatePresence>
              {suggestions.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="card px-2 py-2"
                >
                  <p className="px-2 text-small text-muted">Suggestions</p>
                  <ul id={listId} role="listbox" aria-label="Suggestions">
                    {suggestions.map((s) => (
                      <li key={s} role="option" aria-selected={false}>
                        <button type="button" onClick={() => choose(s)} className="flex min-h-12 w-full items-center gap-3 rounded-[10px] px-2 text-left hover:bg-subtle">
                          <Pill aria-hidden className="size-5 text-muted" />
                          <span className="flex-1">{s}</span>
                          <ChevronRight aria-hidden className="size-5 text-muted" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </motion.div>
              )}
            </AnimatePresence>

            {!!meds.data?.medicines.length && (
              <div>
                <p className="text-small text-muted">Or pick from your saved medicines</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {meds.data.medicines.map((m) => {
                    const on = name.toLowerCase() === m.name.toLowerCase();
                    return (
                      <motion.button
                        key={m.id}
                        type="button"
                        whileTap={{ scale: 0.95 }}
                        aria-pressed={on}
                        onClick={() => choose(m.name)}
                        className={cn(
                          "inline-flex min-h-12 items-center gap-1.5 rounded-full border-2 px-4",
                          on ? "border-fresh bg-fresh-soft font-medium text-fresh-text" : "border-line bg-card",
                        )}
                      >
                        {on && <Check aria-hidden className="size-4" strokeWidth={3} />}
                        {m.name}
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            )}
            {err && <p role="alert" className="text-spoiled-text">{err}</p>}
            <div className={cn(result && "hidden lg:block")}>
              <Button type="submit" icon={Search} full loading={busy} disabled={!scan?.food || !name.trim()}>
                Check
              </Button>
            </div>
          </form>
        </div>
        {resultBlock}
      </div>
      {result && (
        <StickyBar desktopInline={false}>
          <Button icon={Check} full onClick={() => router.push(backHref)}>
            Done
          </Button>
        </StickyBar>
      )}
    </div>
  );
}

export default function MedicineCheckPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <MedicineCheck />
    </Suspense>
  );
}
