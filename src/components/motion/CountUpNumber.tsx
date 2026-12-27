"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { SCROLL_REVEAL_VIEWPORT, useMotionEnabled } from "./ScrollReveal";

export const COUNT_UP_INITIAL_DELAY_MS = 180;

export function resolveCountUpDurationMs(delta: number): number {
  const absDelta = Math.abs(Math.round(delta));
  if (absDelta === 0) return 0;
  if (absDelta <= 5) return 950;
  if (absDelta <= 30) return 1350;
  return 1600;
}

export function interpolateCountUpValue(
  from: number,
  to: number,
  progress: number
): number {
  if (progress <= 0) return from;
  if (progress >= 1) return to;
  const eased = 1 - Math.pow(1 - progress, 3);
  return Math.round(from + (to - from) * eased);
}

export interface CountUpNumberProps {
  value: number;
  className?: string;
  delayMs?: number;
  durationMs?: number;
}

export function CountUpNumber({
  value,
  className,
  delayMs = COUNT_UP_INITIAL_DELAY_MS,
  durationMs,
}: CountUpNumberProps) {
  const safeValue = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  const reduced = useReducedMotion();
  const scopeEnabled = useMotionEnabled();
  const shouldAnimate = scopeEnabled && reduced !== true;

  const ref = useRef<HTMLSpanElement | null>(null);
  const currentValueRef = useRef(0);
  const hasAnimatedOnceRef = useRef(false);
  const [inView, setInView] = useState(false);
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    if (!shouldAnimate || inView) return;
    const el = ref.current;
    if (!el) return;

    if (typeof IntersectionObserver === "undefined") {
      let active = true;
      queueMicrotask(() => {
        if (active) setInView(true);
      });
      return () => {
        active = false;
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return;
        observer.disconnect();
        setInView(true);
      },
      {
        rootMargin: SCROLL_REVEAL_VIEWPORT.margin,
        threshold: 0,
      }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [shouldAnimate, inView]);

  useEffect(() => {
    if (!shouldAnimate || !inView) return;

    const from = currentValueRef.current;
    const to = safeValue;
    if (from === to) return;

    const resolvedDuration = durationMs ?? resolveCountUpDurationMs(to - from);
    if (resolvedDuration <= 0) {
      currentValueRef.current = to;
      hasAnimatedOnceRef.current = true;
      let active = true;
      queueMicrotask(() => {
        if (active) setDisplayValue(to);
      });
      return () => {
        active = false;
      };
    }

    const effectiveDelay = hasAnimatedOnceRef.current ? 0 : Math.max(0, delayMs);
    hasAnimatedOnceRef.current = true;

    let rafId = 0;
    let timerId: number | null = null;
    let cancelled = false;

    const startAnimation = () => {
      const startTime = performance.now();
      const tick = (now: number) => {
        if (cancelled) return;
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / resolvedDuration);
        const nextVal = interpolateCountUpValue(from, to, progress);
        currentValueRef.current = nextVal;
        setDisplayValue(nextVal);
        if (progress < 1) {
          rafId = window.requestAnimationFrame(tick);
        } else {
          currentValueRef.current = to;
          setDisplayValue(to);
        }
      };
      rafId = window.requestAnimationFrame(tick);
    };

    if (effectiveDelay > 0) {
      timerId = window.setTimeout(startAnimation, effectiveDelay);
    } else {
      startAnimation();
    }

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [shouldAnimate, inView, safeValue, delayMs, durationMs]);

  return (
    <span
      ref={ref}
      className={className ? `tabular-nums ${className}` : "tabular-nums"}
    >
      {shouldAnimate ? displayValue : safeValue}
    </span>
  );
}
