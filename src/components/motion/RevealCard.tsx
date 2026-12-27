"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import {
  resolveScrollRevealMotion,
  SCROLL_REVEAL_DURATION,
  SCROLL_REVEAL_SCALE,
  SCROLL_REVEAL_Y,
  ScrollRevealAncestorContext,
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
  hoverScale = 1.005,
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
  const ref = useRef<HTMLDivElement | null>(null);
  const { shouldAnimate, revealed, queueDelay, reduced } = useScrollRevealState({
    ref,
    immediate,
  });
  const [canHover, setCanHover] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const update = () => setCanHover(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const motionProps = resolveScrollRevealMotion({
    shouldAnimate,
    revealed,
    y: enterY,
    scale: enterScale,
    duration,
    delay: queueDelay,
  });

  return (
    <motion.div
      ref={ref}
      className={className}
      data-vk-motion="card"
      data-vk-scroll-reveal=""
      data-vk-spotlight={spotlight ? "" : undefined}
      data-state={dataState}
      initial={motionProps.initial}
      animate={motionProps.animate}
      transition={motionProps.transition}
      whileHover={
        canHover && reduced !== true
          ? { y: hoverY, x: hoverX, scale: hoverScale }
          : undefined
      }
    >
      <ScrollRevealAncestorContext.Provider value={true}>
        {children}
      </ScrollRevealAncestorContext.Provider>
    </motion.div>
  );
}
