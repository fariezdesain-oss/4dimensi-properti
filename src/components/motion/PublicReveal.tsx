"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { motion, useReducedMotion, type Variants } from "motion/react";
import { useEntranceReady } from "@/components/loading/loading-context";
import {
  CARD_HOVER_TRANSITION,
  CARD_REST_TRANSITION,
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
  useCanHover,
  useMotionEnabled,
  type ScrollRevealCardTone,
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

export const publicHeroSettledVariants: Variants = {
  hidden: { opacity: 0, y: PUBLIC_MOTION_Y, scale: SCROLL_REVEAL_SCALE },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: CARD_REST_TRANSITION,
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
  const entranceReady = useEntranceReady();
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
        animate={!shouldAnimate || entranceReady ? "visible" : "hidden"}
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
  interactive = false,
  hoverY = -3,
  cardTone = "default",
}: {
  children: ReactNode;
  as?: "div" | "section" | "article" | "header";
  className?: string;
  style?: CSSProperties;
  interactive?: boolean;
  hoverY?: number;
  cardTone?: ScrollRevealCardTone;
}) {
  const enabled = usePublicMotionEnabled();
  const reduced = useReducedMotion();
  const canHover = useCanHover();
  const [settled, setSettled] = useState(false);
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
      data-vk-card-interactive={interactive ? "" : undefined}
      data-vk-card-tone={
        interactive && cardTone !== "default" ? cardTone : undefined
      }
      variants={
        !shouldAnimate
          ? publicHeroReducedVariants
          : settled
            ? publicHeroSettledVariants
            : publicHeroItemVariants
      }
      initial={shouldAnimate ? undefined : false}
      animate={shouldAnimate ? undefined : { opacity: 1, y: 0, scale: 1 }}
      transition={
        shouldAnimate
          ? undefined
          : interactive && reduced !== true
            ? CARD_REST_TRANSITION
            : { duration: 0 }
      }
      whileHover={
        interactive && canHover && reduced !== true && hoverY !== 0
          ? { y: hoverY, transition: CARD_HOVER_TRANSITION }
          : undefined
      }
      onAnimationComplete={
        interactive && canHover
          ? (definition) => {
              if (shouldAnimate && !settled && definition === "visible") {
                setSettled(true);
              }
            }
          : undefined
      }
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
  interactive = false,
  hoverY = -3,
  cardTone = "default",
}: {
  children: ReactNode;
  as?: "div" | "section" | "article" | "header" | "footer";
  className?: string;
  style?: CSSProperties;
  delay?: number;
  duration?: number;
  id?: string;
  interactive?: boolean;
  hoverY?: number;
  cardTone?: ScrollRevealCardTone;
}) {
  return (
    <ScrollReveal
      as={as}
      id={id}
      className={className}
      style={style}
      delay={delay}
      duration={duration}
      interactive={interactive}
      hoverY={hoverY}
      cardTone={cardTone}
    >
      {children}
    </ScrollReveal>
  );
}
