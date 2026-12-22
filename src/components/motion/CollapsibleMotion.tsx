"use client";

import type { ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

export const COLLAPSIBLE_MOTION_EASE = [0.22, 1, 0.36, 1] as const;
export const COLLAPSIBLE_MOTION_DURATION = 0.34;

export function getCollapsibleTransition(reduced: boolean) {
  if (reduced) {
    return { duration: 0 };
  }
  return {
    duration: COLLAPSIBLE_MOTION_DURATION,
    ease: COLLAPSIBLE_MOTION_EASE,
  };
}

export interface CollapsibleMotionProps {
  open: boolean;
  children: ReactNode;
  id?: string;
  className?: string;
  innerClassName?: string;
}

export function CollapsibleMotion({
  open,
  children,
  id,
  className,
  innerClassName,
}: CollapsibleMotionProps) {
  const reduced = useReducedMotion();

  return (
    <AnimatePresence initial={false}>
      {open ? (
        <motion.div
          key="collapsible-content"
          id={id}
          className={className}
          initial={{ height: 0, opacity: 0, y: -4 }}
          animate={{ height: "auto", opacity: 1, y: 0 }}
          exit={{ height: 0, opacity: 0, y: -4 }}
          transition={getCollapsibleTransition(Boolean(reduced))}
          style={{ overflow: "hidden" }}
        >
          {innerClassName ? (
            <div className={innerClassName}>{children}</div>
          ) : (
            children
          )}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

