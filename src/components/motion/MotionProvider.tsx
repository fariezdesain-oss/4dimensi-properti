"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { useReducedMotion } from "motion/react";

gsap.registerPlugin(ScrollTrigger);

export function MotionProvider({
  children,
  lenisEnabled = true,
  lerp = 0.1,
  duration = 1.0,
}: {
  children: ReactNode;
  lenisEnabled?: boolean;
  lerp?: number;
  duration?: number;
}) {
  const pathname = usePathname();
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced || !lenisEnabled) return;
    const lenis = new Lenis({ lerp, duration, smoothWheel: true });
    const onTick = (time: number) => lenis.raf(time * 1000);
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add(onTick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(onTick);
      lenis.destroy();
    };
  }, [reduced, lenisEnabled, lerp, duration]);

  useEffect(() => {
    if (!reduced) {
      const id = requestAnimationFrame(() => ScrollTrigger.refresh());
      return () => cancelAnimationFrame(id);
    }
  }, [pathname, reduced]);

  return <>{children}</>;
}

