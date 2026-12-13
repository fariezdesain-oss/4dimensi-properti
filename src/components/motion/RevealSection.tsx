"use client";

import { useEffect, type ReactNode } from "react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { motion, useReducedMotion } from "motion/react";

export function RevealSection({
  children,
  className,
  refreshKey,
}: {
  children: ReactNode;
  className?: string;
  refreshKey?: unknown;
}) {
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced || refreshKey === undefined) return;
    const id = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => cancelAnimationFrame(id);
  }, [reduced, refreshKey]);

  return (
    <motion.section
      className={className}
      initial={reduced ? false : { opacity: 0, y: 12 }}
      whileInView={reduced ? undefined : { opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.section>
  );
}

