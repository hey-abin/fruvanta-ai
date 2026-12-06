"use client";

import { AnimatePresence, motion } from "motion/react";
import { CircleCheck, Info, TriangleAlert, WifiOff } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { RETRY_EVENT } from "@/lib/use-api";

type Tone = "success" | "info" | "error" | "offline";
type Toast = { id: number; message: string; tone: Tone; action?: { label: string; onClick: () => void }; sticky?: boolean };

const Ctx = createContext<{ show: (t: Omit<Toast, "id">) => void }>({ show: () => {} });
export const useToast = () => useContext(Ctx);

const ICON = { success: CircleCheck, info: Info, error: TriangleAlert, offline: WifiOff };

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const [offline, setOffline] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const show = useCallback((t: Omit<Toast, "id">) => {
    clearTimeout(timer.current);
    setToast({ ...t, id: Date.now() });
    if (!t.sticky) timer.current = setTimeout(() => setToast(null), 3500);
  }, []);

  // 16 · No internet toast
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  const retry = () => {
    setOffline(!navigator.onLine);
    window.dispatchEvent(new Event(RETRY_EVENT));
  };

  const visible: Toast | null = offline
    ? { id: -1, tone: "offline", message: "No internet. Showing saved info.", action: { label: "Retry", onClick: retry } }
    : toast;

  return (
    <Ctx.Provider value={{ show }}>
      {children}
      <div
        aria-live="polite"
        role="status"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(96px+env(safe-area-inset-bottom))] z-50 flex justify-center px-4 lg:bottom-6 lg:left-[248px] lg:justify-end lg:px-8"
      >
        <AnimatePresence>
          {visible && (
            <motion.div
              key={visible.id}
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 420, damping: 32 }}
              className="pointer-events-auto flex w-full max-w-[420px] items-center gap-3 rounded-[12px] bg-toast px-4 py-3 text-on-toast shadow-[0_8px_24px_rgba(0,0,0,.25)]"
            >
              {(() => {
                const Icon = ICON[visible.tone];
                return <Icon aria-hidden className="size-5 shrink-0" />;
              })()}
              <p className="flex-1 text-small font-medium">{visible.message}</p>
              {visible.action && (
                <button
                  onClick={visible.action.onClick}
                  className="min-h-12 shrink-0 rounded-[10px] px-3 text-small font-semibold hover:bg-white/10"
                >
                  {visible.action.label}
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}
