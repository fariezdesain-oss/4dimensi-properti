import { describe, expect, it } from "vitest";
import {
  computeSequentialBatchDelays,
  REVEAL_ROW_TOLERANCE_PX,
} from "./reveal-queue";

describe("reveal-queue sequential batching", () => {
  it("groups entries in the same visual row and sorts top-to-bottom then left-to-right", () => {
    expect(REVEAL_ROW_TOLERANCE_PX).toBe(24);
    const delays = computeSequentialBatchDelays(
      [
        { id: 3, top: 108, left: 600, docOrder: 3 },
        { id: 1, top: 100, left: 20, docOrder: 1 },
        { id: 2, top: 112, left: 310, docOrder: 2 },
        { id: 4, top: 420, left: 20, docOrder: 4 },
      ]
    );

    expect(delays.get(1)).toBeCloseTo(0);
    expect(delays.get(2)).toBeCloseTo(0.16);
    expect(delays.get(3)).toBeCloseTo(0.32);
    expect(delays.get(4)).toBeCloseTo(0.48);
  });

  it("caps sequential delay at maxDelay for large batches", () => {
    const entries = Array.from({ length: 8 }, (_, idx) => ({
      id: idx + 1,
      top: 100 + idx * 300,
      left: 16,
      docOrder: idx + 1,
    }));
    const delays = computeSequentialBatchDelays(entries);

    expect(delays.get(1)).toBeCloseTo(0);
    expect(delays.get(2)).toBeCloseTo(0.16);
    expect(delays.get(3)).toBeCloseTo(0.32);
    expect(delays.get(4)).toBeCloseTo(0.48);
    expect(delays.get(5)).toBeCloseTo(0.64);
    expect(delays.get(6)).toBeCloseTo(0.8);
    expect(delays.get(7)).toBeCloseTo(0.8);
    expect(delays.get(8)).toBeCloseTo(0.8);
  });

  it("assigns 0 delay to a single-item batch during slow mobile scrolling", () => {
    const delays = computeSequentialBatchDelays(
      [{ id: 9, top: 500, left: 16, docOrder: 9 }]
    );
    expect(delays.get(9)).toBeCloseTo(0);
  });

  it("cascades vertical mobile stacks top-to-bottom when entering together", () => {
    const delays = computeSequentialBatchDelays(
      [
        { id: 12, top: 740, left: 16, docOrder: 3 },
        { id: 10, top: 100, left: 16, docOrder: 1 },
        { id: 11, top: 420, left: 16, docOrder: 2 },
      ]
    );
    expect(delays.get(10)).toBeCloseTo(0);
    expect(delays.get(11)).toBeCloseTo(0.16);
    expect(delays.get(12)).toBeCloseTo(0.32);
  });
});
