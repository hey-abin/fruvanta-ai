"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Brand, TextSize, Theme } from "@/lib/api";
import { LOOK_KEY as KEY } from "./look-script";

export type Look = { brand: Brand; theme: Theme; text_size: TextSize };
const DEFAULT_LOOK: Look = { brand: "garden", theme: "light", text_size: "normal" };


function apply(look: Look) {
  const h = document.documentElement;
  h.dataset.brand = look.brand;
  h.dataset.theme = look.theme;
  h.dataset.text = look.text_size;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", look.theme === "dark" ? "#0f1412" : "#fafaf7");
}

function readLook(): Look {
  try {
    return { ...DEFAULT_LOOK, ...JSON.parse(localStorage.getItem(KEY) || "{}") };
  } catch {
    return DEFAULT_LOOK;
  }
}

const Ctx = createContext<{ look: Look; setLook: (p: Partial<Look>) => void }>({
  look: DEFAULT_LOOK,
  setLook: () => {},
});

export function LookProvider({ children }: { children: React.ReactNode }) {
  const [look, setState] = useState<Look>(DEFAULT_LOOK);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read localStorage after hydration
    setState(readLook());
  }, []);

  const setLook = useCallback((p: Partial<Look>) => {
    setState((prev) => {
      const next = { ...prev, ...p };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      apply(next);
      return next;
    });
  }, []);

  const value = useMemo(() => ({ look, setLook }), [look, setLook]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useLook = () => useContext(Ctx);
