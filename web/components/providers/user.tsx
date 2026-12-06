"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, type User } from "@/lib/api";
import { readCache, saveCache } from "@/lib/api/client";
import { useLook } from "./settings";

type Ctx = { user: User | null; setUser: (u: User) => void; refresh: () => Promise<void> };
const UserCtx = createContext<Ctx>({ user: null, setUser: () => {}, refresh: async () => {} });
export const useUser = () => useContext(UserCtx);

/** Loads the signed-in user for the app screens; sends guests to /login. */
export function UserProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const router = useRouter();
  const { setLook } = useLook();

  const setUser = useCallback(
    (u: User) => {
      setUserState(u);
      saveCache("/auth/me", { user: u });
      setLook({ brand: u.settings.brand, theme: u.settings.theme, text_size: u.settings.text_size });
    },
    [setLook],
  );

  const refresh = useCallback(async () => {
    try {
      setUser((await api.auth.me()).user);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) router.replace("/login");
      else {
        const cached = readCache<{ user: User }>("/auth/me");
        if (cached) setUserState(cached.user);
      }
    }
  }, [router, setUser]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load the session once
    refresh();
  }, [refresh]);

  return <UserCtx.Provider value={{ user, setUser, refresh }}>{children}</UserCtx.Provider>;
}
