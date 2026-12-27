import { describe, expect, it } from "vitest";
import {
  CARD_HOVER_TRANSITION,
  CARD_REST_TRANSITION,
  CARD_TAP_TRANSITION,
  getStaggerDelay,
  isRectInOrAboveViewport,
  resolveScrollRevealMotion,
  SCROLL_REVEAL_DURATION,
  SCROLL_REVEAL_EASE,
  SCROLL_REVEAL_HERO_DURATION,
  SCROLL_REVEAL_MAX_DELAY,
  SCROLL_REVEAL_SCALE,
  SCROLL_REVEAL_STEP,
  SCROLL_REVEAL_VIEWPORT,
  SCROLL_REVEAL_Y,
} from "./ScrollReveal";

describe("ScrollReveal ultra-smooth luxury motion engine", () => {
  it("exposes ultra-smooth luxury tokens across desktop and mobile", () => {
    expect(SCROLL_REVEAL_EASE).toEqual([0.22, 0.72, 0.28, 1]);
    expect(SCROLL_REVEAL_Y).toBe(28);
    expect(SCROLL_REVEAL_SCALE).toBe(1);
    expect(SCROLL_REVEAL_DURATION).toBe(0.95);
    expect(SCROLL_REVEAL_HERO_DURATION).toBe(1);
    expect(SCROLL_REVEAL_STEP).toBe(0.16);
    expect(SCROLL_REVEAL_MAX_DELAY).toBe(0.8);
    expect(SCROLL_REVEAL_VIEWPORT).toEqual({
      once: true,
      amount: "some",
      margin: "0px 0px -16px 0px",
    });
  });

  it("caps stagger delay per row and clamps negative indices", () => {
    expect(getStaggerDelay(0)).toBeCloseTo(0);
    expect(getStaggerDelay(1)).toBeCloseTo(0.16);
    expect(getStaggerDelay(2)).toBeCloseTo(0.32);
    expect(getStaggerDelay(3)).toBeCloseTo(0);
    expect(getStaggerDelay(5, 2, 0.06)).toBeCloseTo(0.06);
    expect(getStaggerDelay(-3, 3, 0.16)).toBeCloseTo(0);
    expect(getStaggerDelay(4, 0, 0.16)).toBeCloseTo(0);
  });

  it("disables animation without tag swap when shouldAnimate is false", () => {
    expect(
      resolveScrollRevealMotion({
        shouldAnimate: false,
        revealed: false,
        y: 28,
        duration: 0.95,
        delay: 0.32,
      })
    ).toEqual({
      initial: false,
      animate: { opacity: 1, y: 0, scale: 1 },
      transition: { duration: 0 },
    });
  });

  it("stays hidden with subtle depth scale before entering viewport", () => {
    expect(
      resolveScrollRevealMotion({
        shouldAnimate: true,
        revealed: false,
        y: 28,
        duration: 0.95,
        delay: 0.16,
      })
    ).toEqual({
      initial: { opacity: 0, y: 28, scale: 1 },
      animate: { opacity: 0, y: 28, scale: 1 },
      transition: {
        duration: 0.95,
        delay: 0.16,
        ease: [0.22, 0.72, 0.28, 1],
      },
    });
  });

  it("animates smoothly to visible with sequential queue delay once revealed", () => {
    expect(
      resolveScrollRevealMotion({
        shouldAnimate: true,
        revealed: true,
        y: 28,
        duration: 0.95,
        delay: 0.32,
      })
    ).toEqual({
      initial: { opacity: 0, y: 28, scale: 1 },
      animate: { opacity: 1, y: 0, scale: 1 },
      transition: {
        duration: 0.95,
        delay: 0.32,
        ease: [0.22, 0.72, 0.28, 1],
      },
    });
  });

  it("keeps scale at 1 when y is 0 to protect sticky containers", () => {
    expect(
      resolveScrollRevealMotion({
        shouldAnimate: true,
        revealed: false,
        y: 0,
        duration: 0.95,
        delay: 0,
      })
    ).toEqual({
      initial: { opacity: 0, y: 0, scale: 1 },
      animate: { opacity: 0, y: 0, scale: 1 },
      transition: {
        duration: 0.95,
        delay: 0,
        ease: [0.22, 0.72, 0.28, 1],
      },
    });
  });

  it("exposes fast hover, rest, and tap transitions once settled", () => {
    expect(CARD_HOVER_TRANSITION).toEqual({
      duration: 0.15,
      delay: 0,
      ease: [0.2, 0.8, 0.2, 1],
    });
    expect(CARD_REST_TRANSITION).toEqual({
      duration: 0.16,
      delay: 0,
      ease: [0.2, 0.8, 0.2, 1],
    });
    expect(CARD_TAP_TRANSITION).toEqual({
      duration: 0.09,
      delay: 0,
      ease: [0.2, 0.8, 0.2, 1],
    });
    expect(
      resolveScrollRevealMotion({
        shouldAnimate: true,
        revealed: true,
        settled: true,
        y: 28,
        duration: 0.95,
        delay: 0.48,
      })
    ).toEqual({
      initial: { opacity: 0, y: 28, scale: 1 },
      animate: { opacity: 1, y: 0, scale: 1 },
      transition: CARD_REST_TRANSITION,
    });
  });

  it("keeps fast rest transition when interactive card skips entrance animation", () => {
    expect(
      resolveScrollRevealMotion({
        shouldAnimate: false,
        revealed: true,
        interactive: true,
        reduced: false,
        y: 28,
        duration: 0.95,
        delay: 0,
      })
    ).toEqual({
      initial: false,
      animate: { opacity: 1, y: 0, scale: 1 },
      transition: CARD_REST_TRANSITION,
    });
  });

  it("uses zero transition duration for interactive card when reduced motion is enabled", () => {
    expect(
      resolveScrollRevealMotion({
        shouldAnimate: false,
        revealed: true,
        interactive: true,
        reduced: true,
        y: 28,
        duration: 0.95,
        delay: 0,
      })
    ).toEqual({
      initial: false,
      animate: { opacity: 1, y: 0, scale: 1 },
      transition: { duration: 0 },
    });
  });

  describe("isRectInOrAboveViewport", () => {
    it("returns true for elements visible inside the viewport", () => {
      expect(
        isRectInOrAboveViewport(
          { top: 200, bottom: 450, width: 600, height: 250 },
          800,
          28
        )
      ).toBe(true);
    });

    it("compensates for initial translateY offset near the bottom viewport edge", () => {
      expect(
        isRectInOrAboveViewport(
          { top: 820, bottom: 1000, width: 600, height: 180 },
          800,
          28
        )
      ).toBe(true);
    });

    it("returns false for elements clearly below the fold", () => {
      expect(
        isRectInOrAboveViewport(
          { top: 900, bottom: 1100, width: 600, height: 200 },
          800,
          28
        )
      ).toBe(false);
    });

    it("returns true for elements scrolled past above the viewport on refresh", () => {
      expect(
        isRectInOrAboveViewport(
          { top: -300, bottom: -50, width: 600, height: 250 },
          800,
          28
        )
      ).toBe(true);
    });

    it("returns false for hidden or unmeasured zero-size rects", () => {
      expect(
        isRectInOrAboveViewport(
          { top: 0, bottom: 0, width: 0, height: 0 },
          800,
          28
        )
      ).toBe(false);
    });

    it("returns false when viewportHeight is zero or negative", () => {
      expect(
        isRectInOrAboveViewport(
          { top: 100, bottom: 300, width: 600, height: 200 },
          0,
          28
        )
      ).toBe(false);
      expect(
        isRectInOrAboveViewport(
          { top: 100, bottom: 300, width: 600, height: 200 },
          -100,
          28
        )
      ).toBe(false);
    });
  });
});
