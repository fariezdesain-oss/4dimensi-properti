"use client";

import { useEffect, useRef, type ReactNode } from "react";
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
}: {
  children: ReactNode;
  lenisEnabled?: boolean;
  lerp?: number;
}) {
  const pathname = usePathname();
  const reduced = useReducedMotion();
  const lenisRef = useRef<Lenis | null>(null);
  const prevPathnameRef = useRef(pathname);
  const isPopStateRef = useRef(false);
  const modalLockCountRef = useRef(0);

  useEffect(() => {
    const isTouchDevice =
      typeof window !== "undefined" &&
      window.matchMedia("(pointer: coarse)").matches;
    if (reduced || !lenisEnabled || isTouchDevice) return;
    const lenis = new Lenis({ lerp, smoothWheel: true, autoResize: true });
    lenisRef.current = lenis;
    const onTick = (time: number) => lenis.raf(time * 1000);
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add(onTick);
    gsap.ticker.lagSmoothing(0);

    const handleModalLock = (event: Event) => {
      const custom = event as CustomEvent<{ delta?: number }>;
      const delta = custom.detail?.delta ?? 0;
      modalLockCountRef.current = Math.max(0, modalLockCountRef.current + delta);
      if (modalLockCountRef.current > 0) {
        lenis.stop();
      } else {
        lenis.start();
        lenis.resize();
      }
    };
    window.addEventListener("vk:modal-lock", handleModalLock);

    let rafId = 0;
    const resizeObserver = new ResizeObserver(() => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        lenis.resize();
        ScrollTrigger.refresh();
      });
    });
    resizeObserver.observe(document.body);

    return () => {
      window.removeEventListener("vk:modal-lock", handleModalLock);
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      gsap.ticker.remove(onTick);
      lenis.destroy();
      if (lenisRef.current === lenis) {
        lenisRef.current = null;
      }
    };
  }, [reduced, lenisEnabled, lerp]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handlePopState = () => {
      isPopStateRef.current = true;
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useEffect(() => {
    if (pathname === prevPathnameRef.current) return;
    prevPathnameRef.current = pathname;

    const wasPopState = isPopStateRef.current;
    isPopStateRef.current = false;
    const hasHash =
      typeof window !== "undefined" && Boolean(window.location.hash);

    if (!wasPopState && !hasHash) {
      lenisRef.current?.scrollTo(0, { immediate: true, force: true });
      if (typeof window !== "undefined") {
        window.scrollTo({
          top: 0,
          left: 0,
          behavior: "instant" as ScrollBehavior,
        });
        document.documentElement.scrollTop = 0;
        document.body.scrollTop = 0;
      }
    }

    const id = requestAnimationFrame(() => {
      if (!wasPopState && !hasHash) {
        lenisRef.current?.scrollTo(0, { immediate: true, force: true });
      }
      lenisRef.current?.resize();
      ScrollTrigger.refresh();
    });
    return () => cancelAnimationFrame(id);
  }, [pathname]);

  return <>{children}</>;
}

