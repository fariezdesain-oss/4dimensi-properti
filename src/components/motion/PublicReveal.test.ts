import { describe, expect, it } from "vitest";
import {
  getStaggerDelay,
  PUBLIC_HERO_DURATION,
  PUBLIC_MOTION_EASE,
  PUBLIC_MOTION_Y,
  PUBLIC_SCROLL_DURATION,
  PUBLIC_VIEWPORT,
  publicHeroSettledVariants,
} from "./PublicReveal";
import { CARD_REST_TRANSITION } from "./ScrollReveal";

describe("Konfigurasi Motion Halaman Publik", () => {
  it("menggunakan token luxury unified yang konsisten dengan halaman internal", () => {
    expect(PUBLIC_MOTION_EASE).toEqual([0.22, 0.72, 0.28, 1]);
    expect(PUBLIC_MOTION_Y).toBe(28);
    expect(PUBLIC_SCROLL_DURATION).toBe(0.95);
    expect(PUBLIC_HERO_DURATION).toBe(1);
  });

  it("menggunakan whileInView once: true, amount: some, dan margin -16px agar aman di layar HP", () => {
    expect(PUBLIC_VIEWPORT.once).toBe(true);
    expect(PUBLIC_VIEWPORT.amount).toBe("some");
    expect(PUBLIC_VIEWPORT.margin).toBe("0px 0px -16px 0px");
  });

  it("membatasi stagger delay per baris agar daftar panjang tidak lambat", () => {
    expect(getStaggerDelay(0, 3, 0.06)).toBeCloseTo(0);
    expect(getStaggerDelay(1, 3, 0.06)).toBeCloseTo(0.06);
    expect(getStaggerDelay(2, 3, 0.06)).toBeCloseTo(0.12);
    expect(getStaggerDelay(3, 3, 0.06)).toBeCloseTo(0);
    expect(getStaggerDelay(4, 2, 0.06)).toBeCloseTo(0);
    expect(getStaggerDelay(5, 2, 0.06)).toBeCloseTo(0.06);
    expect(getStaggerDelay(-2, 3, 0.06)).toBeCloseTo(0);
  });

  it("switches settled hero cards to fast CARD_REST_TRANSITION on mouse leave", () => {
    expect(publicHeroSettledVariants.visible).toEqual({
      opacity: 1,
      y: 0,
      scale: 1,
      transition: CARD_REST_TRANSITION,
    });
  });
});
