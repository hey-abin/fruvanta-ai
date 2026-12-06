"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Lock, Mail } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { AuthShell } from "@/components/layout/auth-shell";
import { AuthTabs } from "@/components/layout/auth-tabs";
import { GoogleButton } from "@/components/layout/google-button";
import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import { AlertBox } from "@/components/ui/feedback";
import { Input } from "@/components/ui/form";
import { FadeIn } from "@/components/ui/motion";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.auth.login(email, password);
      router.push("/home");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not log in. Try again.");
      setBusy(false);
    }
  }

  return (
    <AuthShell photo="/images/salad.jpg" photoAlt="A bowl of fresh fruit salad">
      <FadeIn>
        <Logo />
        <h1 className="mt-6 font-heading text-h1 font-bold">Welcome back</h1>
        <p className="mt-1 text-muted">Log in to see your food and reminders.</p>
        <AuthTabs value="login" />
      </FadeIn>
      <FadeIn delay={0.08}>
        <form onSubmit={submit} className="mt-6 space-y-5" noValidate>
          <Input label="Email" icon={Mail} type="email" autoComplete="email" inputMode="email" required placeholder="diya@mail.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Input label="Password" icon={Lock} type="password" autoComplete="current-password" required placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} />
          <div className="flex justify-end">
            <button type="button" onClick={() => setForgot((f) => !f)} className="min-h-12 font-semibold text-primary-text">
              Forgot password?
            </button>
          </div>
          {forgot && (
            <AlertBox tone="info" title="Reset your password">
              Password reset by email is not set up yet. Ask the person who runs your Fruvanta AI to reset it.
            </AlertBox>
          )}
          {error && (
            <AlertBox tone="danger" title="Could not log in" role="alert">
              {error}
            </AlertBox>
          )}
          <Button type="submit" full loading={busy}>
            Log in
          </Button>
        </form>
        <div className="my-5 flex items-center gap-3 text-small text-muted" aria-hidden>
          <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
        </div>
        <GoogleButton onError={setError} />
        <p className="mt-5 text-center text-small text-muted">
          By continuing you agree to our Terms and Privacy Policy.
        </p>
        <p className="mt-2 text-center text-small text-muted">
          Demo account: diya@mail.com · fruvanta123 —{" "}
          <Link href="/signup" className="font-semibold text-primary-text underline-offset-4 hover:underline">
            or create your own
          </Link>
        </p>
      </FadeIn>
    </AuthShell>
  );
}
