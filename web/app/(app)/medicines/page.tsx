"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { Check, ChevronRight, Pencil, Pill, ScanSearch, Trash2, TriangleAlert, Undo2 } from "lucide-react";
import { api, type Medicine } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { PageHeader } from "@/components/layout/page-header";
import { StickyBar } from "@/components/layout/sticky-bar";
import { useSetting } from "@/components/food/settings-toggles";
import { MedicinePhotoPicker, type PickedPhoto } from "@/components/medicines/photo-picker";
import { useToast } from "@/components/providers/toast";
import { Button } from "@/components/ui/button";
import { Photo } from "@/components/ui/cards";
import { Disclaimer, ErrorNote, Skeleton } from "@/components/ui/feedback";
import { Toggle } from "@/components/ui/form";
import { cn } from "@/lib/cn";

type Row = Medicine & { removed?: boolean; editing?: boolean; dirty?: boolean };

function MedicineRow({ m, onChange }: { m: Row; onChange: (m: Row) => void }) {
  const field = (key: "name" | "dose" | "schedule", label: string) => (
    <label className="block">
      <span className="text-small text-muted">{label}</span>
      <input
        value={m[key]}
        onChange={(e) => onChange({ ...m, [key]: e.target.value, dirty: true })}
        className="mt-1 min-h-12 w-full rounded-[10px] border-2 border-line bg-card px-3 focus:border-primary focus:outline-none"
      />
    </label>
  );
  return (
    <div className={cn("card p-3 transition-opacity", m.removed && "opacity-60")}>
      <div className="flex items-center gap-3">
        {m.photo ? (
          <Photo src={m.photo} alt={`Photo of ${m.name}`} className="size-16 shrink-0 rounded-[10px]" sizes="64px" />
        ) : (
          <span className="grid size-16 shrink-0 place-items-center rounded-[10px] bg-primary-soft text-primary-text">
            <Pill aria-hidden className="size-7" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className={cn("truncate font-medium", m.removed && "line-through")}>{m.name || "Medicine"}</p>
          <p className="truncate text-small text-muted">{[m.generic && m.generic.toLowerCase() !== m.name.toLowerCase() ? m.generic : null, m.dose, m.schedule].filter(Boolean).join(" · ") || "Add dose and when you take it"}</p>
          {!m.removed && !m.dirty && (
            <Link href={`/medicines/${m.id}`} className="mt-1 inline-flex min-h-8 items-center gap-1 text-small font-semibold text-primary-text underline-offset-4 hover:underline">
              Side effects & food guide <ChevronRight aria-hidden className="size-4" />
            </Link>
          )}
        </div>
        {m.removed ? (
          <Button size="sm" variant="ghost" icon={Undo2} onClick={() => onChange({ ...m, removed: false })}>
            Undo
          </Button>
        ) : (
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" icon={m.editing ? Check : Pencil} onClick={() => onChange({ ...m, editing: !m.editing })} aria-label={m.editing ? `Done editing ${m.name}` : `Edit ${m.name}`}>
              <span className="hidden md:inline">{m.editing ? "Done" : "Edit"}</span>
            </Button>
            <Button size="sm" variant="danger" icon={Trash2} onClick={() => onChange({ ...m, removed: true, editing: false })} aria-label={`Remove ${m.name}`}>
              <span className="hidden md:inline">Remove</span>
            </Button>
          </div>
        )}
      </div>
      <AnimatePresence initial={false}>
        {m.editing && !m.removed && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="grid gap-2 pt-3 md:grid-cols-3">
              {field("name", "Name")}
              {field("dose", "Dose (e.g. 500 mg)")}
              {field("schedule", "When (e.g. Twice a day)")}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function MedicinesPage() {
  const { data, error, loading, reload } = useApi("/medicines", api.medicines.list);
  const { settings, save } = useSetting();
  const { show } = useToast();
  const [rows, setRows] = useState<Row[]>([]);
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- copy server list into editable rows
    if (data) setRows(data.medicines);
  }, [data]);

  const kept = rows.filter((r) => !r.removed).length;
  const changes = rows.some((r) => r.removed || r.dirty) || photos.some((p) => p.blob || p.name.trim());

  async function saveAll() {
    setBusy(true);
    let needsName = 0;
    try {
      for (const r of rows) {
        if (r.removed) await api.medicines.remove(r.id);
        else if (r.dirty) await api.medicines.update(r.id, { name: r.name, dose: r.dose, schedule: r.schedule });
      }
      for (const p of photos) {
        if (p.blob) {
          const res = await api.medicines.addPhoto(p.blob, p.name.trim());
          if (res.needs_name) needsName++;
        } else if (p.name.trim()) await api.medicines.add({ name: p.name.trim() });
      }
      photos.forEach((p) => p.url?.startsWith("blob:") && URL.revokeObjectURL(p.url));
      setPhotos([]);
      await reload();
      show({
        tone: "success",
        message: needsName ? `Saved. Tap Edit to type the name for ${needsName} photo${needsName > 1 ? "s" : ""}.` : "Your medicines are saved.",
      });
    } catch {
      show({ tone: "error", message: "Could not save everything. Check your internet and try again." });
    } finally {
      setBusy(false);
    }
  }

  const saveButton = (
    <Button icon={Check} full loading={busy} disabled={!changes} onClick={saveAll}>
      Save my medicines
    </Button>
  );

  return (
    <div>
      <PageHeader title="My medicines" back="/home" />
      <p className="text-muted">We check every scan against these medicines and warn you about food mix-ups.</p>
      <Link
        href="/medicines/check"
        className="card mt-4 flex items-center gap-4 p-4 transition-colors hover:border-primary"
      >
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-primary text-on-primary">
          <ScanSearch aria-hidden className="size-6" />
        </span>
        <span className="flex-1">
          <span className="block font-heading text-h3 font-semibold">Check any medicine</span>
          <span className="block text-small text-muted">Scan the box, strip or prescription to see side effects and which foods to avoid.</span>
        </span>
        <ChevronRight aria-hidden className="size-5 text-muted" />
      </Link>
      <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start">
        <div>
          {settings && (
            <div className="flex items-center gap-3 lg:hidden">
              <TriangleAlert aria-hidden className="size-5" />
              <span className="flex-1 font-medium">Warn me after each scan</span>
              <Toggle checked={settings.warn_after_scan} onChange={(v) => save("warn_after_scan", v)} label="Warn me after each scan" />
            </div>
          )}
          <h2 className="mt-4 font-heading text-h3 font-semibold lg:mt-0">Your medicines ({kept})</h2>
          {error && !data && <ErrorNote message={error.message} onRetry={reload} />}
          {loading && !data && <Skeleton className="mt-3 h-48" />}
          <ul className="mt-3 space-y-3">
            <AnimatePresence initial={true}>
              {rows.map((m, i) => (
                <motion.li key={m.id} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0, transition: { delay: i * 0.05 } }}>
                  <MedicineRow m={m} onChange={(n) => setRows((rs) => rs.map((r) => (r.id === n.id ? n : r)))} />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {data && rows.length === 0 && <p className="card mt-3 p-4 text-muted">No medicines yet. Add photos or type a name.</p>}
          {settings && (
            <div className="mt-4 hidden items-center gap-3 lg:flex">
              <TriangleAlert aria-hidden className="size-5" />
              <span className="flex-1 font-medium">Warn me after each scan</span>
              <Toggle checked={settings.warn_after_scan} onChange={(v) => save("warn_after_scan", v)} label="Warn me after each scan" />
            </div>
          )}
        </div>
        <div className="space-y-4">
          <MedicinePhotoPicker photos={photos} onChange={setPhotos} />
          <Disclaimer />
          <div className="hidden lg:block">{saveButton}</div>
        </div>
      </div>
      <StickyBar desktopInline={false}>{saveButton}</StickyBar>
    </div>
  );
}
