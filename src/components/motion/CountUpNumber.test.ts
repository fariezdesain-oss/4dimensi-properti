import { describe, expect, it } from "vitest";
import {
  COUNT_UP_INITIAL_DELAY_MS,
  interpolateCountUpValue,
  resolveCountUpDurationMs,
} from "./CountUpNumber";

describe("CountUpNumber adaptive luxury pacing", () => {
  it("uses 180ms initial delay so counter starts smoothly as card opens", () => {
    expect(COUNT_UP_INITIAL_DELAY_MS).toBe(180);
  });

  it("picks adaptive duration so small and large numbers never jump too fast", () => {
    expect(resolveCountUpDurationMs(0)).toBe(0);
    expect(resolveCountUpDurationMs(1)).toBe(950);
    expect(resolveCountUpDurationMs(2)).toBe(950);
    expect(resolveCountUpDurationMs(3)).toBe(950);
    expect(resolveCountUpDurationMs(5)).toBe(950);
    expect(resolveCountUpDurationMs(6)).toBe(1350);
    expect(resolveCountUpDurationMs(17)).toBe(1350);
    expect(resolveCountUpDurationMs(30)).toBe(1350);
    expect(resolveCountUpDurationMs(31)).toBe(1600);
    expect(resolveCountUpDurationMs(120)).toBe(1600);
    expect(resolveCountUpDurationMs(-17)).toBe(1350);
  });

  it("interpolates with smooth cubic ease-out in both directions", () => {
    expect(interpolateCountUpValue(0, 100, -0.2)).toBe(0);
    expect(interpolateCountUpValue(0, 100, 0)).toBe(0);
    expect(interpolateCountUpValue(0, 100, 0.5)).toBe(88);
    expect(interpolateCountUpValue(0, 100, 1)).toBe(100);
    expect(interpolateCountUpValue(0, 100, 1.5)).toBe(100);
    expect(interpolateCountUpValue(17, 16, 0)).toBe(17);
    expect(interpolateCountUpValue(17, 16, 1)).toBe(16);
  });
});

