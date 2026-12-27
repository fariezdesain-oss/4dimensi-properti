"use client";

import {
  createContext,
  useContext,
  type CSSProperties,
  type ReactNode,
} from "react";
import { type Variants } from "motion/react";
import {
  SCROLL_REVEAL_DURATION,
  SCROLL_REVEAL_EASE,
  SCROLL_REVEAL_Y,
  ScrollReveal,
} from "./ScrollReveal";

export const StaggerContext = createContext(false);

export const staggerContainerVariants: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.055,
      delayChildren: 0.03,
    },
  },
};

export const staggerItemVariants: Variants = {
  hidden: { opacity: 0, y: SCROLL_REVEAL_Y },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: SCROLL_REVEAL_DURATION,
      ease: SCROLL_REVEAL_EASE,
    },
  },
};

export function useInsideStagger() {
  return useContext(StaggerContext);
}

export function StaggerGroup({
  children,
  as = "div",
  className,
  style,
}: {
  children: ReactNode;
  as?: "div" | "section" | "main";
  className?: string;
  style?: CSSProperties;
}) {
  const Tag = as;
  return (
    <Tag className={className} style={style}>
      {children}
    </Tag>
  );
}

export function StaggerItem({
  children,
  className,
  style,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <ScrollReveal className={className} style={style}>
      {children}
    </ScrollReveal>
  );
}
