"use client";

import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";

function GoogleG() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
      <path d="M20 12.2c0 4.6-3.3 7.8-8 7.8a8 8 0 1 1 5.5-13.8" />
      <path d="M12.5 12H20" />
    </svg>
  );
}

export function GoogleButton({ onError }: { onError: (m: string) => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      variant="secondary"
      full
      loading={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await api.auth.google();
        } catch (e) {
          onError(e instanceof ApiError ? e.message : "Google sign-in is not available.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <span className="inline-flex items-center gap-2">
        {!busy && <GoogleG />}Continue with Google
      </span>
    </Button>
  );
}
