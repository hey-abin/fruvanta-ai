"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { motion } from "motion/react";
import { AlarmClock, Check, ChevronRight, Refrigerator, ScanLine, Trash2, type LucideIcon } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { relativeDay, shortDate } from "@/lib/format";
import { PageHeader } from "@/components/layout/page-header";
import { StickyBar } from "@/components/layout/sticky-bar";
import { useToast } from "@/components/providers/toast";
import { Button } from "@/components/ui/button";
import { Photo } from "@/components/ui/cards";
import { ErrorNote, Skeleton } from "@/components/ui/feedback";
import { Stagger, StaggerItem } from "@/components/ui/motion";
import { StatusBadge } from "@/components/ui/status-badge";
import { cn } from "@/lib/cn";

function Tile({ icon: Icon, value, label, cls }: { icon: LucideIcon; value: string; label: string; cls: string }) {
  return (
    <StaggerItem className={cn("rounded-[12px] p-3", cls)}>
      <p className="flex items-center gap-1 font-heading text-h3 font-bold">
        <Icon aria-hidden className="size-5" /> {value}
      </p>
      <p className="text-small">{label}</p>
    </StaggerItem>
  );
}

export default function FoodDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { show } = useToast();
  const { data, error, reload } = useApi(`/foods/${id}`, () => api.foods.get(id));
  const [busy, setBusy] = useState<"eaten" | "thrown" | null>(null);
  const item = data?.item;

  async function close(action: "eaten" | "thrown") {
    if (!item) return;
    setBusy(action);
    try {
      await (action === "eaten" ? api.foods.eaten(item.id) : api.foods.thrown(item.id));
      show({ tone: "success", message: action === "eaten" ? `Great! ${item.name} marked as eaten.` : `${item.name} marked as thrown away.` });
      router.push("/my-food");
    } catch (e) {
      show({ tone: "error", message: e instanceof ApiError ? e.message : "Could not update. Try again." });
      setBusy(null);
    }
  }

  const active = item?.state === "active";
  const actions = item && active && (
    <div className="grid gap-2 lg:grid-cols-2">
      <Button icon={Check} full loading={busy === "eaten"} disabled={!!busy} onClick={() => close("eaten")}>
        Mark as eaten
      </Button>
      <Button variant="danger" icon={Trash2} full loading={busy === "thrown"} disabled={!!busy} onClick={() => close("thrown")}>
        Mark as thrown
      </Button>
    </div>
  );

  const daysLabel = item ? (item.status === "spoiled" ? "Now" : item.days_left === 0 ? "Today" : `${item.days_left} days`) : "";

  return (
    <div>
      <PageHeader title="Food details" back="/my-food" />
      {error && !item && <ErrorNote message={error.status === 404 ? "We could not find this food." : error.message} onRetry={reload} />}
      {!item && !error && <Skeleton className="aspect-[4/3] lg:h-96" />}
      {item && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
          <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="relative">
            <Photo src={item.image} alt={`Photo of ${item.name.toLowerCase()}`} priority sizes="(min-width:1024px) 560px, 100vw" className="aspect-[358/260] w-full rounded-[16px] lg:aspect-square" />
            <StatusBadge status={item.status} size="lg" className="absolute right-3 top-3 shadow" />
          </motion.div>
          <div>
            <h2 className="font-heading text-h1 font-bold">{item.name}</h2>
            <p className="text-muted">
              {item.quantity} {item.quantity === 1 ? item.food : item.name.toLowerCase()} · Added {relativeDay(item.added_at).toLowerCase()}
            </p>
            <Stagger className="mt-4 grid grid-cols-3 gap-2">
              <Tile icon={AlarmClock} value={daysLabel} label="Days left" cls={item.status === "fresh" ? "bg-fresh-soft text-fresh-text" : item.status === "soon" ? "bg-soon-soft text-soon-text" : "bg-spoiled-soft text-spoiled-text"} />
              <Tile icon={Refrigerator} value={item.place ?? "—"} label="Best place" cls="bg-fresh-soft text-fresh-text" />
              <Tile icon={ScanLine} value={item.confidence ? `${item.confidence}%` : "—"} label="AI sure" cls="bg-info-soft text-info-text" />
            </Stagger>

            {item.storage && (
              <div className="card mt-4 flex gap-3 p-4">
                <span className="grid size-12 shrink-0 place-items-center rounded-[12px] bg-primary-soft text-primary-text">
                  <Refrigerator aria-hidden className="size-6" />
                </span>
                <div>
                  <p className="text-small text-muted">Storage tip</p>
                  <p className="font-medium">{item.storage.title}</p>
                  <p className="mt-1 text-muted">{item.storage.text}</p>
                  <Link href="/recipes" className="mt-1 inline-flex min-h-12 items-center gap-1 font-semibold text-primary-text">
                    Recipes for {item.name.toLowerCase()} <ChevronRight aria-hidden className="size-4" />
                  </Link>
                </div>
              </div>
            )}

            <h3 className="mt-6 font-heading text-h3 font-semibold">History</h3>
            <Stagger as="ul" className="card mt-2 divide-y divide-line px-3">
              {item.history?.map((h) => (
                <StaggerItem as="li" key={h.id} className="flex min-h-16 items-center gap-3 py-2">
                  <span className="shrink-0 rounded-[8px] bg-subtle px-2 py-1 text-small">{shortDate(h.date)}</span>
                  <span className="min-w-0 flex-1">{h.text}</span>
                  <StatusBadge status={h.status} />
                </StaggerItem>
              ))}
            </Stagger>
            {!active && <p className="mt-4 rounded-[12px] bg-subtle p-4 text-muted">This food is done ({item.state}).</p>}
            <div className="mt-6 hidden lg:block">{actions}</div>
          </div>
        </div>
      )}
      {actions && <StickyBar desktopInline={false} tall>{actions}</StickyBar>}
    </div>
  );
}
