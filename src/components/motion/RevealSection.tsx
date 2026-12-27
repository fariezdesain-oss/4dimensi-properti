"use client";

import { useEffect, type ReactNode } from "react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useReducedMotion } from "motion/react";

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

  return <section className={className}>{children}</section>;
}
