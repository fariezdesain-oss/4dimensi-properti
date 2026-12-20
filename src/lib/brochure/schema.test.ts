import { describe, expect, it } from "vitest";
import { BROCHURE_MANIFEST_LIST } from "./manifests";
import {
  BROCHURE_TEMPLATE_IDS,
  brochurePayloadSchema,
  buildDefaultBrochureState,
  buildWhatsappHref,
  DEFAULT_FOOTER_NOTE,
  DEFAULT_LOGO_BADGE_COLOR,
  normalizeWhatsappNumber,
} from "./schema";

describe("brochure schema & 10-template helpers", () => {
  it("membentuk konfigurasi default dengan nama sales, 5 slot galeri, dan showUnitTable false", () => {
    const state = buildDefaultBrochureState(
      {
        coverPhotoUrl: "https://res.cloudinary.com/demo/image/upload/v1/cover.jpg",
        galleryUrls: [
          "https://res.cloudinary.com/demo/image/upload/v1/a.jpg",
          "https://res.cloudinary.com/demo/image/upload/v1/b.jpg",
          "https://res.cloudinary.com/demo/image/upload/v1/c.jpg",
        ],
      },
      "Rina Kusuma"
    );

    expect(state.templateId).toBe("teal_glass");
    expect(state.themeId).toBe("template_default");
    expect(state.config.assets.heroPhotoUrl).toBe(
      "https://res.cloudinary.com/demo/image/upload/v1/cover.jpg"
    );
    expect(state.config.assets.galleryItems).toHaveLength(3);
    expect(state.config.contact.salesName).toBe("Rina Kusuma");
    expect(state.config.contact.footerNote).toBe(DEFAULT_FOOTER_NOTE);
    expect(state.config.visibility.showUnitTable).toBe(false);
    expect(state.config.visibility.showPrice).toBe(true);
  });

  it("menerima seluruh 10 template ID baru dan memigrasi ID template & galeri lama", () => {
    expect(BROCHURE_TEMPLATE_IDS).toHaveLength(10);

    for (const id of BROCHURE_TEMPLATE_IDS) {
      const parsed = brochurePayloadSchema.safeParse({
        templateId: id,
        themeId: "template_default",
        config: {},
      });
      expect(parsed.success).toBe(true);
    }

    const legacyParsed = brochurePayloadSchema.safeParse({
      templateId: "editorial_luxury",
      themeId: "forest_gold",
      config: {
        assets: {
          heroPhotoUrl: "https://res.cloudinary.com/demo/image/upload/v1/hero.jpg",
          galleryUrls: [
            "https://res.cloudinary.com/demo/image/upload/v1/g1.jpg",
            "https://res.cloudinary.com/demo/image/upload/v1/g2.jpg",
          ],
          logoUrl: "https://res.cloudinary.com/demo/image/upload/v1/logo.png",
        },
      },
    });

    expect(legacyParsed.success).toBe(true);
    if (legacyParsed.success) {
      expect(legacyParsed.data.templateId).toBe("emerald_minimal");
      expect(legacyParsed.data.config.assets.galleryItems).toEqual([
        { url: "https://res.cloudinary.com/demo/image/upload/v1/g1.jpg", label: null },
        { url: "https://res.cloudinary.com/demo/image/upload/v1/g2.jpg", label: null },
      ]);
      expect(legacyParsed.data.config.brand.logoUrl).toBe(
        "https://res.cloudinary.com/demo/image/upload/v1/logo.png"
      );
    }
  });

  it("menjaga format paragraf deskripsi serta memvalidasi customColors dan slot label", () => {
    const multiline =
      "Lokasi strategis dekat tol.\n\n  - 5 menit ke stasiun\n  - Bebas banjir";

    const parsed = brochurePayloadSchema.safeParse({
      templateId: "mustard_slate",
      themeId: "template_default",
      config: {
        brand: {
          brandName: "Griya Mandiri",
          brandTagline: "Hunian Nyaman",
          logoUrl: "https://res.cloudinary.com/demo/image/upload/v1/logo.png",
        },
        descriptionOverride: multiline.replace(/\n/g, "\r\n"),
        customColors: {
          primary: "#1A2B3C",
          accent: "#E5A926",
        },
        assets: {
          galleryItems: [
            {
              url: "https://res.cloudinary.com/demo/image/upload/v1/r1.jpg",
              label: "Ruang Tamu",
            },
          ],
        },
        contact: {
          whatsappNumber: "0812-3456-7890",
          secondaryPhone: "0813-9999-0000",
          email: "sales@griya.id",
          website: "www.griya.id",
          footerNote: "",
        },
      },
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.config.descriptionOverride).toBe(multiline);
      expect(parsed.data.config.customColors.primary).toBe("#1A2B3C");
      expect(parsed.data.config.assets.galleryItems[0]?.label).toBe("Ruang Tamu");
      expect(parsed.data.config.contact.footerNote).toBeNull();
    }

    const badHex = brochurePayloadSchema.safeParse({
      templateId: "mustard_slate",
      config: { customColors: { primary: "not-a-hex" } },
    });
    expect(badHex.success).toBe(false);
  });

  it("menolak lebih dari 8 fitur atau lebih dari 5 foto pendukung", () => {
    const tooManyFeatures = brochurePayloadSchema.safeParse({
      templateId: "botanical_coral",
      config: {
        highlights: ["1", "2", "3", "4", "5", "6", "7", "8", "9"],
      },
    });
    expect(tooManyFeatures.success).toBe(false);

    const tooManyGallery = brochurePayloadSchema.safeParse({
      templateId: "diagonal_navy_gold",
      config: {
        assets: {
          galleryItems: [1, 2, 3, 4, 5, 6].map((n) => ({
            url: `https://res.cloudinary.com/demo/image/upload/v1/${n}.jpg`,
            label: null,
          })),
        },
      },
    });
    expect(tooManyGallery.success).toBe(false);
  });

  it("menormalisasi nomor WhatsApp Indonesia menjadi tautan wa.me yang valid", () => {
    expect(normalizeWhatsappNumber("0812-3456-7890")).toBe("6281234567890");
    expect(normalizeWhatsappNumber("+62 813 9988 7766")).toBe("6281399887766");
    expect(buildWhatsappHref("081234567890", "Griya Asri")).toContain(
      "https://wa.me/6281234567890?text="
    );
    expect(buildWhatsappHref("123", "Griya Asri")).toBeNull();
  });

  it("mendukung logoScale 0.5..2.0 (default 1) serta menjaga sinkronisasi manifest 10 template", () => {
    const defState = buildDefaultBrochureState({ coverPhotoUrl: null });
    expect(defState.config.brand.logoScale).toBe(1);

    const parsedValid = brochurePayloadSchema.safeParse({
      templateId: "diagonal_navy_gold",
      config: {
        brand: {
          brandName: "Griya Mandiri",
          logoUrl: "https://res.cloudinary.com/demo/image/upload/v1/logo.png",
          logoScale: 1.45,
        },
      },
    });
    expect(parsedValid.success).toBe(true);
    if (parsedValid.success) {
      expect(parsedValid.data.config.brand.logoScale).toBe(1.45);
    }

    const tooSmall = brochurePayloadSchema.safeParse({
      templateId: "teal_glass",
      config: { brand: { logoScale: 0.3 } },
    });
    expect(tooSmall.success).toBe(false);

    const tooLarge = brochurePayloadSchema.safeParse({
      templateId: "teal_glass",
      config: { brand: { logoScale: 2.5 } },
    });
    expect(tooLarge.success).toBe(false);

    expect(BROCHURE_MANIFEST_LIST).toHaveLength(10);
    for (const m of BROCHURE_MANIFEST_LIST) {
      expect(m.gallerySlotLabels).toHaveLength(m.gallerySlotCount);
    }
  });

  it("mendukung logoBadgeEnabled (default true) dan logoBadgeColor (default #100F0E) dengan validasi hex", () => {
    expect(DEFAULT_LOGO_BADGE_COLOR).toBe("#100F0E");

    const defState = buildDefaultBrochureState({ coverPhotoUrl: null });
    expect(defState.config.brand.logoBadgeEnabled).toBe(true);
    expect(defState.config.brand.logoBadgeColor).toBe("#100F0E");

    const inherited = buildDefaultBrochureState(
      { coverPhotoUrl: null },
      null,
      {
        logoBadgeEnabled: false,
        logoBadgeColor: "#14233C",
      }
    );
    expect(inherited.config.brand.logoBadgeEnabled).toBe(false);
    expect(inherited.config.brand.logoBadgeColor).toBe("#14233C");

    const parsedDefaults = brochurePayloadSchema.safeParse({
      templateId: "teal_glass",
      config: { brand: {} },
    });
    expect(parsedDefaults.success).toBe(true);
    if (parsedDefaults.success) {
      expect(parsedDefaults.data.config.brand.logoBadgeEnabled).toBe(true);
      expect(parsedDefaults.data.config.brand.logoBadgeColor).toBe("#100F0E");
    }

    const parsedCustom = brochurePayloadSchema.safeParse({
      templateId: "mustard_slate",
      config: {
        brand: {
          logoBadgeEnabled: false,
          logoBadgeColor: "#14233C",
        },
      },
    });
    expect(parsedCustom.success).toBe(true);
    if (parsedCustom.success) {
      expect(parsedCustom.data.config.brand.logoBadgeEnabled).toBe(false);
      expect(parsedCustom.data.config.brand.logoBadgeColor).toBe("#14233C");
    }

    const invalidColor = brochurePayloadSchema.safeParse({
      templateId: "teal_glass",
      config: { brand: { logoBadgeColor: "not-a-color" } },
    });
    expect(invalidColor.success).toBe(false);
  });
});
