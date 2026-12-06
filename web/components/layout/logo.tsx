import { Leaf } from "lucide-react";
import { cn } from "@/lib/cn";

export function Logo({ size = "md", className }: { size?: "md" | "lg"; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span
        className={cn(
          "grid shrink-0 place-items-center rounded-[12px] bg-primary text-on-primary",
          size === "lg" ? "size-14 rounded-[14px]" : "size-10",
        )}
      >
        <Leaf aria-hidden className={size === "lg" ? "size-7" : "size-5"} />
      </span>
      <span className={cn("font-heading font-bold tracking-tight", size === "lg" ? "text-h1" : "text-h3")}>Fruvanta AI</span>
    </span>
  );
}
