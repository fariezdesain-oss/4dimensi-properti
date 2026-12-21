"use client";

import { useEffect } from "react";
import {
  DRAG_THRESHOLD_PX,
  HORIZONTAL_SCROLL_SELECTOR,
  canConsumeHorizontalWheel,
  isDesktopWebEnvironment,
  normalizeWheelDeltaY,
} from "@/lib/horizontal-drag-scroll";

const MAX_VELOCITY = 40;
const MIN_START_VELOCITY = 0.6;
const MIN_GLIDE_VELOCITY = 0.4;
const FRICTION = 0.92;
const CLICK_SUPPRESS_MS = 250;

export function DesktopHorizontalScrollBridge() {
  useEffect(() => {
    if (!isDesktopWebEnvironment(window)) {
      return;
    }

    let activeContainer: HTMLElement | null = null;
    let startX = 0;
    let startScrollLeft = 0;
    let hasDragged = false;
    let lastX = 0;
    let lastTime = 0;
    let velocity = 0;
    let rafId: number | null = null;
    let suppressClickContainer: HTMLElement | null = null;
    let suppressClickUntil = 0;

    const cancelMomentum = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const detachWindowDragListeners = () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerEnd);
      window.removeEventListener("pointercancel", handlePointerEnd);
    };

    const runMomentum = (container: HTMLElement, initialVelocity: number) => {
      cancelMomentum();
      let currentVelocity = initialVelocity;

      const step = () => {
        const maxScroll = container.scrollWidth - container.clientWidth;
        if (maxScroll <= 1 || Math.abs(currentVelocity) < MIN_GLIDE_VELOCITY) {
          rafId = null;
          return;
        }

        const nextScroll = container.scrollLeft + currentVelocity;
        container.scrollLeft = nextScroll;

        if (nextScroll <= 0 || nextScroll >= maxScroll) {
          rafId = null;
          return;
        }

        currentVelocity *= FRICTION;
        rafId = window.requestAnimationFrame(step);
      };

      rafId = window.requestAnimationFrame(step);
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (!activeContainer) {
        return;
      }

      const dx = e.clientX - startX;
      if (!hasDragged && Math.abs(dx) > DRAG_THRESHOLD_PX) {
        hasDragged = true;
        activeContainer.dataset.dragging = "true";
      }

      if (!hasDragged) {
        return;
      }

      const now = performance.now();
      const dt = Math.max(now - lastTime, 1);
      const rawVelocity = ((lastX - e.clientX) / dt) * 16;
      velocity = Math.max(-MAX_VELOCITY, Math.min(MAX_VELOCITY, rawVelocity));

      activeContainer.scrollLeft = startScrollLeft - dx;
      lastX = e.clientX;
      lastTime = now;
    };

    const handlePointerEnd = () => {
      detachWindowDragListeners();

      const container = activeContainer;
      const didDrag = hasDragged;
      const releaseVelocity = velocity;

      activeContainer = null;
      hasDragged = false;
      velocity = 0;

      if (!container) {
        return;
      }

      delete container.dataset.dragging;

      if (didDrag) {
        suppressClickContainer = container;
        suppressClickUntil = performance.now() + CLICK_SUPPRESS_MS;

        const prefersReducedMotion = window.matchMedia(
          "(prefers-reduced-motion: reduce)"
        ).matches;
        if (!prefersReducedMotion && Math.abs(releaseVelocity) > MIN_START_VELOCITY) {
          runMomentum(container, releaseVelocity);
        }
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      cancelMomentum();

      if (e.pointerType !== "mouse" || e.button !== 0) {
        return;
      }

      const target = e.target as HTMLElement | null;
      const container = target?.closest<HTMLElement>(HORIZONTAL_SCROLL_SELECTOR);
      if (!container || container.scrollWidth <= container.clientWidth + 1) {
        return;
      }

      activeContainer = container;
      startX = e.clientX;
      startScrollLeft = container.scrollLeft;
      lastX = e.clientX;
      lastTime = performance.now();
      velocity = 0;
      hasDragged = false;

      window.addEventListener("pointermove", handlePointerMove);
      window.addEventListener("pointerup", handlePointerEnd);
      window.addEventListener("pointercancel", handlePointerEnd);
    };

    const handleClickCapture = (e: MouseEvent) => {
      if (
        suppressClickContainer &&
        performance.now() < suppressClickUntil &&
        suppressClickContainer.contains(e.target as Node)
      ) {
        e.preventDefault();
        e.stopPropagation();
        suppressClickContainer = null;
        suppressClickUntil = 0;
      }
    };

    const handleDragStart = (e: DragEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest(HORIZONTAL_SCROLL_SELECTOR)) {
        e.preventDefault();
      }
    };

    const handleWheel = (e: WheelEvent) => {
      cancelMomentum();

      if (e.ctrlKey) {
        return;
      }

      const target = e.target as HTMLElement | null;
      const container = target?.closest<HTMLElement>(HORIZONTAL_SCROLL_SELECTOR);
      if (!container) {
        return;
      }

      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) {
        return;
      }

      const delta = normalizeWheelDeltaY(
        e.deltaY,
        e.deltaMode,
        container.clientWidth
      );
      if (
        canConsumeHorizontalWheel(
          container.scrollLeft,
          container.scrollWidth,
          container.clientWidth,
          delta
        )
      ) {
        e.preventDefault();
        container.scrollLeft += delta;
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("click", handleClickCapture, true);
    document.addEventListener("dragstart", handleDragStart);
    document.addEventListener("wheel", handleWheel, { passive: false });

    return () => {
      cancelMomentum();
      detachWindowDragListeners();
      if (activeContainer) {
        delete activeContainer.dataset.dragging;
      }
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("click", handleClickCapture, true);
      document.removeEventListener("dragstart", handleDragStart);
      document.removeEventListener("wheel", handleWheel);
    };
  }, []);

  return null;
}
