"use client";

import { useEffect } from "react";

const BUTTON_SELECTOR = ".dp-pub-btn, .dp-pub-motion-btn";
const SKIP_SELECTOR = ":disabled, [aria-disabled='true'], .dp-pub-no-ripple";

/**
 * Delegasi pointerdown ultra-ringan untuk efek GPU Touch Ripple pada tombol
 * halaman publik tanpa state atau re-render React.
 */
export function PublicButtonRippleBridge() {
  useEffect(() => {
    const handlePointerDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      const target = (e.target as HTMLElement | null)?.closest<HTMLElement>(
        BUTTON_SELECTOR
      );
      if (!target || target.matches(SKIP_SELECTOR)) return;

      const rect = target.getBoundingClientRect();
      if (rect.width < 12 || rect.height < 12) return;

      const cs = window.getComputedStyle(target);
      if (cs.position === "static") target.dataset.dpRippleRel = "1";
      if (cs.overflow === "visible") target.dataset.dpRippleClip = "1";

      const size = Math.max(rect.width, rect.height) * 2.2;
      const wave = document.createElement("span");
      wave.className = "dp-pub-ripple-wave";
      wave.setAttribute("aria-hidden", "true");
      wave.style.width = `${size}px`;
      wave.style.height = `${size}px`;
      wave.style.left = `${e.clientX - rect.left - size / 2}px`;
      wave.style.top = `${e.clientY - rect.top - size / 2}px`;

      target.appendChild(wave);

      let removed = false;
      const cleanup = () => {
        if (removed) return;
        removed = true;
        window.clearTimeout(fallbackTimer);
        wave.remove();
      };

      const fallbackTimer = window.setTimeout(cleanup, 460);
      wave.addEventListener("animationend", cleanup, { once: true });
    };

    document.addEventListener("pointerdown", handlePointerDown, {
      passive: true,
    });
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, []);

  return null;
}
