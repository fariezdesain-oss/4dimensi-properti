"use client";

import { createContext, useContext, type CSSProperties, type ReactNode } from "react";
import { motion, useReducedMotion, type Variants } from "motion/react";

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
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.34,
      ease: [0.22, 1, 0.36, 1],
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
  const reduced = useReducedMotion();

  if (reduced) {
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
      : as === "main"
        ? motion.main
        : motion.div;

  return (
    <StaggerContext.Provider value={true}>
      <MotionTag
        className={className}
        style={style}
        variants={staggerContainerVariants}
        initial="hidden"
        animate="visible"
      >
        {children}
      </MotionTag>
    </StaggerContext.Provider>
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
  const reduced = useReducedMotion();

  if (reduced) {
    return (
      <div className={className} style={style}>
        {children}
      </div>
    );
  }

  return (
    <motion.div
      className={className}
      style={style}
      variants={staggerItemVariants}
    >
      {children}
    </motion.div>
  );
}
