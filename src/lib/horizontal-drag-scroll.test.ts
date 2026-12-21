import { describe, expect, it } from "vitest";
import {
  canConsumeHorizontalWheel,
  isDesktopWebEnvironment,
  normalizeWheelDeltaY,
} from "./horizontal-drag-scroll";

function mockWindow(
  matchesByQuery: Record<string, boolean>
): Window {
  return {
    matchMedia: (query: string) => ({
      matches: Boolean(matchesByQuery[query]),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  } as unknown as Window;
}

describe("isDesktopWebEnvironment", () => {
  it("returns true for desktop browser with fine pointer and hover", () => {
    const win = mockWindow({
      "(hover: hover) and (pointer: fine)": true,
      "(display-mode: standalone)": false,
    });
    expect(isDesktopWebEnvironment(win)).toBe(true);
  });

  it("returns false for touch or coarse pointer devices", () => {
    const win = mockWindow({
      "(hover: hover) and (pointer: fine)": false,
      "(display-mode: standalone)": false,
    });
    expect(isDesktopWebEnvironment(win)).toBe(false);
  });

  it("returns false for standalone PWA mode", () => {
    const win = mockWindow({
      "(hover: hover) and (pointer: fine)": true,
      "(display-mode: standalone)": true,
    });
    expect(isDesktopWebEnvironment(win)).toBe(false);
  });

  it("returns false when matchMedia is unavailable", () => {
    expect(isDesktopWebEnvironment({} as Window)).toBe(false);
  });
});

describe("normalizeWheelDeltaY", () => {
  it("passes pixel delta through unchanged", () => {
    expect(normalizeWheelDeltaY(42, 0, 500)).toBe(42);
    expect(normalizeWheelDeltaY(-15, 0, 500)).toBe(-15);
  });

  it("converts line delta to pixels", () => {
    expect(normalizeWheelDeltaY(3, 1, 500)).toBe(84);
    expect(normalizeWheelDeltaY(-2, 1, 500)).toBe(-56);
  });

  it("converts page delta relative to container width with minimum floor", () => {
    expect(normalizeWheelDeltaY(1, 2, 600)).toBe(480);
    expect(normalizeWheelDeltaY(1, 2, 200)).toBe(240);
    expect(normalizeWheelDeltaY(-1, 2, 500)).toBe(-400);
  });
});

describe("canConsumeHorizontalWheel", () => {
  it("returns false when there is no horizontal overflow or delta is zero", () => {
    expect(canConsumeHorizontalWheel(0, 400, 400, 50)).toBe(false);
    expect(canConsumeHorizontalWheel(0, 401, 400, 50)).toBe(false);
    expect(canConsumeHorizontalWheel(50, 800, 400, 0)).toBe(false);
  });

  it("allows scrolling both ways in the middle", () => {
    expect(canConsumeHorizontalWheel(100, 800, 400, 40)).toBe(true);
    expect(canConsumeHorizontalWheel(100, 800, 400, -40)).toBe(true);
  });

  it("respects the start boundary", () => {
    expect(canConsumeHorizontalWheel(0, 800, 400, -40)).toBe(false);
    expect(canConsumeHorizontalWheel(1, 800, 400, -40)).toBe(false);
    expect(canConsumeHorizontalWheel(0, 800, 400, 40)).toBe(true);
  });

  it("respects the end boundary", () => {
    expect(canConsumeHorizontalWheel(400, 800, 400, 40)).toBe(false);
    expect(canConsumeHorizontalWheel(399, 800, 400, 40)).toBe(false);
    expect(canConsumeHorizontalWheel(400, 800, 400, -40)).toBe(true);
  });
});
