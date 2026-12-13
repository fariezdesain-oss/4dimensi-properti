"use client";

import { useEffect, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { staggerItemVariants, useInsideStagger } from "./StaggerGroup";

export function RevealCard({
  children,
  className,
  enterY = 14,
  enterScale = 0.99,
  duration = 0.34,
  staggerIndex = 0,
  hoverY = -2,
  hoverX = 0,
  hoverScale = 1.005,
  spotlight = true,
  ...rest
}: {
  children: ReactNode;
  className?: string;
  enterY?: number;
  enterScale?: number;
  duration?: number;
  staggerIndex?: number;
  hoverY?: number;
  hoverX?: number;
  hoverScale?: number;
  spotlight?: boolean;
  "data-state"?: string;
}) {
  const reduced = useReducedMotion();
  const insideStagger = useInsideStagger();
  const [canHover, setCanHover] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const update = () => setCanHover(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  if (reduced) {
    return (
      <div
        className={className}
        data-vk-motion="card"
        data-vk-spotlight={spotlight ? "" : undefined}
        {...rest}
      >
        {children}
      </div>
    );
  }

  if (insideStagger) {
    return (
      <motion.div
        className={className}
        data-vk-motion="card"
        data-vk-spotlight={spotlight ? "" : undefined}
        variants={staggerItemVariants}
        whileHover={
          canHover ? { y: hoverY, x: hoverX, scale: hoverScale } : undefined
        }
        {...rest}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      className={className}
      data-vk-motion="card"
      data-vk-spotlight={spotlight ? "" : undefined}
      initial={{ opacity: 0, y: enterY, scale: enterScale }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{
        duration,
        delay: staggerIndex * 0.055,
        ease: [0.22, 1, 0.36, 1],
      }}
      whileHover={
        canHover ? { y: hoverY, x: hoverX, scale: hoverScale } : undefined
      }
      {...rest}
    >
      {children}
    </motion.div>
  );
}
