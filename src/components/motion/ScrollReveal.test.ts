import { describe, expect, it } from "vitest";
import {
  getStaggerDelay,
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
    expect(SCROLL_REVEAL_SCALE).toBe(0.975);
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
      initial: { opacity: 0, y: 28, scale: 0.975 },
      animate: { opacity: 0, y: 28, scale: 0.975 },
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
      initial: { opacity: 0, y: 28, scale: 0.975 },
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
});
