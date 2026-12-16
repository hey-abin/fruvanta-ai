"use client";

import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { motion } from "motion/react";
import { Pill, RefreshCw, ShoppingBasket, Sprout } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { scannedAgo } from "@/lib/format";
import { PageHeader } from "@/components/layout/page-header";
import { StickyBar } from "@/components/layout/sticky-bar";
import { useToast } from "@/components/providers/toast";
import { MultiResult } from "@/components/scan/multi-result";
import { ResultPhoto } from "@/components/scan/result-photo";
import { MedicineNotes } from "@/components/medicines/medicine-notes";
import { Button, ButtonLink } from "@/components/ui/button";
import { ConfidenceBar, HelperCard } from "@/components/ui/cards";
import { AlertBox, ErrorNote, Skeleton } from "@/components/ui/feedback";
import { Stagger, StaggerItem } from "@/components/ui/motion";
import { StatusBadge } from "@/components/ui/status-badge";

export default function ResultPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { show } = useToast();
  const { data, error, reload } = useApi(`/scans/${id}`, () => api.scans.get(id));
  const [busy, setBusy] = useState(false);
  const scan = data?.scan;
  const spoiled = scan?.status === "spoiled";
  const multi = (scan?.items.length ?? 0) > 1;
  const lower = scan?.name?.toLowerCase() ?? "this food";

  async function primary() {
    if (!scan) return;
    setBusy(true);
    try {
      if (spoiled) {
        await api.scans.compost(scan.id);
        show({ tone: "success", message: "Marked as composted. Thank you for not wasting!" });
        router.push("/home");
      } else {
        await api.scans.save(scan.id);
        show({ tone: "success", message: `${scan.name} saved to My Food.` });
        router.push("/my-food");
      }
    } catch (e) {
      show({ tone: "error", message: e instanceof ApiError ? e.message : "Could not save. Try again." });
      setBusy(false);
    }
  }

  const done = scan?.outcome === "saved" || scan?.outcome === "composted";
  const primaryButton = scan && (
    <Button icon={spoiled ? Sprout : ShoppingBasket} full loading={busy} disabled={done} onClick={primary}>
      {done ? (scan.outcome === "saved" ? "Saved to My Food" : "Composted") : spoiled ? "Mark as composted" : "Save to My Food"}
    </Button>
  );
  const medicineButton = scan && !spoiled && (
    <ButtonLink href={`/medicine-check?scan=${scan.id}`} variant="secondary" icon={Pill} full>
      Check with my medicine
    </ButtonLink>
  );

  return (
    <div>
      <PageHeader
        title={multi ? "Your results" : "Your result"}
        back="/scan"
        action={
          <ButtonLink href="/scan" variant="ghost" size="sm" icon={RefreshCw}>
            <span className="lg:hidden">Rescan</span>
            <span className="hidden lg:inline">Scan again</span>
          </ButtonLink>
        }
      />
      {error && !scan && <ErrorNote message={error.status === 404 ? "We could not find this scan." : error.message} onRetry={reload} />}
      {!scan && !error && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <Skeleton className="aspect-[4/3]" />
          <Skeleton className="h-64" />
        </div>
      )}
      {scan && multi && <MultiResult scan={scan} onChange={reload} />}
      {scan && !multi && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-6">
          <div className="space-y-4">
            <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.4 }}>
              <ResultPhoto image={scan.image} heatmap={scan.heatmap} alt={`Photo of ${lower}`} contain />
            </motion.div>
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-heading text-h1 font-bold leading-tight">{scan.name}</h2>
                  <p className="text-small text-muted">{scannedAgo(scan.created_at)}</p>
                </div>
                <motion.span initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 420, damping: 14, delay: 0.25 }}>
                  <StatusBadge status={scan.status} size="lg" />
                </motion.span>
              </div>
              <div className="mt-4">
                <ConfidenceBar value={scan.confidence} />
              </div>
              {scan.provider === "demo" && (
                <p className="mt-2 text-small text-muted">
                  Demo mode: the AI model is not connected yet, so this is a sample result.
                </p>
              )}
              {scan.note && <p className="mt-2 text-small text-muted">{scan.note}</p>}
            </div>
            {spoiled && (
              <AlertBox tone="danger" title="Do not eat. Compost it." role="alert">
                It is spoiled. Put it in the compost or wet-waste bin so it can help new plants grow.
              </AlertBox>
            )}
            <div className="hidden gap-3 lg:grid lg:grid-cols-2">
              <div className={spoiled ? "col-span-2" : ""}>{primaryButton}</div>
              {medicineButton}
            </div>
          </div>

          <section aria-labelledby="todo-h">
            {!spoiled && scan.warn_after_scan && !!scan.items[0]?.medicine_notes?.length && (
              <section aria-labelledby="meds-h" className="mb-6">
                <h2 id="meds-h" className="font-heading text-h3 font-semibold">
                  With your medicines
                </h2>
                <div className="mt-2">
                  <MedicineNotes notes={scan.items[0].medicine_notes} food={lower} />
                </div>
              </section>
            )}
            {!spoiled && !!scan.medicines_pending && (
              <p className="mb-4 text-small text-muted">We are still reading {scan.medicines_pending} of your medicines. Check again in a minute.</p>
            )}
            <h2 id="todo-h" className="font-heading text-h3 font-semibold">
              What to do now
            </h2>
            <Stagger className="mt-3 grid gap-3 md:grid-cols-2" delay={0.2}>
              {scan.advice?.map((a) => (
                <StaggerItem key={a.kind}>
                  <HelperCard advice={a} spoiled={spoiled} />
                </StaggerItem>
              ))}
            </Stagger>
            <div className="mt-4 lg:hidden">{medicineButton}</div>
          </section>
        </div>
      )}
      {scan && !multi && <StickyBar desktopInline={false}>{primaryButton}</StickyBar>}
    </div>
  );
}
