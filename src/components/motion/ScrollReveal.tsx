"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react";
import { motion, useReducedMotion, type Transition } from "motion/react";
import { useEntranceReady } from "@/components/loading/loading-context";
import { enqueueReveal } from "./reveal-queue";

export const SCROLL_REVEAL_EASE: [number, number, number, number] = [
  0.22, 0.72, 0.28, 1,
];
export const SCROLL_REVEAL_Y = 28;
export const SCROLL_REVEAL_SCALE = 1;
export const SCROLL_REVEAL_DURATION = 0.95;
export const SCROLL_REVEAL_HERO_DURATION = 1;
export const SCROLL_REVEAL_STEP = 0.16;
export const SCROLL_REVEAL_MAX_DELAY = 0.8;
export const SCROLL_REVEAL_VIEWPORT = {
  once: true,
  amount: "some" as const,
  margin: "0px 0px -16px 0px" as const,
};

export const CARD_INTERACTIVE_EASE: [number, number, number, number] = [
  0.2, 0.8, 0.2, 1,
];
export const CARD_HOVER_TRANSITION = {
  duration: 0.15,
  delay: 0,
  ease: CARD_INTERACTIVE_EASE,
};
export const CARD_REST_TRANSITION = {
  duration: 0.16,
  delay: 0,
  ease: CARD_INTERACTIVE_EASE,
};
export const CARD_TAP_TRANSITION = {
  duration: 0.09,
  delay: 0,
  ease: CARD_INTERACTIVE_EASE,
};

const CAN_HOVER_QUERY = "(hover: hover) and (pointer: fine)";

function subscribeCanHover(onChange: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) {
    return () => {};
  }
  const mq = window.matchMedia(CAN_HOVER_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function getCanHoverSnapshot() {
  if (typeof window === "undefined" || !window.matchMedia) {
    return false;
  }
  return window.matchMedia(CAN_HOVER_QUERY).matches;
}

export function useCanHover(): boolean {
  return useSyncExternalStore(
    subscribeCanHover,
    getCanHoverSnapshot,
    () => false
  );
}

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
  settled = false,
  interactive = false,
  reduced = false,
  y,
  scale = SCROLL_REVEAL_SCALE,
  duration,
  delay,
}: {
  shouldAnimate: boolean;
  revealed: boolean;
  settled?: boolean;
  interactive?: boolean;
  reduced?: boolean;
  y: number;
  scale?: number;
  duration: number;
  delay: number;
}): ScrollRevealMotionProps {
  if (!shouldAnimate) {
    return {
      initial: false,
      animate: { opacity: 1, y: 0, scale: 1 },
      transition:
        interactive && !reduced ? CARD_REST_TRANSITION : { duration: 0 },
    };
  }

  const effectiveScale = y === 0 ? 1 : scale;

  return {
    initial: { opacity: 0, y, scale: effectiveScale },
    animate: revealed
      ? { opacity: 1, y: 0, scale: 1 }
      : { opacity: 0, y, scale: effectiveScale },
    transition:
      revealed && settled
        ? CARD_REST_TRANSITION
        : {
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

export function isRectInOrAboveViewport(
  rect: { top: number; bottom: number; width: number; height: number },
  viewportHeight: number,
  offsetY = 0
): boolean {
  if (viewportHeight <= 0) return false;
  if (rect.height <= 0 && rect.width <= 0) return false;
  return rect.top - offsetY <= viewportHeight;
}

export function useScrollRevealState({
  element,
  ref,
  enabled = true,
  allowNested = false,
  immediate = false,
  offsetY = SCROLL_REVEAL_Y,
}: {
  element?: HTMLElement | null;
  ref?: RefObject<HTMLElement | null>;
  enabled?: boolean;
  allowNested?: boolean;
  immediate?: boolean;
  offsetY?: number;
}) {
  const reduced = useReducedMotion();
  const scopeEnabled = useMotionEnabled();
  const insideAncestor = useInsideScrollReveal();
  const entranceReady = useEntranceReady();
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
    if (!shouldAnimate || immediate || revealState.revealed || !entranceReady) {
      return;
    }
    const el = element ?? ref?.current ?? null;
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

    let triggered = false;
    let cancelQueue: (() => void) | null = null;
    let checkRafId: number | null = null;
    let observer: IntersectionObserver | null = null;

    const cleanupWatchers = () => {
      if (observer) {
        observer.disconnect();
        observer = null;
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("scroll", scheduleGeometryCheck);
        window.removeEventListener("resize", scheduleGeometryCheck);
        if (checkRafId !== null) {
          window.cancelAnimationFrame(checkRafId);
          checkRafId = null;
        }
      }
    };

    const triggerReveal = () => {
      if (triggered) return;
      triggered = true;
      cleanupWatchers();
      cancelQueue = enqueueReveal(
        el,
        (assignedDelay) => {
          setRevealState({ revealed: true, delay: assignedDelay });
        },
        { step: SCROLL_REVEAL_STEP, maxDelay: SCROLL_REVEAL_MAX_DELAY }
      );
    };

    const checkGeometry = () => {
      if (triggered || typeof window === "undefined") return;
      if (
        isRectInOrAboveViewport(
          el.getBoundingClientRect(),
          window.innerHeight,
          offsetY
        )
      ) {
        triggerReveal();
      }
    };

    function scheduleGeometryCheck() {
      if (triggered || typeof window === "undefined" || checkRafId !== null) {
        return;
      }
      checkRafId = window.requestAnimationFrame(() => {
        checkRafId = null;
        checkGeometry();
      });
    }

    observer = new IntersectionObserver(
      (entries) => {
        if (
          entries.some(
            (entry) => entry.isIntersecting || entry.intersectionRatio > 0
          )
        ) {
          triggerReveal();
        }
      },
      {
        rootMargin: SCROLL_REVEAL_VIEWPORT.margin,
        threshold: 0,
      }
    );

    observer.observe(el);
    window.addEventListener("scroll", scheduleGeometryCheck, { passive: true });
    window.addEventListener("resize", scheduleGeometryCheck, { passive: true });
    scheduleGeometryCheck();

    return () => {
      cleanupWatchers();
      cancelQueue?.();
    };
  }, [
    element,
    ref,
    shouldAnimate,
    immediate,
    revealState.revealed,
    entranceReady,
    offsetY,
  ]);

  const revealed =
    !shouldAnimate || (immediate ? entranceReady : revealState.revealed);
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

export type ScrollRevealCardTone = "default" | "obsidian" | "forest" | "minimal";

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
  interactive?: boolean;
  hoverY?: number;
  cardTone?: ScrollRevealCardTone;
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
  interactive = false,
  hoverY = -3,
  cardTone = "default",
  ...rest
}: ScrollRevealProps) {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const canHover = useCanHover();
  const [settled, setSettled] = useState(false);
  const { shouldAnimate, revealed, queueDelay, reduced } = useScrollRevealState({
    element,
    allowNested,
    immediate,
    offsetY: y,
  });

  const effectiveDelay = delay > 0 ? Math.max(queueDelay, delay) : queueDelay;

  const motionProps = resolveScrollRevealMotion({
    shouldAnimate,
    revealed,
    settled,
    interactive,
    reduced: reduced === true,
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
    ref: setElement as Ref<never>,
    id,
    className,
    style,
    "data-vk-scroll-reveal": "",
    "data-vk-card-interactive": interactive ? "" : undefined,
    "data-vk-card-tone":
      interactive && cardTone !== "default" ? cardTone : undefined,
    initial: motionProps.initial,
    animate: motionProps.animate,
    transition: motionProps.transition,
    whileHover:
      interactive && canHover && reduced !== true && hoverY !== 0
        ? { y: hoverY, transition: CARD_HOVER_TRANSITION }
        : undefined,
    onAnimationComplete:
      interactive && canHover
        ? () => {
            if (revealed && !settled) {
              setSettled(true);
            }
          }
        : undefined,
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
