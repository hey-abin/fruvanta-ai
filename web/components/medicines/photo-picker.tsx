"use client";

import { AnimatePresence, motion } from "motion/react";
import { Camera, Pill, Plus, Upload, X } from "lucide-react";
import { useId, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Photo } from "@/components/ui/cards";
import { shrinkImage } from "@/lib/image";

export type PickedPhoto = { key: string; blob: Blob | null; url: string | null; name: string; saved?: boolean };

/** Multi-photo medicine picker: thumbnails with ✕, an "Add photo" tile (camera on phones), Upload photos, Type a name. */
export function MedicinePhotoPicker({
  photos,
  onChange,
  title = "Add photos of your medicines",
}: {
  photos: PickedPhoto[];
  onChange: (p: PickedPhoto[]) => void;
  title?: string;
}) {
  const uploadRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const id = useId();

  async function addFiles(files: FileList | null) {
    if (!files?.length) return;
    const added: PickedPhoto[] = [];
    for (const f of Array.from(files)) {
      if (!f.type.startsWith("image/")) continue;
      const blob = await shrinkImage(f, 1200);
      added.push({ key: crypto.randomUUID(), blob, url: URL.createObjectURL(blob), name: "" });
    }
    onChange([...photos, ...added]);
  }

  const remove = (key: string) => {
    const p = photos.find((x) => x.key === key);
    if (p?.url?.startsWith("blob:")) URL.revokeObjectURL(p.url);
    onChange(photos.filter((x) => x.key !== key));
  };
  const rename = (key: string, name: string) => onChange(photos.map((x) => (x.key === key ? { ...x, name } : x)));
  const typeName = () => onChange([...photos, { key: crypto.randomUUID(), blob: null, url: null, name: "" }]);

  const photoCount = photos.filter((p) => p.url).length;

  return (
    <section aria-labelledby={`${id}-t`} className="card p-4">
      <h3 id={`${id}-t`} className="flex items-center gap-2 font-medium">
        <Pill aria-hidden className="size-5 text-primary-text" /> {title}
      </h3>
      <p className="mt-1 text-small text-muted">Take a clear photo of each box or strip. You can add as many as you need.</p>

      <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
        <AnimatePresence initial={false}>
          {photos.map((p) => (
            <motion.li
              key={p.key}
              layout
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              transition={{ type: "spring", stiffness: 420, damping: 30 }}
              className="flex flex-col items-center"
            >
              <div className="relative w-full">
                {p.url ? (
                  <Photo src={p.url} alt={p.name ? `Photo of ${p.name}` : "Medicine photo"} className="aspect-square w-full rounded-[12px]" />
                ) : (
                  <div className="grid aspect-square w-full place-items-center rounded-[12px] bg-primary-soft text-primary-text">
                    <Pill aria-hidden className="size-8" />
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => remove(p.key)}
                  aria-label={`Remove ${p.name || "this medicine"}`}
                  className="absolute -right-1 -top-1 grid size-9 place-items-center rounded-full bg-card text-main shadow-md ring-1 ring-line"
                >
                  <X aria-hidden className="size-5" strokeWidth={3} />
                </button>
              </div>
              <input
                value={p.name}
                onChange={(e) => rename(p.key, e.target.value)}
                placeholder={p.url ? "Name (optional)" : "Medicine name"}
                aria-label={p.url ? "Medicine name for this photo" : "Medicine name"}
                className="mt-1 min-h-10 w-full rounded-[8px] bg-transparent px-1 text-center text-small text-main placeholder:text-muted focus:bg-card focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </motion.li>
          ))}
          <motion.li layout key="add">
            <button
              type="button"
              onClick={() => cameraRef.current?.click()}
              className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-[12px] border-2 border-dashed border-primary bg-primary-soft text-small font-medium text-primary-text"
            >
              <Camera aria-hidden className="size-6" />
              Add photo
            </button>
          </motion.li>
        </AnimatePresence>
      </ul>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button type="button" variant="secondary" size="sm" icon={Upload} onClick={() => uploadRef.current?.click()}>
          Upload photos
        </Button>
        <Button type="button" variant="secondary" size="sm" icon={Plus} onClick={typeName}>
          Type a name
        </Button>
      </div>
      <p className="mt-2 text-small font-medium text-primary-text" aria-live="polite">
        {photoCount} {photoCount === 1 ? "photo" : "photos"} added
      </p>

      <input ref={uploadRef} type="file" accept="image/*" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
    </section>
  );
}
