import { describe, expect, it } from "vitest";
import {
  DEFAULT_WATERMARK_CONFIG,
  isValidWatermarkLogoUrl,
  parseStoredWatermarkConfig,
  shouldApplyWatermarkForCategory,
  shouldPreferLosslessOutput,
  toWatermarkSummary,
  watermarkConfigSchema,
} from "./watermark-config";

const VALID_LOGO_URL =
  "https://res.cloudinary.com/demo/image/upload/v1700/data-properti/watermark/logo.png";

describe("Konfigurasi & Validasi Watermark", () => {
  it("menerima URL Cloudinary valid dan menolak host asing", () => {
    expect(isValidWatermarkLogoUrl(VALID_LOGO_URL)).toBe(true);
    expect(isValidWatermarkLogoUrl("https://evil.example/logo.png")).toBe(false);
    expect(isValidWatermarkLogoUrl("http://res.cloudinary.com/demo/image/upload/a.png")).toBe(false);
  });

  it("memvalidasi rentang opacity, scale, angle, dan spacing", () => {
    const ok = watermarkConfigSchema.safeParse({
      ...DEFAULT_WATERMARK_CONFIG,
      enabled: true,
      logoUrl: VALID_LOGO_URL,
      logoPublicId: "data-properti/watermark/logo",
      mode: "tiling",
      opacity: 0.45,
      scale: 0.25,
      tileAngle: -30,
      tileSpacing: 1.8,
    });
    expect(ok.success).toBe(true);

    expect(
      watermarkConfigSchema.safeParse({ opacity: 0.05 }).success
    ).toBe(true);
    expect(
      watermarkConfigSchema.safeParse({ opacity: 1 }).success
    ).toBe(true);
    expect(
      watermarkConfigSchema.safeParse({ opacity: 0.04 }).success
    ).toBe(false);
    expect(
      watermarkConfigSchema.safeParse({ opacity: 1.05 }).success
    ).toBe(false);
    expect(
      watermarkConfigSchema.safeParse({ scale: 0.02 }).success
    ).toBe(false);
    expect(
      watermarkConfigSchema.safeParse({ tileAngle: 90 }).success
    ).toBe(false);
    expect(
      watermarkConfigSchema.safeParse({ tileSpacing: 5 }).success
    ).toBe(false);
  });

  it("fallback ke default saat JSON tersimpan rusak atau kosong", () => {
    expect(parseStoredWatermarkConfig(null)).toEqual(DEFAULT_WATERMARK_CONFIG);
    expect(parseStoredWatermarkConfig("")).toEqual(DEFAULT_WATERMARK_CONFIG);
    expect(parseStoredWatermarkConfig("{invalid-json")).toEqual(
      DEFAULT_WATERMARK_CONFIG
    );
  });

  it("menerapkan watermark ke foto properti/siteplan/denah dan mengecualikan profil/logo", () => {
    expect(shouldApplyWatermarkForCategory(undefined)).toBe(true);
    expect(shouldApplyWatermarkForCategory("property_photo")).toBe(true);
    expect(shouldApplyWatermarkForCategory("siteplan")).toBe(true);
    expect(shouldApplyWatermarkForCategory("floor_plan")).toBe(true);
    expect(shouldApplyWatermarkForCategory("unit_photo")).toBe(true);

    expect(shouldApplyWatermarkForCategory("profile")).toBe(false);
    expect(shouldApplyWatermarkForCategory("brochure")).toBe(false);
    expect(shouldApplyWatermarkForCategory("watermark_logo")).toBe(false);
  });

  it("memilih output lossless untuk PNG, siteplan, dan denah", () => {
    expect(shouldPreferLosslessOutput("image/png", "property_photo")).toBe(true);
    expect(shouldPreferLosslessOutput("image/jpeg", "siteplan")).toBe(true);
    expect(shouldPreferLosslessOutput("image/jpeg", "floor_plan")).toBe(true);
    expect(shouldPreferLosslessOutput("image/jpeg", "property_photo")).toBe(false);
  });

  it("ringkasan watermark memakai logo emas default bila logoUrl kosong", () => {
    const summary = toWatermarkSummary({
      ...DEFAULT_WATERMARK_CONFIG,
      enabled: true,
      logoUrl: null,
    });
    expect(summary.enabled).toBe(true);
    expect(summary.hasLogo).toBe(true);
    expect(summary.logoUrl).toBe("/icons/logo-mark.png");
  });

  it("menggunakan default Mode Single, posisi tengah, opacity 15%, dan ukuran 25%", () => {
    const parsedDefaults = watermarkConfigSchema.parse({});
    expect(DEFAULT_WATERMARK_CONFIG.mode).toBe("single");
    expect(DEFAULT_WATERMARK_CONFIG.position).toBe("center");
    expect(DEFAULT_WATERMARK_CONFIG.opacity).toBe(0.15);
    expect(DEFAULT_WATERMARK_CONFIG.scale).toBe(0.25);

    expect(parsedDefaults.mode).toBe("single");
    expect(parsedDefaults.position).toBe("center");
    expect(parsedDefaults.opacity).toBe(0.15);
    expect(parsedDefaults.scale).toBe(0.25);
  });
});
