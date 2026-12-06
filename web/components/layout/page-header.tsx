"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { motion } from "motion/react";

/** Top bar. Mobile: Back · centred title · action. Desktop: Back + big title on the left, action on the right. */
export function PageHeader({
  title,
  subtitle,
  back,
  action,
  big,
}: {
  title: string;
  subtitle?: string;
  back?: string | true;
  action?: React.ReactNode;
  /** Large H1 title on mobile too (tab screens like Home, My Food) */
  big?: boolean;
}) {
  const router = useRouter();
  const goBack = () => (typeof back === "string" ? router.push(back) : router.back());
  return (
    <header className="mb-4 lg:mb-6">
      <div className="flex min-h-14 items-center gap-3">
        {back && (
          <motion.button
            whileTap={{ scale: 0.94 }}
            onClick={goBack}
            className="inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-[12px] bg-subtle px-3 font-medium"
          >
            <ArrowLeft aria-hidden className="size-5" /> Back
          </motion.button>
        )}
        <div className={back && !big ? "min-w-0 flex-1 text-center lg:text-left" : "min-w-0 flex-1"}>
          <h1
            className={
              back && !big
                ? "truncate font-heading text-h3 font-semibold lg:text-h1 lg:font-bold"
                : "font-heading text-h1 font-bold"
            }
          >
            {title}
          </h1>
          {subtitle && <p className="text-muted">{subtitle}</p>}
        </div>
        {action ? <div className="shrink-0">{action}</div> : back ? <span aria-hidden className="w-[84px] shrink-0 lg:hidden" /> : null}
      </div>
    </header>
  );
}
