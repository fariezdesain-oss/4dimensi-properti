import { describe, expect, it } from "vitest";
import {
  getStaggerDelay,
  PUBLIC_MOTION_EASE,
  PUBLIC_MOTION_Y,
  PUBLIC_VIEWPORT,
} from "./PublicReveal";

describe("Konfigurasi Motion Halaman Publik", () => {
  it("menggunakan easing cubic-bezier organik dan pergeseran Y 20px", () => {
    expect(PUBLIC_MOTION_EASE).toEqual([0.22, 1, 0.36, 1]);
    expect(PUBLIC_MOTION_Y).toBe(20);
  });

  it("menggunakan whileInView once: true dan amount: some agar aman di layar HP", () => {
    expect(PUBLIC_VIEWPORT.once).toBe(true);
    expect(PUBLIC_VIEWPORT.amount).toBe("some");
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
});
