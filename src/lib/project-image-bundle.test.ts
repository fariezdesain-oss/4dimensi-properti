import { describe, expect, it } from "vitest";
import {
  buildFlatImageFilename,
  canNativeShareFiles,
  collectUniqueProjectImageCandidates,
  hashImageBytes,
  isAllowedImageDownloadUrl,
  isMobileOrPwaDownloadContext,
  resolveImageExtension,
  slugifyFilenameSegment,
} from "./project-image-bundle";

describe("slugifyFilenameSegment", () => {
  it("normalizes text and falls back when empty", () => {
    expect(slugifyFilenameSegment("Tipe 36/72 — Tampak Depan!", "foto")).toBe(
      "tipe-36-72-tampak-depan"
    );
    expect(slugifyFilenameSegment("   ", "fallback")).toBe("fallback");
    expect(slugifyFilenameSegment(null, "denah")).toBe("denah");
  });
});

describe("isAllowedImageDownloadUrl", () => {
  it("allows HTTPS public hosts and rejects HTTP or local/private hosts", () => {
    expect(
      isAllowedImageDownloadUrl("https://res.cloudinary.com/demo/image/upload/a.jpg")
    ).toBe(true);
    expect(
      isAllowedImageDownloadUrl("http://res.cloudinary.com/demo/image/upload/a.jpg")
    ).toBe(false);
    expect(isAllowedImageDownloadUrl("https://localhost/a.jpg")).toBe(false);
    expect(isAllowedImageDownloadUrl("https://127.0.0.1/a.jpg")).toBe(false);
    expect(isAllowedImageDownloadUrl("https://192.168.1.5/a.jpg")).toBe(false);
    expect(isAllowedImageDownloadUrl("not-a-url")).toBe(false);
  });
});

describe("resolveImageExtension", () => {
  it("prefers Content-Type and falls back to URL extension or jpg", () => {
    expect(
      resolveImageExtension("image/webp; charset=utf-8", "https://x.com/img.png")
    ).toBe("webp");
    expect(resolveImageExtension("image/png", "https://x.com/noext")).toBe("png");
    expect(
      resolveImageExtension(
        "application/octet-stream",
        "https://res.cloudinary.com/demo/image/upload/sample.jpeg"
      )
    ).toBe("jpg");
    expect(resolveImageExtension(null, "https://x.com/asset")).toBe("jpg");
  });
});

describe("collectUniqueProjectImageCandidates", () => {
  it("deduplicates by Cloudinary public ID and canonical URL across different transforms", () => {
    const { candidates, skippedUrlDuplicates } = collectUniqueProjectImageCandidates({
      siteplanUrl:
        "https://res.cloudinary.com/demo/image/upload/w_600,q_auto,f_auto/v12/siteplans/main.png",
      siteplanPublicId: "siteplans/main",
      projectPhotos: [
        {
          url: "https://res.cloudinary.com/demo/image/upload/w_1200/v1/photos/front.jpg",
          cloudinaryPublicId: "photos/front",
          isCover: true,
        },
        {
          url: "https://res.cloudinary.com/demo/image/upload/w_600,q_auto,f_auto/v99/photos/front.jpg",
          cloudinaryPublicId: null,
          isCover: false,
        },
        {
          url: "https://res.cloudinary.com/demo/image/upload/v5/units/living.jpg",
          cloudinaryPublicId: "units/living",
          unitListingId: "u-1",
        },
      ],
      unitAssets: [
        {
          kind: "unit_photo",
          url: "https://res.cloudinary.com/demo/image/upload/w_600/v5/units/living.jpg",
          cloudinaryPublicId: "units/living",
          label: "Ruang Tamu",
        },
        {
          kind: "floor_plan",
          url: "https://res.cloudinary.com/demo/image/upload/v2/denah/tipe-36.png",
          cloudinaryPublicId: "denah/tipe-36",
          label: "Denah Tipe 36",
        },
        {
          kind: "floor_plan",
          url: "https://res.cloudinary.com/demo/image/upload/v12/siteplans/main.png",
          cloudinaryPublicId: "siteplans/main",
          label: "Siteplan Salinan",
        },
      ],
    });

    expect(skippedUrlDuplicates).toBe(3);
    expect(candidates.map((c) => c.category)).toEqual([
      "siteplan",
      "project_photo",
      "unit_photo",
      "floor_plan",
    ]);
    expect(candidates[0].url).toContain("/q_auto:best/");
    expect(candidates[0].url).not.toContain("f_auto");
    expect(candidates[0].url).not.toContain("w_2048");
    expect(candidates[3].url).toContain("/q_auto:best/");
    expect(candidates[3].url).not.toContain("f_auto");
    expect(candidates[3].url).not.toContain("w_2048");
    expect(candidates[1].url).toContain("/w_2048,c_limit,q_auto:best/");
    expect(candidates[1].url).not.toContain("f_auto");
  });
});

describe("hashImageBytes", () => {
  it("produces identical hashes for identical bytes and distinct hashes for different bytes", async () => {
    const a1 = new TextEncoder().encode("same-image-bytes");
    const a2 = new TextEncoder().encode("same-image-bytes");
    const b = new TextEncoder().encode("different-image-bytes");

    const hashA1 = await hashImageBytes(a1);
    const hashA2 = await hashImageBytes(a2);
    const hashB = await hashImageBytes(b);

    expect(hashA1).toBe(hashA2);
    expect(hashA1).not.toBe(hashB);
    expect(hashA1.length).toBeGreaterThan(8);
  });
});

describe("buildFlatImageFilename", () => {
  it("builds flat filenames across all categories and avoids collisions", () => {
    const usedNames = new Set<string>();

    expect(
      buildFlatImageFilename({
        projectSlug: "griya-asri",
        category: "siteplan",
        sequence: 1,
        ext: "png",
        usedNames,
      })
    ).toBe("griya-asri-siteplan.png");

    expect(
      buildFlatImageFilename({
        projectSlug: "griya-asri",
        category: "project_photo",
        sequence: 1,
        isCover: true,
        ext: "jpg",
        usedNames,
      })
    ).toBe("griya-asri-foto-01-cover.jpg");

    expect(
      buildFlatImageFilename({
        projectSlug: "griya-asri",
        category: "unit_photo",
        sequence: 1,
        label: "Ruang Tamu",
        ext: "webp",
        usedNames,
      })
    ).toBe("griya-asri-unit-01-ruang-tamu.webp");

    expect(
      buildFlatImageFilename({
        projectSlug: "griya-asri",
        category: "unit_photo",
        sequence: 2,
        label: "foto-unit",
        ext: "jpg",
        usedNames,
      })
    ).toBe("griya-asri-unit-02.jpg");

    expect(
      buildFlatImageFilename({
        projectSlug: "griya-asri",
        category: "floor_plan",
        sequence: 1,
        label: "Tipe 36/72",
        ext: "png",
        usedNames,
      })
    ).toBe("griya-asri-denah-01-tipe-36-72.png");

    // Collision check
    expect(
      buildFlatImageFilename({
        projectSlug: "griya-asri",
        category: "floor_plan",
        sequence: 1,
        label: "Tipe 36/72",
        ext: "png",
        usedNames,
      })
    ).toBe("griya-asri-denah-01-tipe-36-72-2.png");
  });
});

function createMockWindow(
  matchesByQuery: Record<string, boolean>,
  standalone = false
): Window {
  return {
    navigator: { standalone },
    matchMedia: (query: string) => ({
      matches: Boolean(matchesByQuery[query]),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  } as unknown as Window;
}

describe("isMobileOrPwaDownloadContext", () => {
  it("returns false for desktop web browser", () => {
    const win = createMockWindow({
      "(display-mode: standalone)": false,
      "(pointer: coarse)": false,
      "(max-width: 767px)": false,
    });
    expect(isMobileOrPwaDownloadContext(win)).toBe(false);
  });

  it("returns true for standalone PWA, iOS standalone, or coarse pointer", () => {
    expect(
      isMobileOrPwaDownloadContext(
        createMockWindow({ "(display-mode: standalone)": true })
      )
    ).toBe(true);
    expect(isMobileOrPwaDownloadContext(createMockWindow({}, true))).toBe(true);
    expect(
      isMobileOrPwaDownloadContext(
        createMockWindow({ "(pointer: coarse)": true })
      )
    ).toBe(true);
  });
});

describe("canNativeShareFiles", () => {
  it("returns true only when share and canShare support the provided files", () => {
    const sampleFile = new File(["img"], "foto.jpg", { type: "image/jpeg" });
    expect(
      canNativeShareFiles([sampleFile], {
        share: async () => {},
        canShare: ({ files }: ShareData) => Boolean(files && files.length > 0),
      } as unknown as Navigator)
    ).toBe(true);
    expect(
      canNativeShareFiles([], {
        share: async () => {},
        canShare: () => true,
      } as unknown as Navigator)
    ).toBe(false);
    expect(
      canNativeShareFiles([sampleFile], {
        share: async () => {},
        canShare: () => false,
      } as unknown as Navigator)
    ).toBe(false);
    expect(
      canNativeShareFiles([sampleFile], {} as unknown as Navigator)
    ).toBe(false);
  });
});
