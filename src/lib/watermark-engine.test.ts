import { describe, expect, it } from "vitest";
import {
  computeSingleWatermarkBox,
  computeTilingWatermarkBoxes,
  computeWatermarkLogoSize,
  createDeterministicHash,
  selectExportPlan,
} from "./watermark-engine";

describe("Mesin Geometri & Ekspor Watermark", () => {
  it("mempertahankan rasio aspek logo dan membatasi ukuran maksimal", () => {
    const landscape = computeWatermarkLogoSize(1600, 1000, 800, 400, 0.2);
    expect(landscape.width / landscape.height).toBeCloseTo(2, 1);

    const portrait = computeWatermarkLogoSize(1600, 1000, 400, 800, 0.2);
    expect(portrait.height / portrait.width).toBeCloseTo(2, 1);
  });

  it("menghitung 9 posisi mode single secara presisi sesuai margin", () => {
    const tl = computeSingleWatermarkBox(1000, 800, 400, 200, {
      position: "top-left",
      scale: 0.2,
      marginPercent: 0.05,
    });
    const br = computeSingleWatermarkBox(1000, 800, 400, 200, {
      position: "bottom-right",
      scale: 0.2,
      marginPercent: 0.05,
    });
    const center = computeSingleWatermarkBox(1000, 800, 400, 200, {
      position: "center",
      scale: 0.2,
      marginPercent: 0.05,
    });

    expect(tl.x).toBe(40);
    expect(tl.y).toBe(40);
    expect(br.x + br.width).toBe(960);
    expect(br.y + br.height).toBe(760);
    expect(center.x).toBe(Math.round((1000 - center.width) / 2));
    expect(center.y).toBe(Math.round((800 - center.height) / 2));
  });

  it("menempatkan logo sesuai customX dan customY serta membatasi di dalam kanvas", () => {
    const free = computeSingleWatermarkBox(1000, 800, 400, 200, {
      position: "bottom-right",
      scale: 0.2,
      marginPercent: 0.04,
      customX: 0.3,
      customY: 0.4,
    });
    expect(free.x).toBe(Math.round(300 - free.width / 2));
    expect(free.y).toBe(Math.round(320 - free.height / 2));

    const clamped = computeSingleWatermarkBox(1000, 800, 400, 200, {
      position: "top-left",
      scale: 0.2,
      marginPercent: 0.04,
      customX: 1,
      customY: 0,
    });
    expect(clamped.x + clamped.width).toBe(1000);
    expect(clamped.y).toBe(0);
  });

  it("menggeser pola tiling secara halus saat tileOffsetX atau tileOffsetY diubah", () => {
    const base = computeTilingWatermarkBoxes(1200, 800, 300, 150, {
      scale: 0.18,
      tileAngle: -28,
      tileSpacing: 1.5,
      antiTamperBlend: false,
      tileOffsetX: 0,
      tileOffsetY: 0,
    });
    const shifted = computeTilingWatermarkBoxes(1200, 800, 300, 150, {
      scale: 0.18,
      tileAngle: -28,
      tileSpacing: 1.5,
      antiTamperBlend: false,
      tileOffsetX: 0.35,
      tileOffsetY: 0.2,
    });
    expect(shifted).not.toEqual(base);
    expect(shifted.length).toBeGreaterThan(4);
  });

  it("menghasilkan pola tiling bata terseling dengan jitter deterministik saat antiTamperBlend aktif", () => {
    const noJitter = computeTilingWatermarkBoxes(1200, 800, 300, 150, {
      scale: 0.18,
      tileAngle: -28,
      tileSpacing: 1.5,
      antiTamperBlend: false,
    });
    const withJitterA = computeTilingWatermarkBoxes(1200, 800, 300, 150, {
      scale: 0.18,
      tileAngle: -28,
      tileSpacing: 1.5,
      antiTamperBlend: true,
    });
    const withJitterB = computeTilingWatermarkBoxes(1200, 800, 300, 150, {
      scale: 0.18,
      tileAngle: -28,
      tileSpacing: 1.5,
      antiTamperBlend: true,
    });

    expect(noJitter.length).toBeGreaterThan(4);
    expect(withJitterA).toEqual(withJitterB);
    expect(withJitterA.some((b) => b.rotationRad !== noJitter[0].rotationRad)).toBe(true);
    expect(createDeterministicHash("seed-1")).toBe(createDeterministicHash("seed-1"));
  });

  it("memilih urutan ekspor PNG lossless terlebih dahulu untuk siteplan dan denah", () => {
    const siteplanPlan = selectExportPlan("image/jpeg", "siteplan");
    expect(siteplanPlan[0]?.mime).toBe("image/png");

    const floorPlanPlan = selectExportPlan("image/webp", "floor_plan");
    expect(floorPlanPlan[0]?.mime).toBe("image/png");

    const cameraPlan = selectExportPlan("image/jpeg", "property_photo");
    expect(cameraPlan[0]?.mime).toBe("image/webp");
    expect(cameraPlan[0]?.quality).toBe(0.97);
  });
});
