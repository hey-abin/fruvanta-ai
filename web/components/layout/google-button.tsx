"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { cn } from "@/lib/cn";

/* Minimal typing for Google Identity Services (https://developers.google.com/identity/gsi/web). */
type GsiButtonOptions = { theme: string; size: string; text: string; shape: string; width: number; logo_alignment: string };
type Gsi = {
  accounts: {
    id: {
      initialize: (o: { client_id: string; callback: (r: { credential: string }) => void; ux_mode?: string }) => void;
      renderButton: (el: HTMLElement, o: GsiButtonOptions) => void;
    };
  };
};
declare global {
  interface Window {
    google?: Gsi;
  }
}

const GSI_SRC = "https://accounts.google.com/gsi/client";
let clientIdPromise: Promise<string | null> | null = null;
let scriptPromise: Promise<void> | null = null;

function getClientId() {
  clientIdPromise ??= api.health().then(
    (h) => h.google_client_id,
    () => null,
  );
  return clientIdPromise;
}

function loadGsi() {
  scriptPromise ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = GSI_SRC;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("gsi"));
    document.head.appendChild(s);
  });
  return scriptPromise;
}

/**
 * "Continue with Google". Renders nothing unless the API has GOOGLE_CLIENT_ID set,
 * so people never see a button that does not work.
 */
export function GoogleButton({ onError, divider = false, className }: { onError: (m: string) => void; divider?: boolean; className?: string }) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const [clientId, setClientId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const errorRef = useRef(onError);
  useEffect(() => {
    errorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    let live = true;
    getClientId().then((id) => live && setClientId(id));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!clientId) return;
    let live = true;
    loadGsi()
      .then(() => {
        const el = box.current;
        if (!live || !el || !window.google) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: async ({ credential }) => {
            setBusy(true);
            try {
              await api.auth.google(credential);
              router.push("/home");
            } catch (e) {
              errorRef.current(e instanceof ApiError ? e.message : "Google sign-in failed. Please try again.");
              setBusy(false);
            }
          },
        });
        window.google.accounts.id.renderButton(el, {
          theme: "outline",
          size: "large",
          text: "continue_with",
          shape: "rectangular",
          logo_alignment: "center",
          width: Math.min(400, Math.max(200, Math.round(el.getBoundingClientRect().width))),
        });
      })
      .catch(() => live && errorRef.current("Could not load Google sign-in. Check your internet."));
    return () => {
      live = false;
    };
  }, [clientId, router]);

  if (!clientId) return null;
  return (
    <div className={className}>
      {divider && (
        <div className="my-5 flex items-center gap-3 text-small text-muted" aria-hidden>
          <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
        </div>
      )}
      <div className={cn("flex min-h-11 justify-center transition-opacity", busy && "pointer-events-none opacity-50")} aria-busy={busy}>
        <div ref={box} className="w-full max-w-[400px]" />
      </div>
    </div>
  );
}
