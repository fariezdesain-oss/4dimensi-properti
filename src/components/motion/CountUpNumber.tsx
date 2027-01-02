"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { useEntranceReady } from "@/components/loading/loading-context";
import {
  isRectInOrAboveViewport,
  SCROLL_REVEAL_VIEWPORT,
  useMotionEnabled,
} from "./ScrollReveal";

export const COUNT_UP_INITIAL_DELAY_MS = 180;
export const COUNT_UP_EASE: [number, number, number, number] = [
  0.22, 1, 0.36, 1,
];

export function resolveCountUpDurationMs(delta: number): number {
  const absDelta = Math.abs(Math.round(delta));
  if (absDelta === 0) return 0;
  if (absDelta === 1) return 700;
  if (absDelta <= 5) return 900;
  if (absDelta <= 30) return 1200;
  return 1450;
}

export function interpolateCountUpValue(
  from: number,
  to: number,
  progress: number
): number {
  if (progress <= 0) return from;
  if (progress >= 1) return to;
  const eased = 1 - Math.pow(1 - progress, 2);
  return Math.round(from + (to - from) * eased);
}

export interface DigitTrack {
  key: string;
  steps: string[];
  targetIndex: number;
  delayOffsetMs: number;
  appears: boolean;
  disappears: boolean;
}

export function getDigitTrackTargetY(targetIndex: number): string {
  return targetIndex <= 0 ? "0%" : `-${targetIndex * 100}%`;
}

export function buildDigitTracks(from: number, to: number): DigitTrack[] {
  const safeFrom = Number.isFinite(from) ? Math.max(0, Math.round(from)) : 0;
  const safeTo = Number.isFinite(to) ? Math.max(0, Math.round(to)) : 0;

  const fromStr = String(safeFrom);
  const toStr = String(safeTo);
  const maxLen = Math.max(fromStr.length, toStr.length);
  const delta = safeTo - safeFrom;
  const isCountingUp = delta > 0;
  const isCountingDown = delta < 0;

  const tracks: DigitTrack[] = [];

  for (let i = 0; i < maxLen; i += 1) {
    const place = maxLen - 1 - i;
    const fromIdx = i - (maxLen - fromStr.length);
    const toIdx = i - (maxLen - toStr.length);
    const startChar = fromIdx >= 0 ? fromStr[fromIdx] : "";
    const endChar = toIdx >= 0 ? toStr[toIdx] : "";
    const delayOffsetMs = Math.min(150, place * 45);

    if (startChar === "" && endChar !== "") {
      const endDigit = Number(endChar);
      const steps: string[] = [""];
      for (let d = 1; d <= endDigit; d += 1) {
        steps.push(String(d));
      }
      if (endDigit === 0) steps.push("0");
      tracks.push({
        key: `p${place}`,
        steps,
        targetIndex: steps.length - 1,
        delayOffsetMs,
        appears: true,
        disappears: false,
      });
      continue;
    }

    if (startChar !== "" && endChar === "") {
      tracks.push({
        key: `p${place}`,
        steps: [startChar, ""],
        targetIndex: 1,
        delayOffsetMs,
        appears: false,
        disappears: true,
      });
      continue;
    }

    if (startChar === endChar && !(place === 0 && isCountingUp && delta >= 10)) {
      tracks.push({
        key: `p${place}`,
        steps: [endChar],
        targetIndex: 0,
        delayOffsetMs,
        appears: false,
        disappears: false,
      });
      continue;
    }

    const startDigit = Number(startChar);
    const endDigit = Number(endChar);
    const steps: string[] = [startChar];

    if (isCountingUp) {
      const forwardSteps = (endDigit - startDigit + 10) % 10;
      const totalSteps =
        place === 0 && delta >= 10 ? 10 + forwardSteps : forwardSteps;
      for (let s = 1; s <= totalSteps; s += 1) {
        steps.push(String((startDigit + s) % 10));
      }
    } else if (isCountingDown) {
      const backwardSteps = (startDigit - endDigit + 10) % 10;
      for (let s = 1; s <= backwardSteps; s += 1) {
        steps.push(String((startDigit - s + 10) % 10));
      }
    }

    tracks.push({
      key: `p${place}`,
      steps,
      targetIndex: steps.length - 1,
      delayOffsetMs,
      appears: false,
      disappears: false,
    });
  }

  return tracks;
}

export interface CountUpNumberProps {
  value: number;
  className?: string;
  delayMs?: number;
  durationMs?: number;
}

interface RollState {
  from: number;
  to: number;
  runId: number;
  delayMs: number;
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
  const entranceReady = useEntranceReady();
  const shouldAnimate = scopeEnabled && reduced !== true;

  const ref = useRef<HTMLSpanElement | null>(null);
  const lastValueRef = useRef(0);
  const hasAnimatedOnceRef = useRef(false);
  const runIdRef = useRef(0);
  const [inView, setInView] = useState(false);
  const [roll, setRoll] = useState<RollState | null>(null);

  useEffect(() => {
    if (!shouldAnimate || inView || !entranceReady) return;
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

    if (typeof window !== "undefined") {
      const rect = el.getBoundingClientRect();
      if (isRectInOrAboveViewport(rect, window.innerHeight)) {
        let active = true;
        queueMicrotask(() => {
          if (active) setInView(true);
        });
        return () => {
          active = false;
        };
      }
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (
          !entries.some(
            (entry) => entry.isIntersecting || entry.intersectionRatio > 0
          )
        ) {
          return;
        }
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
  }, [shouldAnimate, inView, entranceReady]);

  useEffect(() => {
    if (!shouldAnimate || !inView) return;

    const from = lastValueRef.current;
    const to = safeValue;
    if (from === to) return;

    const effectiveDelay = hasAnimatedOnceRef.current ? 0 : Math.max(0, delayMs);
    const nextRunId = ++runIdRef.current;

    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      hasAnimatedOnceRef.current = true;
      lastValueRef.current = to;
      setRoll({
        from,
        to,
        runId: nextRunId,
        delayMs: effectiveDelay,
      });
    });

    return () => {
      active = false;
    };
  }, [shouldAnimate, inView, safeValue, delayMs]);

  const wrapperClassName = className
    ? `tabular-nums ${className}`
    : "tabular-nums";

  if (!shouldAnimate) {
    return (
      <span ref={ref} className={wrapperClassName}>
        {safeValue}
      </span>
    );
  }

  const activeRoll = roll ?? { from: 0, to: 0, runId: 0, delayMs: 0 };
  const tracks = buildDigitTracks(activeRoll.from, activeRoll.to);
  const totalDurationSec =
    (durationMs ?? resolveCountUpDurationMs(activeRoll.to - activeRoll.from)) /
    1000;

  return (
    <span ref={ref} className={`inline-flex items-center ${wrapperClassName}`}>
      <span className="hidden print:inline">{safeValue}</span>
      <span className="sr-only print:hidden">{safeValue}</span>
      <span className="inline-flex items-center print:hidden">
        {tracks.map((track) => {
        const isMoving = track.steps.length > 1 && totalDurationSec > 0;
        const targetPercent = getDigitTrackTargetY(track.targetIndex);
        const colDelaySec = (activeRoll.delayMs + track.delayOffsetMs) / 1000;

        const inner = (
          <span
            aria-hidden="true"
            className="relative inline-block overflow-hidden h-[1.16em] leading-[1.16em]"
          >
            <span className="invisible block select-none h-[1.16em] leading-[1.16em]">
              0
            </span>
            <motion.span
              className="absolute inset-x-0 top-0 h-[1.16em] will-change-transform"
              initial={{ y: "0%" }}
              animate={{ y: targetPercent }}
              transition={
                isMoving
                  ? {
                      duration: totalDurationSec,
                      delay: colDelaySec,
                      ease: COUNT_UP_EASE,
                    }
                  : { duration: 0 }
              }
            >
              {track.steps.map((ch, idx) => (
                <span
                  key={idx}
                  className="flex h-[1.16em] items-center justify-center select-none leading-[1.16em]"
                >
                  {ch || "\u00A0"}
                </span>
              ))}
            </motion.span>
          </span>
        );

        if (track.appears) {
          return (
            <motion.span
              key={`${activeRoll.runId}-${track.key}`}
              className="inline-flex items-center overflow-hidden"
              initial={{ maxWidth: 0, opacity: 0 }}
              animate={{ maxWidth: "1.1ch", opacity: 1 }}
              transition={{
                duration: 0.32,
                delay: activeRoll.delayMs / 1000,
                ease: COUNT_UP_EASE,
              }}
            >
              {inner}
            </motion.span>
          );
        }

        if (track.disappears) {
          return (
            <motion.span
              key={`${activeRoll.runId}-${track.key}`}
              className="inline-flex items-center overflow-hidden"
              initial={{ maxWidth: "1.1ch", opacity: 1 }}
              animate={{ maxWidth: 0, opacity: 0 }}
              transition={{
                duration: 0.32,
                delay: colDelaySec + Math.max(0, totalDurationSec - 0.32),
                ease: COUNT_UP_EASE,
              }}
            >
              {inner}
            </motion.span>
          );
        }

        return (
          <span
            key={`${activeRoll.runId}-${track.key}`}
            className="inline-flex items-center overflow-hidden"
          >
            {inner}
          </span>
        );
      })}
      </span>
    </span>
  );
}
