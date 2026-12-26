import { describe, expect, it } from "vitest";
import { DEFAULT_WATERMARK_CONFIG } from "./watermark-config";
import {
  buildQuickEnableWatermarkPayload,
  formatWatermarkDefaultSummary,
  shouldPromptWatermarkReminder,
} from "./watermark-reminder";

describe("watermark-reminder helpers", () => {
  it("memunculkan pengingat hanya ketika watermark nonaktif dan belum ditutup pada sesi form ini", () => {
    expect(
      shouldPromptWatermarkReminder({
        enabled: false,
        alreadyDismissedInVisit: false,
      })
    ).toBe(true);

    expect(
      shouldPromptWatermarkReminder({
        enabled: true,
        alreadyDismissedInVisit: false,
      })
    ).toBe(false);

    expect(
      shouldPromptWatermarkReminder({
        enabled: false,
        alreadyDismissedInVisit: true,
      })
    ).toBe(false);
  });

  it("buildQuickEnableWatermarkPayload mengaktifkan watermark tanpa menghapus logo atau posisi pribadi", () => {
    const customConfig = {
      ...DEFAULT_WATERMARK_CONFIG,
      enabled: false,
      logoUrl:
        "https://res.cloudinary.com/demo/image/upload/v1/data-properti/watermark/u1/logo.png",
      logoPublicId: "data-properti/watermark/u1/logo",
      mode: "tiling" as const,
      position: "bottom-right" as const,
      opacity: 0.55,
    };

    const next = buildQuickEnableWatermarkPayload(customConfig);
    expect(next.enabled).toBe(true);
    expect(next.logoUrl).toBe(customConfig.logoUrl);
    expect(next.logoPublicId).toBe(customConfig.logoPublicId);
    expect(next.mode).toBe("tiling");
    expect(next.position).toBe("bottom-right");
    expect(next.opacity).toBe(0.55);
  });

  it("formatWatermarkDefaultSummary menampilkan ringkasan bawaan dan kustom secara jelas", () => {
    expect(formatWatermarkDefaultSummary(DEFAULT_WATERMARK_CONFIG)).toBe(
      "Logo bawaan 4Dimensi Properti · Posisi Tengah · Opacity 15% · Ukuran 25%"
    );

    expect(
      formatWatermarkDefaultSummary({
        ...DEFAULT_WATERMARK_CONFIG,
        logoUrl:
          "https://res.cloudinary.com/demo/image/upload/v1/data-properti/watermark/u1/logo.png",
        mode: "tiling",
      })
    ).toBe("Logo pribadi Anda · Mode Tiling · Opacity 15% · Ukuran 25%");

    expect(
      formatWatermarkDefaultSummary({
        ...DEFAULT_WATERMARK_CONFIG,
        position: "bottom-right",
        opacity: 0.4,
        scale: 0.3,
      })
    ).toBe("Logo bawaan 4Dimensi Properti · Posisi Kanan Bawah · Opacity 40% · Ukuran 30%");
  });
});
