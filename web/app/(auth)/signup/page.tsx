"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Lock, Mail, User } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { AuthShell } from "@/components/layout/auth-shell";
import { AuthTabs } from "@/components/layout/auth-tabs";
import { GoogleButton } from "@/components/layout/google-button";
import { Logo } from "@/components/layout/logo";
import { MedicinePhotoPicker, type PickedPhoto } from "@/components/medicines/photo-picker";
import { Button } from "@/components/ui/button";
import { AlertBox } from "@/components/ui/feedback";
import { Checkbox, Input } from "@/components/ui/form";
import { FadeIn } from "@/components/ui/motion";
import { cn } from "@/lib/cn";

export default function SignupPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [takesMeds, setTakesMeds] = useState(false);
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function validate() {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = "Please type your name.";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) e.email = "Please type a valid email.";
    if (password.length < 6) e.password = "Password needs at least 6 characters.";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function submit(ev?: React.FormEvent) {
    ev?.preventDefault();
    if (!validate()) return;
    setBusy(true);
    setError(null);
    const fd = new FormData();
    fd.append("name", name);
    fd.append("email", email);
    fd.append("password", password);
    fd.append("takes_medicines", String(takesMeds));
    if (takesMeds) {
      for (const p of photos) {
        if (p.blob) {
          fd.append("medicine_photos", p.blob, "medicine.jpg");
          fd.append("medicine_photo_names", p.name.trim());
        } else if (p.name.trim()) {
          fd.append("medicine_names", p.name.trim());
        }
      }
    }
    try {
      await api.auth.signup(fd);
      router.push("/home");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create your account. Try again.");
      setBusy(false);
    }
  }

  const createButton = (
    <Button type="submit" form="signup-form" full loading={busy}>
      Create account
    </Button>
  );

  return (
    <AuthShell photo="/images/auth-signup.jpg" photoAlt="A glass of fresh orange juice on a kitchen counter with oranges, apples and kiwis" credit="Shixart1985, CC BY 2.0">
      <FadeIn>
        <Logo />
        <h1 className="mt-6 font-heading text-h1 font-bold">Create your account</h1>
        <p className="mt-1 text-muted">It takes 1 minute. Free for families.</p>
        <AuthTabs value="signup" />
      </FadeIn>
      <FadeIn delay={0.08}>
        <form id="signup-form" onSubmit={submit} className="mt-6 space-y-5" noValidate>
          <Input label="Your name" icon={User} autoComplete="name" placeholder="Diya Sharma" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} />
          <Input label="Email" icon={Mail} type="email" inputMode="email" autoComplete="email" placeholder="diya@mail.com" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
          <Input label="Password" icon={Lock} type="password" autoComplete="new-password" placeholder="At least 6 characters" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} hint={password && <PasswordStrength value={password} />} />

          <button
            type="button"
            role="checkbox"
            aria-checked={takesMeds}
            onClick={() => setTakesMeds((v) => !v)}
            className={cn(
              "flex w-full items-center gap-3 rounded-[16px] border-2 p-4 text-left transition-colors",
              takesMeds ? "border-primary bg-primary-soft" : "border-line bg-card",
            )}
          >
            <Checkbox checked={takesMeds} />
            <span className="flex-1">
              <span className="block font-medium">Are you taking any medicines?</span>
              <span className="block text-small text-muted">We use this to warn you about food–medicine mix-ups.</span>
            </span>
            <span className={cn("text-small", takesMeds ? "font-medium text-primary-text" : "text-muted")}>{takesMeds ? "Yes" : "No"}</span>
          </button>

          <AnimatePresence initial={false}>
            {takesMeds && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-hidden"
              >
                <MedicinePhotoPicker photos={photos} onChange={setPhotos} />
              </motion.div>
            )}
          </AnimatePresence>

          {error && (
            <AlertBox tone="danger" title="Could not create your account" role="alert">
              {error}
            </AlertBox>
          )}
          <div className="hidden lg:block">{createButton}</div>
        </form>
        <GoogleButton onError={setError} divider />
        <p className="mt-5 text-center text-small text-muted">By continuing you agree to our Terms and Privacy Policy.</p>
      </FadeIn>
      {/* mobile sticky action bar (outside the animated block: transforms break position:fixed) */}
      <div aria-hidden className="h-24 lg:hidden" />
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-page/95 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 backdrop-blur lg:hidden">
        <div className="mx-auto max-w-[480px]">{createButton}</div>
      </div>
    </AuthShell>
  );
}

function PasswordStrength({ value }: { value: string }) {
  const score =
    value.length < 6 ? 1 : [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(value)).length + (value.length >= 10 ? 1 : 0) >= 3 ? 3 : 2;
  const meta = [
    { word: "Too short", bar: "bg-spoiled", text: "text-spoiled-text" },
    { word: "Okay", bar: "bg-soon", text: "text-soon-text" },
    { word: "Strong", bar: "bg-fresh", text: "text-fresh-text" },
  ][score - 1];
  return (
    <div className="flex items-center gap-3" aria-live="polite">
      <div className="flex flex-1 gap-1.5" aria-hidden>
        {[1, 2, 3].map((n) => (
          <span key={n} className={cn("h-1.5 flex-1 rounded-full transition-colors duration-300", n <= score ? meta.bar : "bg-line")} />
        ))}
      </div>
      <span className={cn("text-small font-medium", meta.text)}>Password: {meta.word}</span>
    </div>
  );
}
