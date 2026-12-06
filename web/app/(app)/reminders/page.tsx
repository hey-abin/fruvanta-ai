"use client";

import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlarmClock, Bell, Check, ChefHat, Clock, Info, Pill, Trash2, X, type LucideIcon } from "lucide-react";
import { api, type Reminder } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { relativeDay } from "@/lib/format";
import { useSetting } from "@/components/food/settings-toggles";
import { useToast } from "@/components/providers/toast";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState, ErrorNote, Skeleton } from "@/components/ui/feedback";
import { Toggle } from "@/components/ui/form";
import { cn } from "@/lib/cn";

const KIND: Record<Reminder["kind"], { icon: LucideIcon; cls: string }> = {
  soon: { icon: AlarmClock, cls: "bg-soon-soft text-soon-text" },
  spoiled: { icon: Trash2, cls: "bg-spoiled-soft text-spoiled-text" },
  info: { icon: Info, cls: "bg-info-soft text-info-text" },
};

function ReminderCard({ r, onAct, busy }: { r: Reminder; onAct?: (a: "eaten" | "thrown" | "snooze" | "dismiss") => void; busy?: string | null }) {
  const k = KIND[r.kind];
  const today = /today/i.test(r.text);
  return (
    <div className="card p-4">
      <div className="flex gap-3">
        <span className={cn("grid size-11 shrink-0 place-items-center rounded-[12px]", k.cls)}>
          <k.icon aria-hidden className="size-6" />
        </span>
        <div className="min-w-0">
          <p className="font-medium">{r.text}</p>
          <p className="text-small text-muted">{relativeDay(r.created_at, true)}</p>
        </div>
      </div>
      {onAct && r.kind !== "info" && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {r.kind === "spoiled" ? (
            <>
              <Button size="sm" icon={Trash2} loading={busy === "thrown"} onClick={() => onAct("thrown")}>
                Throw out
              </Button>
              <Button size="sm" variant="secondary" icon={X} loading={busy === "dismiss"} onClick={() => onAct("dismiss")}>
                Not now
              </Button>
            </>
          ) : (
            <>
              <ButtonLink size="sm" href="/recipes" icon={ChefHat}>
                Find a recipe
              </ButtonLink>
              {today ? (
                <Button size="sm" variant="secondary" icon={Check} loading={busy === "eaten"} onClick={() => onAct("eaten")}>
                  Mark as eaten
                </Button>
              ) : (
                <Button size="sm" variant="secondary" icon={Clock} loading={busy === "snooze"} onClick={() => onAct("snooze")}>
                  Snooze
                </Button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function RemindersPage() {
  const { data, setData, error, loading, reload } = useApi("/reminders", api.reminders.list);
  const { settings, save } = useSetting();
  const { show } = useToast();
  const [busy, setBusy] = useState<{ id: number; a: string } | null>(null);

  async function act(r: Reminder, a: "eaten" | "thrown" | "snooze" | "dismiss") {
    setBusy({ id: r.id, a });
    try {
      await api.reminders.act(r.id, a);
      setData((d) => d && { today: d.today.filter((x) => x.id !== r.id), earlier: [{ ...r, state: a }, ...d.earlier] });
      show({ tone: "success", message: { eaten: "Marked as eaten. Well done!", thrown: "Marked as thrown away.", snooze: "We will remind you tomorrow.", dismiss: "Okay, not now." }[a] });
    } catch {
      show({ tone: "error", message: "Could not update. Try again." });
    } finally {
      setBusy(null);
    }
  }

  const n = data?.today.length ?? 0;
  const settingsCard = settings && (
    <section aria-labelledby="rs-h" className="card self-start p-4">
      <h2 id="rs-h" className="font-medium">
        Reminder settings
      </h2>
      <ul className="mt-1">
        {[
          { key: "daily_reminder" as const, icon: Bell, label: `Daily reminder at ${settings.daily_time === "08:00" ? "8:00 AM" : settings.daily_time}` },
          { key: "warn_before" as const, icon: AlarmClock, label: "Warn me 1 day before" },
          { key: "medicine_alerts" as const, icon: Pill, label: "Medicine mix-up alerts" },
        ].map((s) => (
          <li key={s.key} className="flex items-center gap-3">
            <s.icon aria-hidden className="size-5 shrink-0" />
            <span className="flex-1">{s.label}</span>
            <Toggle checked={settings[s.key]} onChange={(v) => save(s.key, v)} label={s.label} />
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <div>
      <header className="mb-4">
        <h1 className="font-heading text-h1 font-bold">Reminders</h1>
        <p className="text-muted lg:hidden">{data ? (n ? `${n} ${n === 1 ? "thing needs" : "things need"} you today` : "All done for today") : " "}</p>
      </header>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
        <div>
          {error && !data && <ErrorNote message={error.message} onRetry={reload} />}
          <h2 className="font-heading text-h3 font-semibold">Today</h2>
          {loading && !data && <Skeleton className="mt-3 h-40" />}
          <ul className="mt-3 space-y-3">
            <AnimatePresence initial={true} mode="popLayout">
              {data?.today.map((r, i) => (
                <motion.li
                  key={r.id}
                  layout
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0, transition: { delay: i * 0.05 } }}
                  exit={{ opacity: 0, x: 60, transition: { duration: 0.25 } }}
                >
                  <ReminderCard r={r} busy={busy?.id === r.id ? busy.a : null} onAct={(a) => act(r, a)} />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {data && n === 0 && (
            <EmptyState icon={Check} title="You're all caught up" text="Nothing needs you today. We will remind you when food needs eating." action={<ButtonLink href="/my-food" variant="secondary" full>See My Food</ButtonLink>} />
          )}
          {!!data?.earlier.length && (
            <>
              <h2 className="mt-6 font-heading text-h3 font-semibold">Earlier</h2>
              <ul className="mt-3 space-y-3">
                {data.earlier.map((r) => (
                  <li key={r.id} className="opacity-90">
                    <ReminderCard r={{ ...r, kind: r.kind === "info" ? "info" : r.kind }} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        {settingsCard}
      </div>
      <p className="mt-6 text-center text-small text-muted">
        Reminders show here in the app. <Link href="/profile" className="font-semibold text-primary-text">Notification settings</Link>
      </p>
    </div>
  );
}
