import { describe, expect, it } from "vitest";
import { shouldSilenceSystemPush } from "./sw-push-policy";

describe("shouldSilenceSystemPush", () => {
  it("returns true when any window client is visible", () => {
    expect(
      shouldSilenceSystemPush([
        { visibilityState: "hidden", focused: false },
        { visibilityState: "visible", focused: false },
      ])
    ).toBe(true);
  });

  it("returns true when any window client is focused even if visibilityState is omitted", () => {
    expect(shouldSilenceSystemPush([{ focused: true }])).toBe(true);
  });

  it("returns false when no clients are open", () => {
    expect(shouldSilenceSystemPush([])).toBe(false);
  });

  it("returns false when all clients are hidden and unfocused", () => {
    expect(
      shouldSilenceSystemPush([
        { visibilityState: "hidden", focused: false },
        { visibilityState: "hidden" },
      ])
    ).toBe(false);
  });
});

