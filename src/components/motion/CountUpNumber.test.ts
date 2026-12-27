import { describe, expect, it } from "vitest";
import {
  buildDigitTracks,
  COUNT_UP_EASE,
  COUNT_UP_INITIAL_DELAY_MS,
  getDigitTrackTargetY,
  interpolateCountUpValue,
  resolveCountUpDurationMs,
} from "./CountUpNumber";

describe("CountUpNumber smooth vertical digit-roll", () => {
  it("uses 180ms initial delay and smooth luxury deceleration ease", () => {
    expect(COUNT_UP_INITIAL_DELAY_MS).toBe(180);
    expect(COUNT_UP_EASE).toEqual([0.22, 1, 0.36, 1]);
  });

  it("picks adaptive duration so small and large numbers glide smoothly", () => {
    expect(resolveCountUpDurationMs(0)).toBe(0);
    expect(resolveCountUpDurationMs(1)).toBe(700);
    expect(resolveCountUpDurationMs(2)).toBe(900);
    expect(resolveCountUpDurationMs(3)).toBe(900);
    expect(resolveCountUpDurationMs(5)).toBe(900);
    expect(resolveCountUpDurationMs(6)).toBe(1200);
    expect(resolveCountUpDurationMs(17)).toBe(1200);
    expect(resolveCountUpDurationMs(30)).toBe(1200);
    expect(resolveCountUpDurationMs(31)).toBe(1450);
    expect(resolveCountUpDurationMs(120)).toBe(1450);
    expect(resolveCountUpDurationMs(-17)).toBe(1200);
  });

  it("interpolates with softer quadratic ease-out in both directions", () => {
    expect(interpolateCountUpValue(0, 100, -0.2)).toBe(0);
    expect(interpolateCountUpValue(0, 100, 0)).toBe(0);
    expect(interpolateCountUpValue(0, 100, 0.5)).toBe(75);
    expect(interpolateCountUpValue(0, 100, 1)).toBe(100);
    expect(interpolateCountUpValue(0, 100, 1.5)).toBe(100);
    expect(interpolateCountUpValue(17, 16, 0)).toBe(17);
    expect(interpolateCountUpValue(17, 16, 1)).toBe(16);
  });

  describe("buildDigitTracks", () => {
    it("keeps zero stationary", () => {
      const tracks = buildDigitTracks(0, 0);
      expect(tracks).toHaveLength(1);
      expect(tracks[0]?.steps).toEqual(["0"]);
      expect(tracks[0]?.targetIndex).toBe(0);
      expect(tracks[0]?.appears).toBe(false);
      expect(tracks[0]?.disappears).toBe(false);
    });

    it("rolls small numbers smoothly step by step", () => {
      const tracks = buildDigitTracks(0, 3);
      expect(tracks).toHaveLength(1);
      expect(tracks[0]?.steps).toEqual(["0", "1", "2", "3"]);
      expect(tracks[0]?.targetIndex).toBe(3);
    });

    it("builds appearing tens column and wrapping ones column for 0 -> 17", () => {
      const tracks = buildDigitTracks(0, 17);
      expect(tracks).toHaveLength(2);

      const tens = tracks[0];
      expect(tens?.steps).toEqual(["", "1"]);
      expect(tens?.targetIndex).toBe(1);
      expect(tens?.appears).toBe(true);
      expect(tens?.disappears).toBe(false);

      const ones = tracks[1];
      expect(ones?.steps).toHaveLength(18);
      expect(ones?.steps[0]).toBe("0");
      expect(ones?.steps[ones.steps.length - 1]).toBe("7");
      expect(ones?.targetIndex).toBe(17);
    });

    it("rolls down smoothly for 17 -> 16", () => {
      const tracks = buildDigitTracks(17, 16);
      expect(tracks).toHaveLength(2);
      expect(tracks[0]?.steps).toEqual(["1"]);
      expect(tracks[0]?.targetIndex).toBe(0);
      expect(tracks[1]?.steps).toEqual(["7", "6"]);
      expect(tracks[1]?.targetIndex).toBe(1);
    });

    it("collapses leading digit smoothly for 10 -> 9", () => {
      const tracks = buildDigitTracks(10, 9);
      expect(tracks).toHaveLength(2);
      expect(tracks[0]?.steps).toEqual(["1", ""]);
      expect(tracks[0]?.disappears).toBe(true);
      expect(tracks[0]?.targetIndex).toBe(1);
      expect(tracks[1]?.steps).toEqual(["0", "9"]);
      expect(tracks[1]?.targetIndex).toBe(1);
    });

    it("caps each column track length for large numbers", () => {
      const tracks = buildDigitTracks(0, 120);
      expect(tracks).toHaveLength(3);
      for (const track of tracks) {
        expect(track.steps.length).toBeLessThanOrEqual(19);
      }
      expect(tracks[0]?.steps[tracks[0].steps.length - 1]).toBe("1");
      expect(tracks[1]?.steps[tracks[1].steps.length - 1]).toBe("2");
      expect(tracks[2]?.steps[tracks[2].steps.length - 1]).toBe("0");
    });
  });

  describe("getDigitTrackTargetY", () => {
    it("returns exact integer multiples of 100% per digit slot", () => {
      expect(getDigitTrackTargetY(-2)).toBe("0%");
      expect(getDigitTrackTargetY(0)).toBe("0%");
      expect(getDigitTrackTargetY(1)).toBe("-100%");
      expect(getDigitTrackTargetY(17)).toBe("-1700%");
    });
  });
});
