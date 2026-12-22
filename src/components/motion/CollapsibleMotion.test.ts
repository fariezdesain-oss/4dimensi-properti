import { describe, expect, it } from "vitest";
import {
  COLLAPSIBLE_MOTION_DURATION,
  COLLAPSIBLE_MOTION_EASE,
  getCollapsibleTransition,
} from "./CollapsibleMotion";

describe("CollapsibleMotion", () => {
  it("menghasilkan durasi nol saat prefers-reduced-motion aktif", () => {
    expect(getCollapsibleTransition(true)).toEqual({ duration: 0 });
  });

  it("menghasilkan transisi halus dan responsif saat motion aktif", () => {
    expect(COLLAPSIBLE_MOTION_DURATION).toBeGreaterThanOrEqual(0.25);
    expect(COLLAPSIBLE_MOTION_DURATION).toBeLessThanOrEqual(0.5);
    expect(getCollapsibleTransition(false)).toEqual({
      duration: COLLAPSIBLE_MOTION_DURATION,
      ease: COLLAPSIBLE_MOTION_EASE,
    });
  });
});

