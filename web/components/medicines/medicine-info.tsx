"use client";

import Image from "next/image";
import { motion } from "motion/react";
import { Ban, CircleCheck, ExternalLink, Gauge, HeartPulse, Info, Lightbulb, ScanSearch, Siren } from "lucide-react";
import type { FoodVerdict, MedicineInfo } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { Disclaimer } from "@/components/ui/feedback";
import { Stagger, StaggerItem } from "@/components/ui/motion";

export const VERDICT: Record<FoodVerdict, { word: string; Icon: typeof Ban; chip: string; dot: string }> = {
  avoid: { word: "Avoid", Icon: Ban, chip: "border-spoiled bg-spoiled-soft text-spoiled-text", dot: "bg-spoiled" },
  limit: { word: "Limit", Icon: Gauge, chip: "border-soon bg-soon-soft text-soon-text", dot: "bg-soon" },
  ok: { word: "OK", Icon: CircleCheck, chip: "border-fresh bg-fresh-soft text-fresh-text", dot: "bg-fresh" },
};

export function VerdictChip({ verdict, className }: { verdict: FoodVerdict; className?: string }) {
  const v = VERDICT[verdict];
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-small font-medium", v.chip, className)}>
      <v.Icon aria-hidden className="size-4" strokeWidth={2.5} />
      {v.word}
    </span>
  );
}

function Section({ icon: Icon, title, tone, children }: { icon: typeof Info; title: string; tone?: "danger"; children: React.ReactNode }) {
  return (
    <section className={cn("card p-4", tone === "danger" && "border-spoiled/40")}>
      <h3 className="flex items-center gap-2 font-heading text-h3 font-semibold">
        <Icon aria-hidden className={cn("size-5", tone === "danger" ? "text-spoiled-text" : "text-primary-text")} />
        {title}
      </h3>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** Side effects + food guide for one medicine (from services/medinfo.py). */
export function MedicineInfoView({ info }: { info: MedicineInfo }) {
  const catalog = useApi("/foods/catalog", api.foods.catalog);
  const foods = catalog.data?.foods ?? [];
  const order: Record<string, number> = { avoid: 0, limit: 1, ok: 2 };
  const rows = Object.entries(info.foods)
    .filter(([, f]) => f.verdict)
    .sort(([, a], [, b]) => order[a.verdict!] - order[b.verdict!]);
  const flagged = rows.filter(([, f]) => f.verdict !== "ok");

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
      <div className="space-y-4">
        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="card p-4">
          <p className="text-small text-muted">{info.brand && info.brand.toLowerCase() !== info.generic.toLowerCase() ? info.brand : "Medicine"}</p>
          <h2 className="font-heading text-h1 font-bold leading-tight">{info.generic}</h2>
          <p className="mt-1 text-muted">{[info.strength, info.form].filter(Boolean).join(" · ")}</p>
          {info.what_for && <p className="mt-3">{info.what_for}</p>}
          {!!info.clues?.length && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-small">
              <ScanSearch aria-hidden className="size-4 text-muted" />
              <span className="text-muted">We used:</span>
              {info.clues.map((c) => (
                <span key={c} className="rounded-full bg-subtle px-2.5 py-0.5">
                  {c}
                </span>
              ))}
            </div>
          )}
        </motion.section>

        <Section icon={HeartPulse} title="Common side effects">
          {info.common_side_effects.length ? (
            <ul className="list-disc space-y-1 pl-5">
              {info.common_side_effects.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">No common side effects listed.</p>
          )}
        </Section>

        {!!info.serious_side_effects.length && (
          <Section icon={Siren} title="See a doctor right away if" tone="danger">
            <ul className="list-disc space-y-1 pl-5">
              {info.serious_side_effects.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </Section>
        )}

        {!!info.tips.length && (
          <Section icon={Lightbulb} title="Tips">
            <ul className="list-disc space-y-1 pl-5">
              {info.tips.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </Section>
        )}
      </div>

      <div className="space-y-4">
        <Section icon={Info} title="Food guide while taking it">
          <p className="text-small text-muted">
            {flagged.length
              ? `${flagged.length} of your everyday foods need care with this medicine.`
              : "None of the foods Fruvanta tracks are known to clash with this medicine."}
          </p>
          <Stagger className="mt-3 grid gap-2" delay={0.1}>
            {rows.map(([key, f]) => {
              const food = foods.find((x) => x.key === key);
              return (
                <StaggerItem key={key}>
                  <div className={cn("flex items-start gap-3 rounded-[12px] p-2", f.verdict !== "ok" && "bg-subtle")}>
                    {food?.image ? (
                      <span className="relative size-10 shrink-0 overflow-hidden rounded-[10px]">
                        <Image src={food.image} alt="" fill sizes="40px" className="object-cover" />
                      </span>
                    ) : (
                      <span className={cn("mt-1 size-3 shrink-0 rounded-full", VERDICT[f.verdict!].dot)} />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium">{food?.name ?? key}</span>
                        <VerdictChip verdict={f.verdict!} />
                      </div>
                      {f.verdict !== "ok" && f.why && <p className="mt-0.5 text-small text-muted">{f.why}</p>}
                    </div>
                  </div>
                </StaggerItem>
              );
            })}
          </Stagger>
          {!!info.other_foods.length && (
            <>
              <h4 className="mt-4 font-semibold">Other food and drinks</h4>
              <ul className="mt-2 space-y-2">
                {info.other_foods.map((o) => (
                  <li key={o.name} className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium capitalize">{o.name}</p>
                      {o.why && <p className="text-small text-muted">{o.why}</p>}
                    </div>
                    <VerdictChip verdict={o.verdict} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </Section>

        <p className="flex flex-wrap items-center gap-1 text-small text-muted">
          Source: {info.source.title}
          {info.source.url && (
            <a href={info.source.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary-text underline-offset-4 hover:underline">
              open label <ExternalLink aria-hidden className="size-3.5" />
            </a>
          )}
          {info.explained_by_ai && <span>· explained in simple words by AI</span>}
        </p>
        <Disclaimer />
      </div>
    </div>
  );
}
