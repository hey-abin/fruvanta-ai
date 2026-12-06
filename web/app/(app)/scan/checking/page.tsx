"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Clock, RefreshCw, X } from "lucide-react";
import { ApiError } from "@/lib/api";
import { scanStore } from "@/lib/scan-store";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

type StepState = "done" | "working" | "next";
const STEPS = ["Seeing", "Checking freshness", "Getting advice"];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function ProgressStep({ label, state }: { label: string; state: StepState }) {
  return (
    <li className="flex min-h-14 items-center gap-3">
      <span
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-full transition-colors",
          state === "done" && "bg-fresh text-white dark:text-[#0f1412]",
          state === "working" && "bg-primary text-on-primary",
          state === "next" && "bg-subtle text-muted",
        )}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={state}
            initial={{ scale: 0, rotate: -90 }}
            animate={{ scale: 1, rotate: 0 }}
            exit={{ scale: 0 }}
            transition={{ type: "spring", stiffness: 500, damping: 22 }}
          >
            {state === "done" ? (
              <Check aria-hidden className="size-5" strokeWidth={3} />
            ) : state === "working" ? (
              <RefreshCw aria-hidden className="size-5 animate-spin [animation-duration:1.4s]" />
            ) : (
              <Clock aria-hidden className="size-5" />
            )}
          </motion.span>
        </AnimatePresence>
      </span>
      <span className={cn("flex-1", state === "next" ? "text-muted" : "font-medium")}>{label}</span>
      <span className={cn("text-small", state === "working" ? "font-medium text-primary-text" : "text-muted")}>
        {state === "done" ? "Done" : state === "working" ? "Working…" : "Next"}
      </span>
    </li>
  );
}

export default function CheckingPage() {
  const router = useRouter();
  const [preview] = useState(() => (typeof window === "undefined" ? null : scanStore.get().previewUrl));
  const [step, setStep] = useState(0); // index of the step that is working

  useEffect(() => {
    if (!scanStore.get().photo) {
      router.replace("/scan");
      return;
    }
    let cancelled = false;
    const started = Date.now();
    (async () => {
      const upload = scanStore.upload();
      upload.catch(() => {}); // handled below; avoids an unhandled rejection if this run is cancelled
      await wait(500);
      if (cancelled) return;
      setStep(1);
      try {
        const scan = await upload;
        const left = 1100 - (Date.now() - started);
        if (left > 0) await wait(left);
        if (cancelled) return;
        setStep(2);
        await wait(450);
        if (cancelled) return;
        setStep(3);
        await wait(250);
        if (!cancelled) router.replace(`/result/${scan.id}`);
      } catch (e) {
        if (cancelled) return;
        scanStore.fail(e instanceof ApiError ? e.message : "Could not check this photo.");
        router.replace("/scan");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const stateOf = (i: number): StepState => (i < step ? "done" : i === step ? "working" : "next");

  return (
    <div>
      <header className="mb-4 flex min-h-14 items-center justify-center lg:justify-start">
        <h1 className="font-heading text-h3 font-semibold lg:text-h1 lg:font-bold">Checking your food</h1>
      </header>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_380px] lg:items-start">
        <div className="relative aspect-[358/300] overflow-hidden rounded-[16px] bg-[#111] lg:aspect-[4/3]">
          {preview && (
            <motion.img
              src={preview}
              alt="Your photo being checked"
              initial={{ scale: 1.06, opacity: 0.6 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.8 }}
              className="absolute inset-0 size-full object-cover"
            />
          )}
          {/* orange corner brackets */}
          {["left-3 top-3 border-l-4 border-t-4", "right-3 top-3 border-r-4 border-t-4", "bottom-3 left-3 border-b-4 border-l-4", "bottom-3 right-3 border-b-4 border-r-4"].map((c) => (
            <motion.span
              key={c}
              aria-hidden
              animate={{ opacity: [0.6, 1, 0.6] }}
              transition={{ duration: 1.6, repeat: Infinity }}
              className={cn("absolute size-9 border-white", c)}
            />
          ))}
          <span aria-hidden className="scan-line absolute inset-x-3 h-1 rounded-full bg-accent shadow-[0_0_18px_4px_var(--brand-accent)]" />
        </div>

        <div className="lg:card lg:p-6">
          <p className="text-center font-heading text-h2 font-bold lg:text-left lg:text-h3" aria-live="polite">
            Looking at your food…
          </p>
          <p className="text-center text-muted lg:text-left">This takes about 2 seconds</p>
          <ol className="card mt-4 px-4 py-1 lg:border-0 lg:p-0 lg:shadow-none" aria-label="Progress">
            {STEPS.map((s, i) => (
              <ProgressStep key={s} label={s} state={stateOf(i)} />
            ))}
          </ol>
          <Button
            variant="secondary"
            icon={X}
            full
            className="mt-6"
            onClick={() => {
              scanStore.cancel();
              router.replace("/scan");
            }}
          >
            Cancel
          </Button>
        </div>
      </div>
    </div>
  );
}
