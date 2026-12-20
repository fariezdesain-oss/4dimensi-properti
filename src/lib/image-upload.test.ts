import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockCompression, mockGetCachedWatermarkConfig, mockApplyWatermarkToFile } =
  vi.hoisted(() => ({
    mockCompression: vi.fn(),
    mockGetCachedWatermarkConfig: vi.fn(),
    mockApplyWatermarkToFile: vi.fn(),
  }));

vi.mock("browser-image-compression", () => ({
  default: mockCompression,
}));

vi.mock("./watermark-client", () => ({
  getCachedWatermarkConfig: mockGetCachedWatermarkConfig,
}));

vi.mock("./watermark-engine", () => ({
  MAX_CLOUDINARY_UPLOAD_BYTES: Math.floor(9.5 * 1024 * 1024),
  applyWatermarkToFile: mockApplyWatermarkToFile,
}));

import {
  compressAndUploadPhoto,
  compressImageForUpload,
  DEFAULT_COMPRESSION_OPTIONS,
  prepareLogoForUpload,
} from "./image-upload";

describe("Utilitas Kompresi & Signed Upload Klien (T-023)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCachedWatermarkConfig.mockResolvedValue({
      enabled: false,
      logoUrl: null,
      logoPublicId: null,
      mode: "single",
      position: "bottom-right",
      opacity: 0.38,
      scale: 0.2,
      marginPercent: 0.04,
      tileAngle: -28,
      tileSpacing: 1.5,
      antiTamperBlend: true,
      securityWeave: false,
    });
  });

  it("menolak file non-gambar dengan pesan bahasa Indonesia", async () => {
    const pdfFile = new File(["pdf"], "brosur.pdf", { type: "application/pdf" });
    await expect(compressImageForUpload(pdfFile)).rejects.toThrow(
      "bukan gambar"
    );
  });

  it("meneruskan opsi kompresi kualitas tinggi (maks 2560 px, ~4 MB, quality 0.94) ke browser-image-compression", async () => {
    const rawFile = new File([new Uint8Array(4000)], "rumah.jpg", {
      type: "image/jpeg",
    });
    const compressedFile = new File([new Uint8Array(500)], "rumah.webp", {
      type: "image/webp",
    });

    mockCompression.mockImplementation(async (_file, opts) => {
      opts.onProgress?.(100);
      return compressedFile;
    });

    const result = await compressImageForUpload(rawFile);
    expect(result).toBe(compressedFile);
    expect(mockCompression).toHaveBeenCalledWith(
      rawFile,
      expect.objectContaining({
        maxWidthOrHeight: 2560,
        maxSizeMB: 4,
        initialQuality: 0.94,
      })
    );
    expect(DEFAULT_COMPRESSION_OPTIONS.maxWidthOrHeight).toBe(2560);
    expect(DEFAULT_COMPRESSION_OPTIONS.maxSizeMB).toBe(4);
    expect(DEFAULT_COMPRESSION_OPTIONS.initialQuality).toBe(0.94);
  });

  it("mengunggah langsung lewat signature /api/upload-sign dan melaporkan progres tahap demi tahap", async () => {
    const rawFile = new File([new Uint8Array(4000)], "tampak-depan.jpg", {
      type: "image/jpeg",
    });
    const compressedFile = new File([new Uint8Array(800)], "tampak-depan.webp", {
      type: "image/webp",
    });
    mockCompression.mockResolvedValue(compressedFile);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            cloudName: "demo-cloud",
            apiKey: "demo-key",
            timestamp: 1700000000,
            folder: "data-properti",
            signature: "abc123signature",
          }),
          { status: 200 }
        )
      )
    );

    class MockXHR {
      status = 200;
      responseText = JSON.stringify({
        public_id: "data-properti/tampak-depan",
        secure_url:
          "https://res.cloudinary.com/demo-cloud/image/upload/v1/data-properti/tampak-depan.webp",
        width: 1200,
        height: 800,
      });
      upload: { onprogress: ((e: ProgressEvent) => void) | null } = {
        onprogress: null,
      };
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      open() {}
      send() {
        this.upload.onprogress?.({
          lengthComputable: true,
          loaded: 800,
          total: 800,
        } as ProgressEvent);
        this.onload?.();
      }
    }

    vi.stubGlobal("XMLHttpRequest", MockXHR);

    const stages: string[] = [];
    const uploaded = await compressAndUploadPhoto({
      file: rawFile,
      onProgress: (info) => stages.push(info.stage),
    });

    expect(uploaded.cloudinaryPublicId).toBe("data-properti/tampak-depan");
    expect(uploaded.width).toBe(1200);
    expect(stages).toContain("compressing");
    expect(stages).toContain("signing");
    expect(stages).toContain("uploading");
    expect(stages).toContain("done");
  });

  it("menjaga transparansi PNG/WebP logo tanpa mengonversi ke JPEG", async () => {
    const pngLogo = new File([new Uint8Array(2048)], "logo.png", {
      type: "image/png",
    });

    const preparedSmall = await prepareLogoForUpload(pngLogo);
    expect(preparedSmall).toBe(pngLogo);
    expect(mockCompression).not.toHaveBeenCalled();

    const largeBytes = new Uint8Array(5 * 1024 * 1024);
    const largePng = new File([largeBytes], "large-logo.png", {
      type: "image/png",
    });
    const resizedPng = new File([new Uint8Array(1024)], "large-logo.png", {
      type: "image/png",
    });
    mockCompression.mockResolvedValue(resizedPng);

    const preparedLarge = await prepareLogoForUpload(largePng);
    expect(preparedLarge).toBe(resizedPng);
    expect(mockCompression).toHaveBeenCalledWith(
      largePng,
      expect.objectContaining({
        maxWidthOrHeight: 1024,
        fileType: "image/png",
      })
    );
  });

  it("menerapkan watermark single-pass tanpa kompresi ganda pada siteplan dan melewati kategori profile", async () => {
    const activeWatermark = {
      enabled: true,
      logoUrl:
        "https://res.cloudinary.com/demo/image/upload/v1/data-properti/watermark/logo.png",
      logoPublicId: "data-properti/watermark/logo",
      mode: "tiling" as const,
      position: "bottom-right" as const,
      opacity: 0.4,
      scale: 0.2,
      marginPercent: 0.04,
      tileAngle: -28,
      tileSpacing: 1.5,
      antiTamperBlend: true,
      securityWeave: false,
    };
    mockGetCachedWatermarkConfig.mockResolvedValue(activeWatermark);

    const rawSiteplan = new File([new Uint8Array(3000)], "siteplan.png", {
      type: "image/png",
    });
    const watermarkedFile = new File([new Uint8Array(3200)], "siteplan.png", {
      type: "image/png",
    });
    mockApplyWatermarkToFile.mockResolvedValue({
      file: watermarkedFile,
      width: 2400,
      height: 1600,
      mimeType: "image/png",
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(
        async () =>
          new Response(
            JSON.stringify({
              cloudName: "demo-cloud",
              apiKey: "demo-key",
              timestamp: 1700000000,
              folder: "data-properti/siteplans",
              signature: "abc123signature",
            }),
            { status: 200 }
          )
      )
    );

    class MockXHR {
      status = 200;
      responseText = JSON.stringify({
        public_id: "data-properti/siteplans/sp1",
        secure_url:
          "https://res.cloudinary.com/demo-cloud/image/upload/v1/data-properti/siteplans/sp1.png",
        width: 2400,
        height: 1600,
      });
      upload: { onprogress: ((e: ProgressEvent) => void) | null } = {
        onprogress: null,
      };
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      open() {}
      send() {
        this.onload?.();
      }
    }
    vi.stubGlobal("XMLHttpRequest", MockXHR);

    const stages: string[] = [];
    const resSiteplan = await compressAndUploadPhoto({
      file: rawSiteplan,
      folder: "data-properti/siteplans",
      assetCategory: "siteplan",
      onProgress: (info) => stages.push(info.stage),
    });

    expect(resSiteplan.watermarked).toBe(true);
    expect(mockApplyWatermarkToFile).toHaveBeenCalledTimes(1);
    expect(mockCompression).not.toHaveBeenCalled();
    expect(stages).toContain("watermarking");

    mockApplyWatermarkToFile.mockClear();
    const rawAvatar = new File([new Uint8Array(2000)], "avatar.jpg", {
      type: "image/jpeg",
    });
    mockCompression.mockResolvedValue(rawAvatar);

    const resProfile = await compressAndUploadPhoto({
      file: rawAvatar,
      folder: "data-properti/profil",
      assetCategory: "profile",
    });

    expect(resProfile.watermarked).toBe(false);
    expect(mockApplyWatermarkToFile).not.toHaveBeenCalled();
    expect(mockCompression).toHaveBeenCalledTimes(1);
  });
});

