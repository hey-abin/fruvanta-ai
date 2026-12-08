"use client";

import Link from "next/link";
import { CircleCheck, Pill } from "lucide-react";
import type { MedicineNote } from "@/lib/api";
import { cn } from "@/lib/cn";
import { VERDICT, VerdictChip } from "@/components/medicines/medicine-info";

/** "Is this food OK with my medicines?" for one scanned item. Problems first, the all-clear in one line. */
export function MedicineNotes({ notes, food, compact = false }: { notes?: MedicineNote[]; food: string; compact?: boolean }) {
  if (!notes?.length) return null;
  const problems = notes.filter((n) => n.verdict !== "ok");
  const fine = notes.filter((n) => n.verdict === "ok");
  return (
    <div className={cn("space-y-2", compact ? "mt-3" : "")}>
      {problems.map((n) => (
        <div key={n.medicine} role="alert" className={cn("rounded-[12px] border p-3", VERDICT[n.verdict].chip)}>
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 font-semibold text-main">
              <Pill aria-hidden className="size-4" />
              {n.verdict === "avoid" ? `Avoid ${food} with ${n.medicine}` : `Limit ${food} with ${n.medicine}`}
            </span>
            <VerdictChip verdict={n.verdict} />
          </div>
          <p className="mt-1 text-small text-main">{n.why}</p>
          <p className="mt-1 text-xsmall text-muted">
            {n.source === "ai" ? "From the medicine's official label, explained by AI." : `Source: ${n.source}`} Not medical advice.
          </p>
        </div>
      ))}
      {fine.length > 0 && (
        <p className="flex items-start gap-2 text-small text-fresh-text">
          <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>
            OK with {fine.map((n) => n.medicine).join(", ")}.{" "}
            <Link href="/medicines" className="font-semibold underline-offset-4 hover:underline">
              Your medicines
            </Link>
          </span>
        </p>
      )}
    </div>
  );
}
