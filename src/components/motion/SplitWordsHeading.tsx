"use client";

import { motion, useReducedMotion } from "motion/react";
import { SCROLL_REVEAL_EASE } from "./ScrollReveal";

export function SplitWordsHeading({
  text,
  as = "h1",
  className,
  y = 14,
  duration = 0.82,
}: {
  text: string;
  as?: "h1" | "h2" | "h3";
  className?: string;
  y?: number;
  duration?: number;
  stagger?: number;
}) {
  const reduced = useReducedMotion();
  const shouldAnimate = reduced !== true;
  const MotionTag =
    as === "h2" ? motion.h2 : as === "h3" ? motion.h3 : motion.h1;

  return (
    <MotionTag
      aria-label={text}
      className={className}
      data-vk-reveal="words"
      data-vk-scroll-reveal=""
      initial={shouldAnimate ? { opacity: 0, y: Math.min(y, 14) } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={
        shouldAnimate
          ? {
              duration: Math.min(duration, 0.82),
              ease: SCROLL_REVEAL_EASE,
            }
          : { duration: 0 }
      }
    >
      {text}
    </MotionTag>
  );
}

