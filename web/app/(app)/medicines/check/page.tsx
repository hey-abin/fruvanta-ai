"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Camera, Pill, Plus, RefreshCw, Search, Upload } from "lucide-react";
import { api, ApiError, type MedicineInfo } from "@/lib/api";
import { shrinkImage } from "@/lib/image";
import { PageHeader } from "@/components/layout/page-header";
import { StickyBar } from "@/components/layout/sticky-bar";
import { MedicineInfoView } from "@/components/medicines/medicine-info";
import { useToast } from "@/components/providers/toast";
import { Button } from "@/components/ui/button";
import { AlertBox } from "@/components/ui/feedback";
import { Input } from "@/components/ui/form";

const STAGES = ["Reading every clue on the pack", "Finding the official drug label", "Explaining it in simple words"];

/** Estimated progress while the AI and the drug label lookup run (usually 10–20 s). */
function Progress() {
  const [p, setP] = useState(4);
  useEffect(() => {
    const t0 = Date.now();
    const t = setInterval(() => setP(Math.min(94, Math.round(94 * (1 - Math.exp(-(Date.now() - t0) / 7000))))), 200);
    return () => clearInterval(t);
  }, []);
  const stage = p < 35 ? 0 : p < 70 ? 1 : 2;
  return (
    <div className="card p-4" aria-live="polite">
      <div className="flex items-center justify-between text-small">
        <span className="font-medium">{STAGES[stage]}…</span>
        <span className="font-semibold tabular-nums">{p}%</span>
      </div>
      <div role="progressbar" aria-label="Checking the medicine" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p} className="mt-2 h-3 overflow-hidden rounded-full bg-subtle">
        <motion.div className="relative h-full overflow-hidden rounded-full bg-primary" animate={{ width: `${p}%` }} transition={{ duration: 0.3 }}>
          <span aria-hidden className="progress-shine absolute inset-0" />
        </motion.div>
      </div>
      <p className="mt-2 text-small text-muted">This can take up to 20 seconds.</p>
    </div>
  );
}

export default function CheckMedicinePage() {
  const router = useRouter();
  const { show } = useToast();
  const camera = useRef<HTMLInputElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<MedicineInfo | null>(null);
  const [saving, setSaving] = useState(false);

  async function run(input: { photo?: Blob; name?: string }) {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const res = await api.medicines.analyse(input);
      setInfo(res.analysis);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not check this medicine. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function pick(file?: File) {
    if (!file) return;
    if (preview) URL.revokeObjectURL(preview);
    setPreview(URL.createObjectURL(file));
    run({ photo: await shrinkImage(file, 1600, 0.9), name: name.trim() || undefined });
  }

  async function add() {
    if (!info) return;
    setSaving(true);
    try {
      const label = [info.brand && info.brand.toLowerCase() !== info.generic.toLowerCase() ? info.brand : null, info.generic].filter(Boolean).join(" · ");
      await api.medicines.add({ name: info.generic, dose: info.strength ?? "", schedule: "", info });
      show({ tone: "success", message: `${label} added. We will now check your scans against it.` });
      router.push("/medicines");
    } catch (e) {
      show({ tone: "error", message: e instanceof ApiError ? e.message : "Could not add it. Try again." });
      setSaving(false);
    }
  }

  const addButton = info && (
    <Button icon={Plus} full loading={saving} onClick={add}>
      Add to my medicines
    </Button>
  );

  return (
    <div>
      <PageHeader title="Check a medicine" back="/medicines" />
      <p className="text-muted">Photo of the box, strip, bottle or prescription, or just type the name. We find the medicine, its side effects and which foods to watch.</p>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start">
        <div className="space-y-3">
          <div className="card overflow-hidden p-3">
            <div className="relative grid aspect-[4/3] place-items-center overflow-hidden rounded-[12px] border-2 border-dashed border-line bg-subtle">
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element -- local blob preview
                <img src={preview} alt="Your medicine photo" className="absolute inset-0 size-full object-contain" />
              ) : (
                <div className="text-center text-muted">
                  <span className="mx-auto grid size-16 place-items-center rounded-full bg-primary-soft text-primary-text">
                    <Pill aria-hidden className="size-8" />
                  </span>
                  <p className="mt-2 text-small">Any side of the pack with a name on it</p>
                </div>
              )}
              {busy && preview && <span aria-hidden className="scan-line absolute inset-x-3 h-1 rounded-full bg-accent shadow-[0_0_18px_4px_var(--brand-accent)]" />}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button icon={Camera} onClick={() => camera.current?.click()} disabled={busy}>
                Take photo
              </Button>
              <Button variant="secondary" icon={Upload} onClick={() => upload.current?.click()} disabled={busy}>
                Upload
              </Button>
            </div>
            <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => pick(e.target.files?.[0])} />
            <input ref={upload} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
          </div>

          <form
            className="card flex items-end gap-2 p-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim().length >= 2) run({ name: name.trim() });
            }}
          >
            <Input label="Or type the name" icon={Search} placeholder="e.g. Dolo 650, Metformin" value={name} onChange={(e) => setName(e.target.value)} className="flex-1" />
            <Button type="submit" disabled={busy || name.trim().length < 2}>
              Check
            </Button>
          </form>

          {busy && <Progress />}
          {error && (
            <AlertBox tone="danger" title="Could not check it" role="alert">
              {error}
            </AlertBox>
          )}
          {info && <div className="hidden lg:block">{addButton}</div>}
        </div>

        <AnimatePresence mode="wait">
          {info ? (
            <motion.div key="info" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <MedicineInfoView info={info} />
              <Button variant="ghost" icon={RefreshCw} className="mt-3" onClick={() => { setInfo(null); setPreview(null); setName(""); }}>
                Check another medicine
              </Button>
            </motion.div>
          ) : (
            !busy && (
              <motion.ol key="how" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="card hidden space-y-3 p-4 lg:block">
                {["We read the brand, the medicine inside, the strength and any other clue.", "We open the official drug label for that medicine.", "We tell you the side effects in simple words, and which foods to avoid or limit."].map((t, i) => (
                  <li key={t} className="flex gap-3">
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary-soft font-semibold text-primary-text">{i + 1}</span>
                    <span>{t}</span>
                  </li>
                ))}
              </motion.ol>
            )
          )}
        </AnimatePresence>
      </div>
      {info && <StickyBar desktopInline={false}>{addButton}</StickyBar>}
    </div>
  );
}
