"use client";

import { useState, type ReactNode } from "react";
import { motion } from "motion/react";
import {
  CARD_HOVER_TRANSITION,
  resolveScrollRevealMotion,
  SCROLL_REVEAL_DURATION,
  SCROLL_REVEAL_SCALE,
  SCROLL_REVEAL_Y,
  ScrollRevealAncestorContext,
  useCanHover,
  useScrollRevealState,
} from "./ScrollReveal";

export function RevealCard({
  children,
  className,
  enterY = SCROLL_REVEAL_Y,
  enterScale = SCROLL_REVEAL_SCALE,
  duration = SCROLL_REVEAL_DURATION,
  immediate = false,
  hoverY = -2,
  hoverX = 0,
  hoverScale = 1,
  spotlight = true,
  "data-state": dataState,
}: {
  children: ReactNode;
  className?: string;
  enterY?: number;
  enterScale?: number;
  duration?: number;
  staggerIndex?: number;
  staggerColumns?: number;
  immediate?: boolean;
  hoverY?: number;
  hoverX?: number;
  hoverScale?: number;
  spotlight?: boolean;
  "data-state"?: string;
}) {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const canHover = useCanHover();
  const [settled, setSettled] = useState(false);
  const { shouldAnimate, revealed, queueDelay, reduced } = useScrollRevealState({
    element,
    immediate,
    offsetY: enterY,
  });

  const motionProps = resolveScrollRevealMotion({
    shouldAnimate,
    revealed,
    settled,
    interactive: true,
    reduced: reduced === true,
    y: enterY,
    scale: enterScale,
    duration,
    delay: queueDelay,
  });

  const hasHoverOffset = hoverY !== 0 || hoverX !== 0 || hoverScale !== 1;

  return (
    <motion.div
      ref={setElement}
      className={className}
      data-vk-motion="card"
      data-vk-scroll-reveal=""
      data-vk-card-interactive=""
      data-vk-spotlight={spotlight ? "" : undefined}
      data-state={dataState}
      initial={motionProps.initial}
      animate={motionProps.animate}
      transition={motionProps.transition}
      whileHover={
        canHover && reduced !== true && hasHoverOffset
          ? { y: hoverY, x: hoverX, scale: hoverScale, transition: CARD_HOVER_TRANSITION }
          : undefined
      }
      onAnimationComplete={
        canHover && hasHoverOffset
          ? () => {
              if (revealed && !settled) {
                setSettled(true);
              }
            }
          : undefined
      }
    >
      <ScrollRevealAncestorContext.Provider value={true}>
        {children}
      </ScrollRevealAncestorContext.Provider>
    </motion.div>
  );
}
