import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockCompression } = vi.hoisted(() => ({
  mockCompression: vi.fn(),
}));

vi.mock("browser-image-compression", () => ({
  default: mockCompression,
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
});

