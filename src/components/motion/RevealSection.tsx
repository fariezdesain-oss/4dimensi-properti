"use client";

import { useEffect, type ReactNode } from "react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { motion, useReducedMotion } from "motion/react";
import { StaggerContext, staggerContainerVariants } from "./StaggerGroup";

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

  if (reduced) {
    return <section className={className}>{children}</section>;
  }

  return (
    <StaggerContext.Provider value={true}>
      <motion.section
        className={className}
        variants={staggerContainerVariants}
        initial="hidden"
        animate="visible"
      >
        {children}
      </motion.section>
    </StaggerContext.Provider>
  );
}
