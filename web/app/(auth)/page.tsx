"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "motion/react";
import { Bell, ChefHat, ScanLine, Sparkles } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Logo } from "@/components/layout/logo";
import { AuthShell } from "@/components/layout/auth-shell";
import { Stagger, StaggerItem } from "@/components/ui/motion";

const FEATURES = [
  { icon: ScanLine, title: "Know if it is fresh", text: "Fresh, use soon or spoiled — with how sure the AI is" },
  { icon: Bell, title: "Get reminders", text: "Before your food goes bad" },
  { icon: ChefHat, title: "Cook what you have", text: "Easy recipes to use it up" },
];

export default function WelcomePage() {
  return (
    <AuthShell photo="/images/basket.jpg" photoAlt="A basket of bananas, grapes, apples and pears" caption={false}>
      {/* mobile hero photo */}
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className="relative aspect-[358/276] overflow-hidden rounded-[16px] lg:hidden"
      >
        <Image src="/images/basket.jpg" alt="A basket of bananas, grapes, apples and pears" fill priority sizes="100vw" className="object-cover" />
        <span className="absolute bottom-4 left-4 inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-small font-medium shadow">
          <Sparkles aria-hidden className="size-4 text-accent" /> AI checks freshness in seconds
        </span>
      </motion.div>

      <Stagger className="mt-4 lg:mt-0" delay={0.1}>
        <StaggerItem>
          <span className="lg:hidden">
            <Logo size="lg" />
          </span>
          <span className="hidden lg:inline-flex">
            <Logo />
          </span>
        </StaggerItem>
        <StaggerItem>
          <h1 className="mt-6 font-heading text-h2 font-bold lg:mt-10 lg:text-h1">Scan your fruit. Waste less. Eat better.</h1>
        </StaggerItem>
        <StaggerItem>
          <p className="mt-3 hidden text-muted lg:block">
            Fruvanta AI tells your family what is fresh, what to eat first and how to use it up.
          </p>
        </StaggerItem>
        <ul className="mt-6 space-y-4">
          {FEATURES.map((f) => (
            <StaggerItem as="li" key={f.title} className="flex items-center gap-3">
              <span className="grid size-12 shrink-0 place-items-center rounded-[12px] bg-primary-soft text-primary-text">
                <f.icon aria-hidden className="size-6" />
              </span>
              <span>
                <span className="block font-medium">{f.title}</span>
                <span className="block text-small text-muted">{f.text}</span>
              </span>
            </StaggerItem>
          ))}
        </ul>
        <StaggerItem className="mt-8 flex flex-col gap-3 lg:flex-row">
          <ButtonLink href="/login" full className="lg:w-auto lg:flex-1">
            Get Started
          </ButtonLink>
          <span className="hidden lg:flex lg:flex-1">
            <ButtonLink href="/login" variant="secondary" full>
              Log in
            </ButtonLink>
          </span>
        </StaggerItem>
        <StaggerItem>
          <p className="mt-4 text-center text-muted lg:hidden">
            Have an account?{" "}
            <Link href="/login" className="inline-flex min-h-12 items-center font-semibold text-primary-text">
              Log in
            </Link>
          </p>
        </StaggerItem>
      </Stagger>
    </AuthShell>
  );
}
