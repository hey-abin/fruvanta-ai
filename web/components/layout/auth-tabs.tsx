"use client";

import { useRouter } from "next/navigation";
import { Segmented } from "@/components/ui/form";

export function AuthTabs({ value }: { value: "login" | "signup" }) {
  const router = useRouter();
  return (
    <Segmented
      label="Log in or sign up"
      value={value}
      onChange={(v) => router.push(v === "login" ? "/login" : "/signup")}
      options={[
        { value: "login", label: "Log in" },
        { value: "signup", label: "Sign up" },
      ]}
      className="mt-6"
    />
  );
}
