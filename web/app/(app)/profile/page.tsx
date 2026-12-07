"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bell, ChartColumn, Globe, Info, LogOut, Moon, Palette, Pencil, Pill, Type, X } from "lucide-react";
import { api, ApiError, type Brand } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { useSetting } from "@/components/food/settings-toggles";
import { useToast } from "@/components/providers/toast";
import { useUser } from "@/components/providers/user";
import { Button } from "@/components/ui/button";
import { SettingsRow } from "@/components/ui/cards";
import { Skeleton } from "@/components/ui/feedback";
import { Input, Segmented, Toggle } from "@/components/ui/form";
import { Stagger, StaggerItem } from "@/components/ui/motion";

const BRANDS: { value: Brand; label: string; swatch: string }[] = [
  { value: "garden", label: "Garden", swatch: "#15803d" },
  { value: "berry", label: "Berry", swatch: "#7c3aed" },
  { value: "ocean", label: "Ocean", swatch: "#0f766e" },
];

export default function ProfilePage() {
  const router = useRouter();
  const { user, setUser } = useUser();
  const { settings, save } = useSetting();
  const { show } = useToast();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [help, setHelp] = useState(false);
  const home = useApi("/home", api.home);
  const health = useApi(help ? "/health" : null, api.health);

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      setUser((await api.profile.update({ name })).user);
      setEditing(false);
      show({ tone: "success", message: "Name saved." });
    } catch (err) {
      show({ tone: "error", message: err instanceof ApiError ? err.message : "Could not save." });
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await api.auth.logout().catch(() => {});
    router.replace("/login");
  }

  if (!user || !settings) return <Skeleton className="h-96" />;

  return (
    <div>
      <h1 className="mb-4 font-heading text-h1 font-bold">
        Profile<span className="hidden lg:inline"> &amp; settings</span>
      </h1>
      <Stagger className="space-y-4">
        <StaggerItem className="card p-4">
          <AnimatePresence mode="wait" initial={false}>
            {editing ? (
              <motion.form key="edit" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onSubmit={saveName} className="flex flex-col gap-3 md:flex-row md:items-end">
                <Input label="Your name" value={name} onChange={(e) => setName(e.target.value)} autoFocus className="flex-1" />
                <div className="flex gap-2">
                  <Button type="submit" loading={busy}>
                    Save
                  </Button>
                  <Button type="button" variant="ghost" icon={X} onClick={() => setEditing(false)}>
                    Cancel
                  </Button>
                </div>
              </motion.form>
            ) : (
              <motion.div key="view" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-4">
                <span className="grid size-16 shrink-0 place-items-center rounded-full bg-accent-soft font-heading text-h2 font-bold">{user.name[0]?.toUpperCase()}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-heading text-h3 font-semibold">{user.name}</p>
                  <p className="truncate text-muted">
                    {user.email}
                    <span className="hidden md:inline"> · {user.plan}</span>
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={Pencil}
                  onClick={() => {
                    setName(user.name);
                    setEditing(true);
                  }}
                >
                  Edit<span className="sr-only"> your name</span>
                </Button>
              </motion.div>
            )}
          </AnimatePresence>
        </StaggerItem>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
          <StaggerItem>
            <h2 className="mb-2 text-small text-muted">App settings</h2>
            <div className="card divide-y divide-line overflow-hidden">
              <SettingsRow icon={Globe} label="Language" value={settings.language} onClick={() => show({ tone: "info", message: "Only English for now. More languages are coming." })} />
              <div className="px-4 py-3">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-[10px] bg-subtle">
                    <Type aria-hidden className="size-5" />
                  </span>
                  <span className="font-medium">Text size</span>
                </div>
                <Segmented
                  label="Text size"
                  className="mt-3"
                  value={settings.text_size}
                  onChange={(v) => save("text_size", v)}
                  options={[
                    { value: "normal", label: "Normal" },
                    { value: "large", label: "Large" },
                  ]}
                />
              </div>
              <div className="px-4 py-3">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-[10px] bg-subtle">
                    <Palette aria-hidden className="size-5" />
                  </span>
                  <span className="font-medium">Colour theme</span>
                </div>
                <div role="radiogroup" aria-label="Colour theme" className="mt-3 grid grid-cols-3 gap-2">
                  {BRANDS.map((b) => {
                    const on = settings.brand === b.value;
                    return (
                      <motion.button
                        key={b.value}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        whileTap={{ scale: 0.95 }}
                        onClick={() => save("brand", b.value)}
                        className={`flex min-h-12 items-center justify-center gap-2 rounded-[12px] border-2 ${on ? "border-primary bg-primary-soft font-semibold" : "border-line"}`}
                      >
                        <span aria-hidden className="size-4 rounded-full" style={{ background: b.swatch }} />
                        {b.label}
                      </motion.button>
                    );
                  })}
                </div>
              </div>
              <SettingsRow icon={Bell} label="Notifications">
                <Toggle checked={settings.notifications} onChange={(v) => save("notifications", v)} label="Notifications" />
              </SettingsRow>
              <SettingsRow icon={Moon} label="Dark mode">
                <Toggle checked={settings.theme === "dark"} onChange={(v) => save("theme", v ? "dark" : "light")} label="Dark mode" />
              </SettingsRow>
            </div>
          </StaggerItem>

          <StaggerItem>
            <h2 className="mb-2 text-small text-muted">My data</h2>
            <div className="card divide-y divide-line overflow-hidden">
              <SettingsRow icon={Pill} label="My medicines" value={home.data ? `${home.data.medicines} saved` : undefined} href="/medicines" />
              <SettingsRow icon={ChartColumn} label="Reports" value="This month" href="/reports" />
              <SettingsRow icon={Bell} label="Reminders" value={home.data ? `${home.data.alerts} today` : undefined} href="/reminders" />
              <SettingsRow icon={Info} label="Help & about" onClick={() => setHelp((h) => !h)} />
              <AnimatePresence>
                {help && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                    <div className="space-y-2 px-4 py-3 text-small text-muted">
                      <p>Fruvanta AI checks if fruit and vegetables are fresh, reminds you before food goes bad and suggests what to cook.</p>
                      <p>
                        AI freshness:{" "}
                        <strong className="text-main">
                          {health.data
                            ? ({
                                local: "your trained model",
                                "ai+model": "Gemini vision + Hugging Face freshness model",
                                ai: "Gemini vision",
                                model: "Hugging Face freshness model (on our server)",
                                huggingface: "Hugging Face model",
                                demo: "demo mode (no model connected)",
                              } as Record<string, string>)[health.data.providers.active] ?? health.data.providers.active
                            : "checking…"}
                        </strong>
                        . AI recipes: <strong className="text-main">{health.data ? (health.data.providers.gemini ? "on" : "off") : "…"}</strong>.
                      </p>
                      <p>Medicine checks are general information, not medical advice. Ask your doctor or pharmacist.</p>
                      <p>Photos: Wikimedia Commons (see images/CREDITS.md).</p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <Button variant="danger" icon={LogOut} full className="mt-4" onClick={logout}>
              Log out
            </Button>
          </StaggerItem>
        </div>
      </Stagger>
    </div>
  );
}
