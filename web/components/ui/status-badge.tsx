import { AlarmClock, Check, TriangleAlert, X } from "lucide-react";
import type { Status } from "@/lib/api";
import { cn } from "@/lib/cn";

const MAP = {
  fresh: { word: "Fresh", Icon: Check, cls: "border-fresh bg-fresh-soft text-fresh-text" },
  soon: { word: "Use soon", Icon: AlarmClock, cls: "border-soon bg-soon-soft text-soon-text" },
  spoiled: { word: "Spoiled", Icon: X, cls: "border-spoiled bg-spoiled-soft text-spoiled-text" },
  unknown: { word: "Not recognised", Icon: TriangleAlert, cls: "border-soon bg-soon-soft text-soon-text" },
} as const;

/** Status is always colour + icon + word. */
export function StatusBadge({ status, size = "sm", className }: { status: Status | "unknown"; size?: "sm" | "lg"; className?: string }) {
  const { word, Icon, cls } = MAP[status];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border font-medium",
        size === "lg" ? "px-4 py-1.5 text-h3 font-heading" : "px-2.5 py-0.5 text-small",
        cls,
        className,
      )}
    >
      <Icon aria-hidden className={size === "lg" ? "size-5" : "size-4"} strokeWidth={2.5} />
      {word}
    </span>
  );
}
