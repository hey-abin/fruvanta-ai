"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Apple, Bell, Camera, Info, RefreshCw, Square, Sun, TriangleAlert, Upload } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button, ButtonLink } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { shrinkImage } from "@/lib/image";
import { scanStore } from "@/lib/scan-store";
import { cn } from "@/lib/cn";

const TIPS = [
  { icon: Sun, title: "Good light", text: "Near a window or under a bright lamp", error: "Use good light" },
  { icon: Apple, title: "One or many fruits", text: "Spread them out so each one can be seen", error: "Spread the fruits out so each one can be seen" },
  { icon: Square, title: "Plain background", text: "A plate, table or plain cloth", error: "Use a plain background" },
];

export default function ScanPage() {
  const router = useRouter();
  const cameraRef = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  // read (not consume) during render: StrictMode calls initialisers twice; clear it after mount
  const [error] = useState(() => (typeof window === "undefined" ? null : scanStore.get().error));
  useEffect(() => scanStore.clearError(), []);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState<string | null>(null);

  async function pick(file: File | undefined | null) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setBad("That file is not a photo. Pick a JPG or PNG.");
      return;
    }
    setBusy(true);
    scanStore.set(await shrinkImage(file));
    router.push("/scan/checking");
  }

  const inputs = (
    <>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => pick(e.target.files?.[0])} />
      <input ref={uploadRef} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
    </>
  );

  // 15 · Error – Not recognised
  if (error)
    return (
      <div>
        <PageHeader title="Scan food" back="/home" />
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="mx-auto max-w-[560px] lg:card lg:p-8 lg:text-center"
        >
          <div className="grid h-56 place-items-center rounded-[16px] bg-soon-soft lg:h-auto lg:bg-transparent">
            <motion.span
              initial={{ scale: 0.5, rotate: -12 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 260, damping: 12 }}
              className="grid size-30 place-items-center rounded-full bg-card text-accent lg:bg-accent-soft"
            >
              <Camera aria-hidden className="size-12" />
            </motion.span>
          </div>
          <div className="mt-4 text-center">
            <StatusBadge status="unknown" />
            <h2 className="mt-2 font-heading text-h2 font-bold">No food found in this photo</h2>
            <p className="mt-1 text-muted">
              We only check food. Photos of people, animals, flowers or other things are not scanned. If this is food,
              try again in better light with the food in clear view.
            </p>
          </div>
          <ul className="card mt-4 divide-y divide-line px-4 lg:hidden">
            {TIPS.map((t) => (
              <li key={t.title} className="flex min-h-13 items-center gap-3 py-3">
                <t.icon aria-hidden className="size-5 text-info" /> {t.error}
              </li>
            ))}
          </ul>
          <div className="mt-6 grid gap-3 lg:grid-cols-2">
            <Button icon={RefreshCw} onClick={() => cameraRef.current?.click()} loading={busy}>
              Try again
            </Button>
            <Button variant="secondary" icon={Upload} onClick={() => uploadRef.current?.click()}>
              <span className="lg:hidden">Upload a different photo</span>
              <span className="hidden lg:inline">Upload another</span>
            </Button>
          </div>
        </motion.div>
        {inputs}
      </div>
    );

  return (
    <div>
      <PageHeader
        title="Scan food"
        back="/home"
        action={
          <span className="hidden lg:block">
            <ButtonLink href="/reminders" variant="ghost" size="sm" icon={Bell}>
              Reminders
            </ButtonLink>
          </span>
        }
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_360px] lg:gap-4">
        <div className="lg:card lg:p-4">
          <button
            type="button"
            onClick={() => uploadRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              pick(e.dataTransfer.files?.[0]);
            }}
            aria-label="Choose a photo of your food"
            className={cn(
              "flex h-[180px] w-full flex-col items-center justify-center gap-3 rounded-[16px] border-2 border-dashed transition-colors lg:h-[280px]",
              drag ? "border-primary bg-primary-soft" : "border-primary/70 bg-subtle",
            )}
          >
            <motion.span
              animate={drag ? { scale: 1.12, rotate: -6 } : { scale: [1, 1.05, 1] }}
              transition={drag ? { type: "spring" } : { duration: 2.4, repeat: Infinity }}
              className="grid size-24 place-items-center rounded-full bg-accent-soft text-accent"
            >
              <Apple aria-hidden className="size-10" />
            </motion.span>
            <span className="hidden font-heading text-h3 font-semibold lg:block">Drag a photo here</span>
            <span className="text-muted">
              <span className="lg:hidden">Your photo will show here</span>
              <span className="hidden lg:inline">or use the buttons below</span>
            </span>
          </button>
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            <Button icon={Camera} onClick={() => cameraRef.current?.click()} loading={busy}>
              Take photo
            </Button>
            <Button variant="secondary" icon={Upload} onClick={() => uploadRef.current?.click()} disabled={busy}>
              Upload photo
            </Button>
          </div>
          <AnimatePresence>
            {bad && (
              <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} role="alert" className="mt-3 flex items-center gap-2 text-spoiled-text">
                <TriangleAlert aria-hidden className="size-5" /> {bad}
              </motion.p>
            )}
          </AnimatePresence>
        </div>
        <section aria-labelledby="tips-h" className="self-start rounded-[16px] border border-info/30 bg-info-soft p-4">
          <h2 id="tips-h" className="flex items-center gap-2 font-medium">
            <Info aria-hidden className="size-5 text-info" /> Tips for a good scan
          </h2>
          <ul className="mt-3 space-y-2">
            {TIPS.map((t, i) => (
              <motion.li
                key={t.title}
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.1 + i * 0.08 }}
                className="flex items-center gap-3 rounded-[12px] bg-card px-4 py-3"
              >
                <t.icon aria-hidden className="size-5 shrink-0 text-info" />
                <span>
                  <span className="block">{t.title}</span>
                  <span className="hidden text-small text-muted lg:block">{t.text}</span>
                </span>
              </motion.li>
            ))}
          </ul>
        </section>
      </div>
      {inputs}
    </div>
  );
}
