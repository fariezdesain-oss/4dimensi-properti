import { describe, expect, it } from "vitest";
import {
  groupUnitsByBlock,
  incrementUnitCode,
  normalizeBlockKey,
  validateBatchBlocks,
} from "@/lib/unit-assets";

describe("unit-assets helpers", () => {
  it("normalizes block names case-insensitively and collapses spaces", () => {
    expect(normalizeBlockKey("  Blok   A ")).toBe("blok a");
    expect(normalizeBlockKey("BLOK A")).toBe("blok a");
    expect(normalizeBlockKey(null)).toBe("");
  });

  it("rejects blocks that already exist in the project", () => {
    const res = validateBatchBlocks(["Blok A"], ["blok  a", "Blok B"]);
    expect(res.hasErrors).toBe(true);
    expect(res.errorsByIndex[0]).toContain("sudah tersedia");
    expect(res.errorsByIndex[1]).toBeUndefined();
  });

  it("allows contiguous rows of the same block but rejects non-contiguous repeats", () => {
    const ok = validateBatchBlocks([], ["Blok B", "Blok B", "Blok C", "Blok C"]);
    expect(ok.hasErrors).toBe(false);

    const bad = validateBatchBlocks([], ["Blok B", "Blok C", "Blok B"]);
    expect(bad.hasErrors).toBe(true);
    expect(bad.errorsByIndex[2]).toContain("sudah digunakan");
  });

  it("increments trailing numbers while preserving zero padding", () => {
    expect(incrementUnitCode("A1")).toBe("A2");
    expect(incrementUnitCode("A-09")).toBe("A-10");
    expect(incrementUnitCode("No. 01")).toBe("No. 02");
    expect(incrementUnitCode("Hook")).toBe("");
    expect(incrementUnitCode("")).toBe("");
  });

  it("groups units by block naturally and places unnamed units last", () => {
    const groups = groupUnitsByBlock([
      { blockName: null, unitsTotal: 1, unitsAvailable: 1 },
      { blockName: "Blok B", unitsTotal: 1, unitsAvailable: 0 },
      { blockName: "Blok A", unitsTotal: 1, unitsAvailable: 1 },
      { blockName: "blok a", unitsTotal: 1, unitsAvailable: 1 },
    ]);

    expect(groups.map((g) => g.label)).toEqual(["Blok A", "Blok B", null]);
    expect(groups[0].totalUnits).toBe(2);
    expect(groups[0].totalAvailable).toBe(2);
    expect(groups[1].totalAvailable).toBe(0);
  });
});
