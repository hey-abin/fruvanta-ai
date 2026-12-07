"use client";

import Image from "next/image";
import { AnimatePresence, motion } from "motion/react";
import { Eye } from "lucide-react";
import { useState } from "react";
import { Toggle } from "@/components/ui/form";

/** Result photo with "Show where AI looked" (Grad-CAM / saliency heat map) toggle. */
export function ResultPhoto({
  image,
  heatmap,
  alt,
  label = "Show where AI looked",
  defaultOn = false,
  contain = false,
}: {
  image: string | null;
  heatmap: string | null;
  alt: string;
  label?: string;
  defaultOn?: boolean;
  /** show the whole photo (letterboxed) so no numbered box is cut off */
  contain?: boolean;
}) {
  const [on, setOn] = useState(defaultOn && !!heatmap);
  const src = on && heatmap ? heatmap : image;
  return (
    <div className="card p-3">
      <div className={`relative overflow-hidden rounded-[12px] ${contain ? "aspect-square bg-[#0f1412] lg:aspect-[4/3]" : "aspect-[4/3] bg-subtle lg:aspect-[16/9]"}`}>
        <AnimatePresence initial={false}>
          {src && (
            <motion.div key={src} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }} className="absolute inset-0">
              <Image
                src={src}
                alt={on ? `Heat map over ${alt}: warm colours show where the AI looked` : alt}
                fill
                priority
                sizes="(min-width:1024px) 560px, 100vw"
                unoptimized={src.startsWith("/api/")}
                className={contain ? "object-contain" : "object-cover"}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="mt-1 flex items-center gap-2 px-1">
        <Eye aria-hidden className="size-5" />
        <span className="flex-1">{label}</span>
        <Toggle checked={on} onChange={setOn} label={label} disabled={!heatmap} />
      </div>
      {!heatmap && <p className="px-1 text-small text-muted">No heat map for this older scan.</p>}
    </div>
  );
}
