"use client";

import type { CSSProperties, ReactNode } from "react";
import { motion, useReducedMotion, type Variants } from "motion/react";
import {
  getStaggerDelay,
  MotionScope,
  SCROLL_REVEAL_DURATION,
  SCROLL_REVEAL_EASE,
  SCROLL_REVEAL_HERO_DURATION,
  SCROLL_REVEAL_SCALE,
  SCROLL_REVEAL_VIEWPORT,
  SCROLL_REVEAL_Y,
  ScrollReveal,
  ScrollRevealAncestorContext,
  useMotionEnabled,
} from "./ScrollReveal";

export { getStaggerDelay };

export const PUBLIC_MOTION_EASE: [number, number, number, number] =
  SCROLL_REVEAL_EASE;
export const PUBLIC_MOTION_Y = SCROLL_REVEAL_Y;
export const PUBLIC_HERO_DURATION = SCROLL_REVEAL_HERO_DURATION;
export const PUBLIC_SCROLL_DURATION = SCROLL_REVEAL_DURATION;
export const PUBLIC_VIEWPORT = SCROLL_REVEAL_VIEWPORT;

export const publicHeroContainerVariants: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.16,
      delayChildren: 0.06,
    },
  },
};

export const publicHeroItemVariants: Variants = {
  hidden: { opacity: 0, y: PUBLIC_MOTION_Y, scale: SCROLL_REVEAL_SCALE },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: PUBLIC_HERO_DURATION,
      ease: PUBLIC_MOTION_EASE,
    },
  },
};

export const publicHeroReducedVariants: Variants = {
  hidden: { opacity: 1, y: 0, scale: 1 },
  visible: { opacity: 1, y: 0, scale: 1, transition: { duration: 0 } },
};

export function PublicMotionScope({
  enabled = true,
  children,
}: {
  enabled?: boolean;
  children: ReactNode;
}) {
  return <MotionScope enabled={enabled}>{children}</MotionScope>;
}

export function usePublicMotionEnabled() {
  return useMotionEnabled();
}

export function PublicHeroStagger({
  children,
  as = "div",
  className,
  style,
}: {
  children: ReactNode;
  as?: "div" | "section" | "header";
  className?: string;
  style?: CSSProperties;
}) {
  const enabled = usePublicMotionEnabled();
  const reduced = useReducedMotion();
  const shouldAnimate = enabled && reduced !== true;

  const MotionTag =
    as === "section"
      ? motion.section
      : as === "header"
        ? motion.header
        : motion.div;

  return (
    <ScrollRevealAncestorContext.Provider value={false}>
      <MotionTag
        className={className}
        style={style}
        variants={
          shouldAnimate ? publicHeroContainerVariants : publicHeroReducedVariants
        }
        initial={shouldAnimate ? "hidden" : false}
        animate="visible"
      >
        {children}
      </MotionTag>
    </ScrollRevealAncestorContext.Provider>
  );
}

export function PublicHeroItem({
  children,
  as = "div",
  className,
  style,
}: {
  children: ReactNode;
  as?: "div" | "section" | "article" | "header";
  className?: string;
  style?: CSSProperties;
}) {
  const enabled = usePublicMotionEnabled();
  const reduced = useReducedMotion();
  const shouldAnimate = enabled && reduced !== true;

  const MotionTag =
    as === "section"
      ? motion.section
      : as === "article"
        ? motion.article
        : as === "header"
          ? motion.header
          : motion.div;

  return (
    <MotionTag
      className={className}
      style={style}
      data-vk-scroll-reveal=""
      variants={
        shouldAnimate ? publicHeroItemVariants : publicHeroReducedVariants
      }
      initial={shouldAnimate ? undefined : false}
      animate={shouldAnimate ? undefined : { opacity: 1, y: 0, scale: 1 }}
      transition={shouldAnimate ? undefined : { duration: 0 }}
    >
      <ScrollRevealAncestorContext.Provider value={true}>
        {children}
      </ScrollRevealAncestorContext.Provider>
    </MotionTag>
  );
}

export function PublicScrollReveal({
  children,
  as = "div",
  className,
  style,
  delay = 0,
  duration = PUBLIC_SCROLL_DURATION,
  id,
}: {
  children: ReactNode;
  as?: "div" | "section" | "article" | "header" | "footer";
  className?: string;
  style?: CSSProperties;
  delay?: number;
  duration?: number;
  id?: string;
}) {
  return (
    <ScrollReveal
      as={as}
      id={id}
      className={className}
      style={style}
      delay={delay}
      duration={duration}
    >
      {children}
    </ScrollReveal>
  );
}
