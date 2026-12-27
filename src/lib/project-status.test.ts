import { describe, expect, it } from "vitest";
import { computeProjectStatus } from "./project-status";

describe("computeProjectStatus", () => {
  it("mempertahankan status active saat perumahan belum memiliki unit (totalUnits = 0)", () => {
    expect(computeProjectStatus(0, 0)).toBe("active");
  });

  it("menandai sold_out saat perumahan punya unit dan seluruh stok habis tanpa booking", () => {
    expect(computeProjectStatus(0, 12)).toBe("sold_out");
    expect(computeProjectStatus(0, 12, 0)).toBe("sold_out");
  });

  it("tetap active saat seluruh unit masih berstatus dibooking (0 tersedia, >0 dibooking)", () => {
    expect(computeProjectStatus(0, 3, 3)).toBe("active");
    expect(computeProjectStatus(0, 5, 1)).toBe("active");
  });

  it("menandai active saat masih ada stok tersedia", () => {
    expect(computeProjectStatus(3, 12)).toBe("active");
    expect(computeProjectStatus(5)).toBe("active");
  });
});
