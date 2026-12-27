"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { motion, useReducedMotion, type Transition } from "motion/react";
import { enqueueReveal } from "./reveal-queue";

export const SCROLL_REVEAL_EASE: [number, number, number, number] = [
  0.22, 0.72, 0.28, 1,
];
export const SCROLL_REVEAL_Y = 28;
export const SCROLL_REVEAL_SCALE = 0.975;
export const SCROLL_REVEAL_DURATION = 0.95;
export const SCROLL_REVEAL_HERO_DURATION = 1;
export const SCROLL_REVEAL_STEP = 0.16;
export const SCROLL_REVEAL_MAX_DELAY = 0.8;
export const SCROLL_REVEAL_VIEWPORT = {
  once: true,
  amount: "some" as const,
  margin: "0px 0px -16px 0px" as const,
};

export function getStaggerDelay(
  index: number,
  columns = 3,
  step = SCROLL_REVEAL_STEP
): number {
  const safeCols = Math.max(1, columns);
  return (Math.max(0, index) % safeCols) * step;
}

export interface ScrollRevealMotionProps {
  initial: false | { opacity: number; y: number; scale: number };
  animate: { opacity: number; y: number; scale: number };
  transition: Transition;
}

export function resolveScrollRevealMotion({
  shouldAnimate,
  revealed,
  y,
  scale = SCROLL_REVEAL_SCALE,
  duration,
  delay,
}: {
  shouldAnimate: boolean;
  revealed: boolean;
  y: number;
  scale?: number;
  duration: number;
  delay: number;
}): ScrollRevealMotionProps {
  if (!shouldAnimate) {
    return {
      initial: false,
      animate: { opacity: 1, y: 0, scale: 1 },
      transition: { duration: 0 },
    };
  }

  const effectiveScale = y === 0 ? 1 : scale;

  return {
    initial: { opacity: 0, y, scale: effectiveScale },
    animate: revealed
      ? { opacity: 1, y: 0, scale: 1 }
      : { opacity: 0, y, scale: effectiveScale },
    transition: {
      duration,
      delay: Math.max(0, delay),
      ease: SCROLL_REVEAL_EASE,
    },
  };
}

export const MotionScopeContext = createContext(true);

export function MotionScope({
  enabled = true,
  children,
}: {
  enabled?: boolean;
  children: ReactNode;
}) {
  return (
    <MotionScopeContext.Provider value={enabled}>
      {children}
    </MotionScopeContext.Provider>
  );
}

export function useMotionEnabled() {
  return useContext(MotionScopeContext);
}

export const ScrollRevealAncestorContext = createContext(false);

export function useInsideScrollReveal() {
  return useContext(ScrollRevealAncestorContext);
}

export function useScrollRevealState({
  ref,
  enabled = true,
  allowNested = false,
  immediate = false,
}: {
  ref: RefObject<HTMLElement | null>;
  enabled?: boolean;
  allowNested?: boolean;
  immediate?: boolean;
}) {
  const reduced = useReducedMotion();
  const scopeEnabled = useMotionEnabled();
  const insideAncestor = useInsideScrollReveal();
  const shouldAnimate =
    enabled && scopeEnabled && reduced !== true && (allowNested || !insideAncestor);

  const [revealState, setRevealState] = useState<{
    revealed: boolean;
    delay: number;
  }>(() => ({
    revealed: immediate,
    delay: 0,
  }));

  useEffect(() => {
    if (!shouldAnimate || immediate || revealState.revealed) return;
    const el = ref.current;
    if (!el) return;

    if (typeof IntersectionObserver === "undefined") {
      let active = true;
      queueMicrotask(() => {
        if (active) {
          setRevealState({ revealed: true, delay: 0 });
        }
      });
      return () => {
        active = false;
      };
    }

    let cancelQueue: (() => void) | null = null;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        cancelQueue = enqueueReveal(
          el,
          (assignedDelay) => {
            setRevealState({ revealed: true, delay: assignedDelay });
          },
          { step: SCROLL_REVEAL_STEP, maxDelay: SCROLL_REVEAL_MAX_DELAY }
        );
      },
      {
        rootMargin: SCROLL_REVEAL_VIEWPORT.margin,
        threshold: 0,
      }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelQueue?.();
    };
  }, [ref, shouldAnimate, immediate, revealState.revealed]);

  const revealed = !shouldAnimate || immediate || revealState.revealed;
  const queueDelay = !shouldAnimate || immediate ? 0 : revealState.delay;

  return { shouldAnimate, revealed, queueDelay, reduced };
}

export type ScrollRevealTag =
  | "div"
  | "section"
  | "article"
  | "header"
  | "footer"
  | "aside";

export interface ScrollRevealProps {
  children: ReactNode;
  as?: ScrollRevealTag;
  className?: string;
  style?: CSSProperties;
  delay?: number;
  duration?: number;
  y?: number;
  scale?: number;
  id?: string;
  immediate?: boolean;
  allowNested?: boolean;
  "data-state"?: string;
  "aria-label"?: string;
  "aria-busy"?: boolean;
  role?: string;
}

export function ScrollReveal({
  children,
  as = "div",
  className,
  style,
  delay = 0,
  duration = SCROLL_REVEAL_DURATION,
  y = SCROLL_REVEAL_Y,
  scale = SCROLL_REVEAL_SCALE,
  id,
  immediate = false,
  allowNested = false,
  ...rest
}: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const { shouldAnimate, revealed, queueDelay } = useScrollRevealState({
    ref,
    allowNested,
    immediate,
  });

  const effectiveDelay = delay > 0 ? Math.max(queueDelay, delay) : queueDelay;

  const motionProps = resolveScrollRevealMotion({
    shouldAnimate,
    revealed,
    y,
    scale,
    duration,
    delay: effectiveDelay,
  });

  const inner = (
    <ScrollRevealAncestorContext.Provider value={true}>
      {children}
    </ScrollRevealAncestorContext.Provider>
  );

  const sharedProps = {
    ref: ref as RefObject<never>,
    id,
    className,
    style,
    "data-vk-scroll-reveal": "",
    initial: motionProps.initial,
    animate: motionProps.animate,
    transition: motionProps.transition,
    ...rest,
  };

  switch (as) {
    case "section":
      return <motion.section {...sharedProps}>{inner}</motion.section>;
    case "article":
      return <motion.article {...sharedProps}>{inner}</motion.article>;
    case "header":
      return <motion.header {...sharedProps}>{inner}</motion.header>;
    case "footer":
      return <motion.footer {...sharedProps}>{inner}</motion.footer>;
    case "aside":
      return <motion.aside {...sharedProps}>{inner}</motion.aside>;
    default:
      return <motion.div {...sharedProps}>{inner}</motion.div>;
  }
}
