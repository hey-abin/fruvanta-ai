"use client";

import { motion } from "motion/react";

/** Every app screen fades in on navigation (opacity only: a transform here would break position:fixed bars). */
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }}>
      {children}
    </motion.div>
  );
}
