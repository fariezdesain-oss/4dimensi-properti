import { describe, expect, it } from "vitest";
import { computeProjectStatus } from "./project-status";

describe("computeProjectStatus", () => {
  it("mempertahankan status active saat perumahan belum memiliki unit (totalUnits = 0)", () => {
    expect(computeProjectStatus(0, 0)).toBe("active");
  });

  it("menandai sold_out saat perumahan punya unit dan seluruh stok habis", () => {
    expect(computeProjectStatus(0, 12)).toBe("sold_out");
  });

  it("menandai active saat masih ada stok tersedia", () => {
    expect(computeProjectStatus(3, 12)).toBe("active");
    expect(computeProjectStatus(5)).toBe("active");
  });
});
