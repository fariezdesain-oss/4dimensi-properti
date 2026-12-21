"use client";

import {
  createContext,
  useContext,
  type CSSProperties,
  type ReactNode,
} from "react";
import { motion, useReducedMotion, type Variants } from "motion/react";

export const PUBLIC_MOTION_EASE: [number, number, number, number] = [
  0.22, 1, 0.36, 1,
];
export const PUBLIC_MOTION_Y = 20;
export const PUBLIC_HERO_DURATION = 0.55;
export const PUBLIC_SCROLL_DURATION = 0.55;
export const PUBLIC_VIEWPORT = {
  once: true,
  amount: "some" as const,
  margin: "0px 0px -48px 0px",
};

export const publicHeroContainerVariants: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.08,
      delayChildren: 0.04,
    },
  },
};

export const publicHeroItemVariants: Variants = {
  hidden: { opacity: 0, y: PUBLIC_MOTION_Y },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: PUBLIC_HERO_DURATION,
      ease: PUBLIC_MOTION_EASE,
    },
  },
};

export function getStaggerDelay(
  index: number,
  columns = 3,
  step = 0.06
): number {
  const safeCols = Math.max(1, columns);
  return (Math.max(0, index) % safeCols) * step;
}

const PublicMotionEnabledContext = createContext(true);

export function PublicMotionScope({
  enabled = true,
  children,
}: {
  enabled?: boolean;
  children: ReactNode;
}) {
  return (
    <PublicMotionEnabledContext.Provider value={enabled}>
      {children}
    </PublicMotionEnabledContext.Provider>
  );
}

export function usePublicMotionEnabled() {
  return useContext(PublicMotionEnabledContext);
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

  if (!enabled || reduced) {
    const Tag = as;
    return (
      <Tag className={className} style={style}>
        {children}
      </Tag>
    );
  }

  const MotionTag =
    as === "section"
      ? motion.section
      : as === "header"
        ? motion.header
        : motion.div;

  return (
    <MotionTag
      className={className}
      style={style}
      variants={publicHeroContainerVariants}
      initial="hidden"
      animate="visible"
    >
      {children}
    </MotionTag>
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

  if (!enabled || reduced) {
    const Tag = as;
    return (
      <Tag className={className} style={style}>
        {children}
      </Tag>
    );
  }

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
      variants={publicHeroItemVariants}
    >
      {children}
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
  const enabled = usePublicMotionEnabled();
  const reduced = useReducedMotion();

  if (!enabled || reduced) {
    const Tag = as;
    return (
      <Tag id={id} className={className} style={style}>
        {children}
      </Tag>
    );
  }

  const MotionTag =
    as === "section"
      ? motion.section
      : as === "article"
        ? motion.article
        : as === "header"
          ? motion.header
          : as === "footer"
            ? motion.footer
            : motion.div;

  return (
    <MotionTag
      id={id}
      className={className}
      style={style}
      initial={{ opacity: 0, y: PUBLIC_MOTION_Y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={PUBLIC_VIEWPORT}
      transition={{
        duration,
        delay,
        ease: PUBLIC_MOTION_EASE,
      }}
    >
      {children}
    </MotionTag>
  );
}
