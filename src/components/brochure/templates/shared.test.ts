import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Template as DiagonalNavyGold } from "./diagonal-navy-gold";
import { Template as LimeIsometric } from "./lime-isometric";
import { Template as NavyChevron } from "./navy-chevron";
import { buildDefaultBrochureState, type BrochureState } from "@/lib/brochure/schema";
import type { BrochurePalette } from "@/lib/brochure/manifests";
import type { PublicBrochureProject } from "@/lib/public-brochure";
import {
  DEFAULT_BROCHURE_LOGO_URL,
  fitBrochureTitleFontSize,
  resolveBrochureData,
  resolveBrochureLogoUrl,
  withCorsCacheKey,
} from "./shared";

const SAMPLE_PALETTE: BrochurePalette = {
  bg: "#FFFFFF",
  surface: "#F4F6F8",
  primary: "#0B3E52",
  secondary: "#1B5E73",
  accent: "#F2A71B",
  onPrimary: "#FFFFFF",
  onAccent: "#0B3E52",
  text: "#111827",
  muted: "#6B7280",
  border: "#E5E7EB",
};

function makeFixture(overrides?: {
  email?: string | null;
  website?: string | null;
  brandName?: string | null;
}): { project: PublicBrochureProject; brochure: BrochureState } {
  const brochure = buildDefaultBrochureState(
    { coverPhotoUrl: null, galleryUrls: [] },
    "Sales Test"
  );
  brochure.config.brand.brandName = overrides?.brandName ?? "Brand Contoh";
  brochure.config.contact.whatsappNumber = "081234567890";
  brochure.config.contact.email = overrides?.email ?? null;
  brochure.config.contact.website = overrides?.website ?? null;

  const project: PublicBrochureProject = {
    id: "00000000-0000-4000-8000-000000000001",
    brochureId: null,
    name: "Griya Harmoni",
    developerName: "PT Harmoni",
    area: "Bandung",
    address: "Jl. Merdeka No. 10, Bandung",
    mapsUrl: null,
    housingType: "komersil",
    status: "active",
    description: "Hunian nyaman dekat pusat kota.",
    coverPhotoUrl: null,
    paymentNotes: null,
    units: [],
    payments: [],
    brochure,
    hasSavedBrochure: false,
  };

  return { project, brochure };
}

describe("resolveBrochureLogoUrl", () => {
  it("returns the official gold default logo when logoUrl is null, undefined, or blank", () => {
    expect(DEFAULT_BROCHURE_LOGO_URL).toBe("/icons/logo-mark.png");
    expect(resolveBrochureLogoUrl(null)).toBe(DEFAULT_BROCHURE_LOGO_URL);
    expect(resolveBrochureLogoUrl(undefined)).toBe(DEFAULT_BROCHURE_LOGO_URL);
    expect(resolveBrochureLogoUrl("")).toBe(DEFAULT_BROCHURE_LOGO_URL);
    expect(resolveBrochureLogoUrl("   ")).toBe(DEFAULT_BROCHURE_LOGO_URL);
  });

  it("returns the trimmed custom logo URL when provided", () => {
    expect(
      resolveBrochureLogoUrl(
        "  https://res.cloudinary.com/demo/image/upload/v1/logo.png  "
      )
    ).toBe("https://res.cloudinary.com/demo/image/upload/v1/logo.png");
  });
});

describe("withCorsCacheKey", () => {
  it("appends cors=1 to http and https image URLs to avoid non-CORS cache collisions", () => {
    expect(
      withCorsCacheKey(
        "https://res.cloudinary.com/demo/image/upload/v1/cover.webp"
      )
    ).toBe(
      "https://res.cloudinary.com/demo/image/upload/v1/cover.webp?cors=1"
    );

    expect(
      withCorsCacheKey("https://example.com/photo.jpg?w=800&q=80")
    ).toBe("https://example.com/photo.jpg?w=800&q=80&cors=1");

    expect(withCorsCacheKey("http://example.com/photo.png")).toBe(
      "http://example.com/photo.png?cors=1"
    );
  });

  it("leaves data, blob, and relative URLs untouched", () => {
    const dataUrl = "data:image/png;base64,iVBORw0KGgo=";
    expect(withCorsCacheKey(dataUrl)).toBe(dataUrl);
    expect(withCorsCacheKey("blob:https://app.local/123")).toBe(
      "blob:https://app.local/123"
    );
    expect(withCorsCacheKey("/images/cover.png")).toBe("/images/cover.png");
  });

  it("returns invalid URL strings safely unchanged", () => {
    expect(withCorsCacheKey("https://[invalid")).toBe("https://[invalid");
  });
});

describe("resolveBrochureData optional email & website", () => {
  it("normalizes empty or whitespace-only email and website to null and trims values", () => {
    const empty = makeFixture({ email: "", website: "   " });
    const resolvedEmpty = resolveBrochureData(empty.project, empty.brochure);
    expect(resolvedEmpty.email).toBeNull();
    expect(resolvedEmpty.website).toBeNull();

    const filled = makeFixture({
      email: "  sales@contoh.id  ",
      website: "  www.contoh.id  ",
    });
    const resolvedFilled = resolveBrochureData(filled.project, filled.brochure);
    expect(resolvedFilled.email).toBe("sales@contoh.id");
    expect(resolvedFilled.website).toBe("www.contoh.id");
  });
});

describe("optional email & website rendering in templates", () => {
  it("hides contact channel, fallback brand name, and globe/mail icons when empty or whitespace", () => {
    for (const [email, website] of [
      [null, null],
      ["   ", "   "],
    ] as const) {
      const { project, brochure } = makeFixture({
        email,
        website,
        brandName: "BrandUnikFooter",
      });

      const dngHtml = renderToStaticMarkup(
        createElement(DiagonalNavyGold, {
          project,
          brochure,
          palette: SAMPLE_PALETTE,
          qrDataUrl: null,
        })
      );
      const dngFooter = dngHtml.match(/<footer[\s\S]*?<\/footer>/)?.[0] ?? "";
      expect(dngFooter).not.toBe("");
      expect(dngFooter).not.toContain("lucide-globe");
      expect(dngFooter).not.toContain("lucide-mail");
      expect(dngFooter).not.toContain("BrandUnikFooter");
      expect(dngHtml).not.toContain("lucide-globe");
      expect(dngHtml).not.toContain("lucide-mail");

      const limeHtml = renderToStaticMarkup(
        createElement(LimeIsometric, {
          project,
          brochure,
          palette: SAMPLE_PALETTE,
          qrDataUrl: null,
        })
      );
      const limeFooter = limeHtml.match(/<footer[\s\S]*?<\/footer>/)?.[0] ?? "";
      expect(limeFooter).not.toBe("");
      expect(limeFooter).not.toContain("Info Lengkap:");
      expect(limeFooter).not.toContain("lucide-globe");
      expect(limeFooter).not.toContain("lucide-mail");
      expect(limeFooter).not.toContain("BrandUnikFooter");
      expect(limeHtml).not.toContain("Info Lengkap:");
      expect(limeHtml).not.toContain("lucide-globe");
      expect(limeHtml).not.toContain("lucide-mail");
    }
  });

  it("renders only the provided email with Mail icon when website is empty", () => {
    const { project, brochure } = makeFixture({
      email: "sales@contoh.id",
      website: null,
    });

    const dngHtml = renderToStaticMarkup(
      createElement(DiagonalNavyGold, {
        project,
        brochure,
        palette: SAMPLE_PALETTE,
        qrDataUrl: null,
      })
    );
    expect(dngHtml).toContain("sales@contoh.id");
    expect(dngHtml).toContain("lucide-mail");
    expect(dngHtml).not.toContain("lucide-globe");

    const limeHtml = renderToStaticMarkup(
      createElement(LimeIsometric, {
        project,
        brochure,
        palette: SAMPLE_PALETTE,
        qrDataUrl: null,
      })
    );
    expect(limeHtml).toContain("Info Lengkap:");
    expect(limeHtml).toContain("sales@contoh.id");
    expect(limeHtml).toContain("lucide-mail");
    expect(limeHtml).not.toContain("lucide-globe");
  });

  it("renders only the provided website with Globe icon when email is empty", () => {
    const { project, brochure } = makeFixture({
      email: null,
      website: "www.contoh.id",
    });

    const dngHtml = renderToStaticMarkup(
      createElement(DiagonalNavyGold, {
        project,
        brochure,
        palette: SAMPLE_PALETTE,
        qrDataUrl: null,
      })
    );
    expect(dngHtml).toContain("www.contoh.id");
    expect(dngHtml).toContain("lucide-globe");
    expect(dngHtml).not.toContain("lucide-mail");

    const limeHtml = renderToStaticMarkup(
      createElement(LimeIsometric, {
        project,
        brochure,
        palette: SAMPLE_PALETTE,
        qrDataUrl: null,
      })
    );
    expect(limeHtml).toContain("Info Lengkap:");
    expect(limeHtml).toContain("www.contoh.id");
    expect(limeHtml).toContain("lucide-globe");
    expect(limeHtml).not.toContain("lucide-mail");
  });

  it("keeps address visible in navy-chevron when email and website are filled, and hides channel icons when empty", () => {
    const withChannels = makeFixture({
      email: "sales@contoh.id",
      website: "www.contoh.id",
    });
    const htmlWithChannels = renderToStaticMarkup(
      createElement(NavyChevron, {
        project: withChannels.project,
        brochure: withChannels.brochure,
        palette: SAMPLE_PALETTE,
        qrDataUrl: null,
      })
    );
    const footerWithChannels =
      htmlWithChannels.match(/<footer[\s\S]*?<\/footer>/)?.[0] ?? "";
    expect(footerWithChannels).toContain("Jl. Merdeka No. 10, Bandung");
    expect(footerWithChannels).toContain("lucide-map-pin");
    expect(footerWithChannels).toContain("sales@contoh.id");
    expect(footerWithChannels).toContain("lucide-mail");
    expect(footerWithChannels).toContain("www.contoh.id");
    expect(footerWithChannels).toContain("lucide-globe");

    const withoutChannels = makeFixture({ email: null, website: null });
    const htmlWithoutChannels = renderToStaticMarkup(
      createElement(NavyChevron, {
        project: withoutChannels.project,
        brochure: withoutChannels.brochure,
        palette: SAMPLE_PALETTE,
        qrDataUrl: null,
      })
    );
    const footerWithoutChannels =
      htmlWithoutChannels.match(/<footer[\s\S]*?<\/footer>/)?.[0] ?? "";
    expect(footerWithoutChannels).toContain("Jl. Merdeka No. 10, Bandung");
    expect(footerWithoutChannels).toContain("lucide-map-pin");
    expect(footerWithoutChannels).not.toContain("lucide-globe");
    expect(footerWithoutChannels).not.toContain("lucide-mail");
  });
});

describe("fitBrochureTitleFontSize", () => {
  it("keeps short project names at maxFontPx", () => {
    const size = fitBrochureTitleFontSize({
      text: "Griya Asri",
      maxWidthPx: 400,
      maxHeightPx: 120,
      maxFontPx: 54,
      minFontPx: 14,
      lineHeight: 1.05,
    });
    expect(size).toBe(54);
  });

  it("scales medium multi-word names smoothly to fit inside the container", () => {
    const size = fitBrochureTitleFontSize({
      text: "Grand Permata Residence Indah",
      maxWidthPx: 360,
      maxHeightPx: 100,
      maxFontPx: 64,
      minFontPx: 14,
      lineHeight: 1.05,
    });
    expect(size).toBeLessThan(64);
    expect(size).toBeGreaterThan(20);
  });

  it("shrinks very long project names (60+ chars) below old 34px floor without clipping", () => {
    const size = fitBrochureTitleFontSize({
      text: "Perumahan Grand Harmoni Nusantara Residence Tahap Tiga Eksekutif Magelang",
      maxWidthPx: 360,
      maxHeightPx: 88,
      maxFontPx: 60,
      minFontPx: 14,
      lineHeight: 1.05,
      charWidthRatio: 0.7,
    });
    expect(size).toBeLessThan(34);
    expect(size).toBeGreaterThanOrEqual(14);
  });

  it("shrinks a single giant unbroken word to fit within maxWidthPx and maxHeightPx", () => {
    const size = fitBrochureTitleFontSize({
      text: "SuperkalifragilistikEkspialidosusResidence",
      maxWidthPx: 320,
      maxHeightPx: 76,
      maxFontPx: 52,
      minFontPx: 12,
      lineHeight: 1.05,
      charWidthRatio: 0.72,
    });
    expect(size).toBeLessThan(28);
    expect(size).toBeGreaterThanOrEqual(12);
  });

  it("respects minFontPx floor and maxLines constraint", () => {
    const singleLine = fitBrochureTitleFontSize({
      text: "Perumahan Sejahtera Mandiri Lestari Nusantara",
      maxWidthPx: 360,
      maxHeightPx: 60,
      maxFontPx: 36,
      minFontPx: 12,
      maxLines: 1,
    });
    expect(singleLine).toBe(12);

    const floorSize = fitBrochureTitleFontSize({
      text: "A ".repeat(80),
      maxWidthPx: 200,
      maxHeightPx: 30,
      maxFontPx: 40,
      minFontPx: 14,
    });
    expect(floorSize).toBe(14);
  });
});

