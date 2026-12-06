"use client";

import { useState } from "react";
import type { Settings } from "@/lib/api";
import { api } from "@/lib/api";
import { useUser } from "@/components/providers/user";
import { useToast } from "@/components/providers/toast";

/** Save one setting to the profile (optimistic, with undo on failure). */
export function useSetting() {
  const { user, setUser } = useUser();
  const { show } = useToast();
  const [saving, setSaving] = useState<keyof Settings | null>(null);
  async function save<K extends keyof Settings>(key: K, value: Settings[K]) {
    if (!user) return;
    const prev = user;
    setUser({ ...user, settings: { ...user.settings, [key]: value } });
    setSaving(key);
    try {
      const r = await api.profile.update({ settings: { [key]: value } });
      setUser(r.user);
    } catch {
      setUser(prev);
      show({ tone: "error", message: "Could not save. Check your internet and try again." });
    } finally {
      setSaving(null);
    }
  }
  return { settings: user?.settings, save, saving };
}
