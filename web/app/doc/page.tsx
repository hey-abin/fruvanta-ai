import type { Metadata } from "next";
import {
  Apple,
  ArrowDown,
  ArrowRight,
  Bell,
  Boxes,
  ChartColumn,
  ChefHat,
  Cpu,
  Database,
  FileCode,
  HeartPulse,
  Pill,
  Refrigerator,
  Salad,
  ScanLine,
  ShieldCheck,
  Terminal,
  UserRound,
  WifiOff,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { cn } from "@/lib/cn";
import { GLOSSARY, MODULES, NOT_IN_DB, OVERVIEW, PARTS, SETUP, TABLES, type Kind, type Module, type Node, type SetupStep, type Stage, type Step } from "./content";

// Public, but not linked from the app and kept out of search engines.
export const metadata: Metadata = {
  title: "How it works",
  description: "Every Fruvanta AI module in simple steps, and how to run the project on your own computer.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-static";

const ICONS: Record<string, LucideIcon> = {
  UserRound, ScanLine, Apple, Boxes, ShieldCheck, Refrigerator, Bell, Pill, HeartPulse, ChefHat, Salad, ChartColumn, WifiOff,
};

const KIND: Record<Kind, { box: string; tag: string; word: string }> = {
  in: { box: "border-info bg-info-soft", tag: "text-info-text", word: "Input" },
  step: { box: "border-line bg-card", tag: "text-muted", word: "Code" },
  ai: { box: "border-accent bg-accent-soft", tag: "text-main", word: "AI" },
  store: { box: "border-primary bg-primary-soft", tag: "text-primary-text", word: "Data store" },
  out: { box: "border-fresh bg-fresh-soft", tag: "text-fresh-text", word: "Output" },
};

function Arrow({ down }: { down?: boolean }) {
  return (
    <span aria-hidden className="flex shrink-0 items-center justify-center text-muted">
      <ArrowDown className={cn("size-5", !down && "md:hidden")} strokeWidth={2.5} />
      {!down && <ArrowRight className="hidden size-5 md:block" strokeWidth={2.5} />}
    </span>
  );
}

/** Boxes joined by arrows: top-to-bottom on phones, left-to-right on wide screens. */
function Flow({ steps, label }: { steps: Step[]; label: string }) {
  return (
    <ol aria-label={label} className="flex flex-col gap-1.5 md:flex-row md:items-stretch">
      {steps.map((s, i) => (
        <li key={s.label} className="contents">
          {i > 0 && <Arrow />}
          <div className={cn("flex min-w-0 flex-1 flex-col justify-center rounded-[12px] border-2 px-3 py-2", KIND[s.kind].box)}>
            <span className={cn("text-[11px] font-semibold uppercase tracking-wide", KIND[s.kind].tag)}>{KIND[s.kind].word}</span>
            <span className="text-small font-semibold leading-snug">{s.label}</span>
            {s.sub && <span className="text-xsmall text-muted">{s.sub}</span>}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Steps inside steps inside steps, numbered 1 → 1.1 → 1.1.1. */
function Steps({ nodes, prefix }: { nodes: Node[]; prefix: string }) {
  return (
    <ol className={cn("space-y-2", prefix && "mt-2 border-l-2 border-line pl-4")}>
      {nodes.map((n, i) => {
        const num = `${prefix}${i + 1}`;
        return (
          <li key={num} className="text-small">
            <div className="flex gap-2">
              <span
                className={cn(
                  "mt-0.5 shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-tight",
                  prefix.split(".").length === 1 ? "bg-primary text-on-primary" : prefix.split(".").length === 2 ? "bg-primary-soft text-primary-text" : "bg-subtle text-muted",
                )}
              >
                {num}
              </span>
              <span className={cn(n.sub && "font-semibold")}>{n.t}</span>
            </div>
            {n.sub && <Steps nodes={n.sub} prefix={`${num}.`} />}
          </li>
        );
      })}
    </ol>
  );
}

function StageCard({ s, n }: { s: Stage; n: number }) {
  return (
    <article className={cn("rounded-[14px] border-2 p-4", s.kind === "ai" ? "border-accent/70" : s.kind === "store" ? "border-primary/60" : "border-line")}>
      <header>
        <p className={cn("text-[11px] font-semibold uppercase tracking-wide", KIND[s.kind].tag)}>
          Stage {n} · {KIND[s.kind].word}
        </p>
        <h4 className="font-heading text-h3 font-semibold leading-snug">{s.algo}</h4>
        <p className="mt-0.5 text-small text-muted">{s.idea}</p>
      </header>
      <div className="mt-3">
        <Steps nodes={s.steps} prefix="" />
      </div>
      <p className="mt-3 flex items-start gap-1.5 border-t border-line pt-2 text-xsmall text-muted">
        <Wrench aria-hidden className="mt-0.5 size-3.5 shrink-0" />
        <span>
          Runs on: <span className="font-semibold text-main">{s.by}</span>
        </span>
      </p>
    </article>
  );
}

function Box({ title, items, tone }: { title: string; items: string[]; tone: string }) {
  return (
    <div className={cn("rounded-[12px] border-2 p-4", tone)}>
      <h4 className="font-heading font-semibold">{title}</h4>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-small">
        {items.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
    </div>
  );
}

function ModuleCard({ m, n }: { m: Module; n: number }) {
  const Icon = ICONS[m.icon] ?? Cpu;
  const flow: Step[] = [
    { label: m.input[0], kind: "in" },
    ...m.stages.map((s) => ({ label: s.algo, kind: s.kind })),
    { label: m.output[0], kind: "out" },
  ];
  return (
    <section id={m.id} aria-labelledby={`${m.id}-h`} className="card scroll-mt-6 p-5 lg:p-6">
      <header className="flex items-start gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-[12px] bg-primary-soft text-primary-text">
          <Icon aria-hidden className="size-6" />
        </span>
        <div>
          <p className="text-small font-semibold text-primary-text">Module {n}</p>
          <h3 id={`${m.id}-h`} className="font-heading text-h2 font-bold leading-tight">
            {m.title}
          </h3>
          <p className="mt-1 text-muted">{m.short}</p>
        </div>
      </header>

      <div className="mt-5">
        <h4 className="mb-2 text-small font-semibold text-muted">Data flow at a glance</h4>
        <Flow steps={flow} label={`${m.title}: data flow`} />
      </div>

      <h4 className="mb-2 mt-6 text-small font-semibold text-muted">Step by step</h4>
      <div className="mx-auto flex max-w-4xl flex-col gap-2">
        <Box title="Input" items={m.input} tone="border-info bg-info-soft/50" />
        {m.stages.map((s, i) => (
          <div key={s.algo} className="contents">
            <Arrow down />
            <StageCard s={s} n={i + 1} />
          </div>
        ))}
        <Arrow down />
        <Box title="Output" items={m.output} tone="border-fresh bg-fresh-soft/50" />
        <div className="mt-2 rounded-[12px] bg-subtle p-4">
          <h4 className="flex items-center gap-2 font-heading font-semibold">
            <Wrench aria-hidden className="size-4 text-primary-text" /> What we use to do this
          </h4>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-small">
            {m.tools.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
      </div>

      <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xsmall text-muted">
        <FileCode aria-hidden className="size-4" />
        {m.files.map((f) => (
          <code key={f} className="rounded bg-subtle px-1.5 py-0.5">
            {f}
          </code>
        ))}
        {m.tables && (
          <span className="inline-flex items-center gap-1">
            <Database aria-hidden className="size-4" /> Tables:{" "}
            {m.tables.map((t) => (
              <a key={t} href={`#table-${t}`} className="font-semibold text-primary-text">
                {t}
              </a>
            ))}
          </span>
        )}
      </p>
    </section>
  );
}

function Commands({ label, lines }: { label: string; lines: string[] }) {
  return (
    <div className="mt-2">
      <p className="text-xsmall font-semibold text-muted">{label}</p>
      <pre className="mt-1 overflow-x-auto rounded-[10px] bg-[#1f2a24] px-3 py-2 text-[13px] leading-relaxed text-[#e8f3ec]">
        <code>{lines.join("\n")}</code>
      </pre>
    </div>
  );
}

function SetupCard({ s, n }: { s: SetupStep; n: number }) {
  return (
    <li className="card flex gap-3 p-4">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary font-semibold text-on-primary">{n}</span>
      <div className="min-w-0 flex-1">
        <h3 className="font-heading text-h3 font-semibold leading-snug">{s.title}</h3>
        <p className="text-small text-muted">
          {s.text}
          {s.link && (
            <>
              {" "}
              <a href={s.link.href} target="_blank" rel="noreferrer" className="font-semibold text-primary-text underline">
                {s.link.label}
              </a>
            </>
          )}
        </p>
        {s.all && <Commands label="Windows and Mac" lines={s.all} />}
        {s.win && <Commands label="Windows (Command Prompt or VS Code terminal)" lines={s.win} />}
        {s.mac && <Commands label="Mac" lines={s.mac} />}
      </div>
    </li>
  );
}

/** user in the middle, its tables around it; food_item has its own children. */
function TableMap() {
  const box = "rounded-[10px] border-2 border-primary bg-primary-soft px-3 py-1.5 text-small font-semibold";
  return (
    <figure className="card p-5" aria-label="How the tables are linked">
      <div className="flex flex-col items-center gap-2">
        <span className={cn(box, "bg-primary text-on-primary")}>user</span>
        <ArrowDown aria-hidden className="size-5 text-muted" />
        <span className="text-xsmall text-muted">one user has many…</span>
        <div className="grid w-full max-w-2xl grid-cols-2 gap-3 sm:grid-cols-4">
          {["medicine", "scan", "food_item", "reminder"].map((t) => (
            <a key={t} href={`#table-${t}`} className={cn(box, "text-center")}>
              {t}
            </a>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-small">
          <span className={box}>food_item</span>
          <ArrowRight aria-hidden className="size-5 text-muted" />
          <span className="text-xsmall text-muted">has many</span>
          <ArrowRight aria-hidden className="size-5 text-muted" />
          <span className={box}>food_event</span>
          <span className="text-muted">and</span>
          <span className={box}>reminder</span>
        </div>
      </div>
      <figcaption className="mt-3 text-center text-xsmall text-muted">Arrows show “belongs to” links (foreign keys).</figcaption>
    </figure>
  );
}

export default function DocPage() {
  return (
    <div className="min-h-dvh bg-page">
      <div className="mx-auto max-w-6xl px-4 pb-16 pt-6 lg:px-8">
        <Logo />

        <header className="mt-8 lg:mt-12">
          <p className="font-semibold text-primary-text">Project documentation · for students</p>
          <h1 className="font-heading text-h1 font-bold lg:text-display">How Fruvanta AI works</h1>
          <p className="mt-3 max-w-3xl text-body-lg text-muted">
            Each module is shown the same way: <strong className="text-main">input</strong> → a few simple{" "}
            <strong className="text-main">stages</strong> → <strong className="text-main">output</strong>, and which tool or AI runs
            each stage. At the bottom you will find how to run the project on your own computer.
          </p>
        </header>

        {/* ------------------------------------------------ big picture */}
        <section aria-labelledby="big-h" className="mt-10">
          <h2 id="big-h" className="font-heading text-h2 font-bold">
            1. The big picture
          </h2>
          <p className="mt-1 text-muted">Every action travels along these arrows and back.</p>
          <div className="card mt-4 p-5">
            <Flow steps={OVERVIEW} label="How the parts connect" />
            <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {PARTS.map((p) => (
                <li key={p.name} className="rounded-[12px] border border-line p-3">
                  <span className="font-semibold">{p.name}</span> <span className="text-xsmall text-muted">· {p.where}</span>
                  <span className="block text-small text-muted">{p.text}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-4 rounded-[12px] border border-line bg-card p-4 text-small">
            <p className="font-semibold">How to read the diagrams</p>
            <ul className="mt-2 flex flex-wrap gap-2 text-xsmall">
              {(Object.keys(KIND) as Kind[]).map((k) => (
                <li key={k} className={cn("rounded-full border-2 px-2.5 py-0.5 font-medium", KIND[k].box)}>
                  {{ in: "Input: what goes in", step: "Code: fixed steps written in Python", ai: "AI: a trained model (Gemini, ConvNeXt or YOLO)", store: "Data store: saved data", out: "Output: what comes out" }[k]}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ------------------------------------------------ contents */}
        <nav aria-labelledby="toc-h" className="mt-10">
          <h2 id="toc-h" className="font-heading text-h2 font-bold">
            2. The modules
          </h2>
          <ol className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {MODULES.map((m, i) => {
              const Icon = ICONS[m.icon] ?? Cpu;
              return (
                <li key={m.id}>
                  <a href={`#${m.id}`} className="flex min-h-12 items-center gap-3 rounded-[12px] border border-line bg-card px-3 py-2 hover:border-primary">
                    <Icon aria-hidden className="size-5 shrink-0 text-primary-text" />
                    <span className="text-small font-medium">
                      {i + 1}. {m.title}
                    </span>
                  </a>
                </li>
              );
            })}
            <li>
              <a href="#tables" className="flex min-h-12 items-center gap-3 rounded-[12px] border border-line bg-card px-3 py-2 hover:border-primary">
                <Database aria-hidden className="size-5 shrink-0 text-primary-text" />
                <span className="text-small font-medium">Database tables</span>
              </a>
            </li>
            <li>
              <a href="#setup" className="flex min-h-12 items-center gap-3 rounded-[12px] border border-line bg-card px-3 py-2 hover:border-primary">
                <Terminal aria-hidden className="size-5 shrink-0 text-primary-text" />
                <span className="text-small font-medium">Run it on your computer</span>
              </a>
            </li>
          </ol>
        </nav>

        <div className="mt-6 space-y-6">
          {MODULES.map((m, i) => (
            <ModuleCard key={m.id} m={m} n={i + 1} />
          ))}
        </div>

        {/* ------------------------------------------------ database */}
        <section id="tables" aria-labelledby="tables-h" className="mt-12 scroll-mt-6">
          <h2 id="tables-h" className="font-heading text-h2 font-bold">
            3. What we store: the database
          </h2>
          <p className="mt-1 max-w-3xl text-muted">
            Six tables in PostgreSQL. Every row belongs to one user, so you only see your own data. JSON columns hold lists, like all the items
            from one scan.
          </p>
          <div className="mt-4">
            <TableMap />
          </div>
          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            {TABLES.map((t) => (
              <section key={t.name} id={`table-${t.name}`} aria-labelledby={`t-${t.name}`} className="card scroll-mt-6 overflow-hidden">
                <header className="border-b border-line bg-subtle px-4 py-3">
                  <h3 id={`t-${t.name}`} className="flex items-center gap-2 font-heading text-h3 font-semibold">
                    <Database aria-hidden className="size-5 text-primary-text" />
                    {t.name}
                  </h3>
                  <p className="text-small text-muted">
                    {t.text}
                    {t.links && <span className="block text-xsmall">Links: {t.links}</span>}
                  </p>
                </header>
                <table className="w-full text-left text-small">
                  <thead className="text-xsmall text-muted">
                    <tr>
                      <th scope="col" className="px-4 py-2 font-semibold">Column</th>
                      <th scope="col" className="px-2 py-2 font-semibold">Type</th>
                      <th scope="col" className="px-4 py-2 font-semibold">What we store</th>
                    </tr>
                  </thead>
                  <tbody>
                    {t.columns.map((c) => (
                      <tr key={c.name} className="border-t border-line align-top">
                        <td className="px-4 py-2">
                          <code className="font-semibold">{c.name}</code>
                        </td>
                        <td className="whitespace-nowrap px-2 py-2 text-muted">{c.type}</td>
                        <td className="px-4 py-2">{c.text}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            ))}
          </div>
          <div className="card mt-4 p-5">
            <h3 className="font-heading text-h3 font-semibold">Kept outside the database</h3>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {NOT_IN_DB.map((x) => (
                <li key={x.name} className="text-small">
                  <span className="font-semibold">{x.name}:</span> <span className="text-muted">{x.text}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ------------------------------------------------ glossary */}
        <section aria-labelledby="words-h" className="mt-12">
          <h2 id="words-h" className="font-heading text-h2 font-bold">
            4. Words to know
          </h2>
          <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {GLOSSARY.map((g) => (
              <div key={g.word} className="card p-3">
                <dt className="font-semibold">{g.word}</dt>
                <dd className="text-small text-muted">{g.text}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* ------------------------------------------------ setup */}
        <section id="setup" aria-labelledby="setup-h" className="mt-12 scroll-mt-6">
          <h2 id="setup-h" className="font-heading text-h2 font-bold">
            5. Run it on your own computer
          </h2>
          <p className="mt-1 max-w-3xl text-muted">
            Follow these steps in order. Type each command in a terminal and press Enter. Where Windows and Mac differ, both are shown.
          </p>
          <ol className="mt-4 space-y-3">
            {SETUP.map((s, i) => (
              <SetupCard key={s.title} s={s} n={i + 1} />
            ))}
          </ol>
          <div className="card mt-4 p-4 text-small">
            <p className="font-semibold">If something goes wrong</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
              <li>“command not found”: close the terminal and open a new one after installing, so it sees the new program.</li>
              <li>Port already in use: another copy is still running. Press Ctrl+C in its terminal, or restart VS Code.</li>
              <li>The app shows “No internet”: the API server (step 8) is not running.</li>
            </ul>
          </div>
        </section>

        <p className="mt-10 text-center text-small text-muted">
          Fruvanta gives general food and medicine information, not medical advice.
        </p>
      </div>
    </div>
  );
}
