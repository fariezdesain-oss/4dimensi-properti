import { z } from "zod";

export const BROCHURE_TEMPLATE_IDS = [
  "teal_glass",
  "navy_chevron",
  "botanical_coral",
  "diagonal_navy_gold",
  "capsule_navy_gold",
  "emerald_minimal",
  "navy_curve_amber",
  "mustard_slate",
  "cyan_pentagon",
  "lime_isometric",
] as const;

export type BrochureTemplateId = (typeof BROCHURE_TEMPLATE_IDS)[number];

const LEGACY_TEMPLATE_MAP: Record<string, BrochureTemplateId> = {
  editorial_luxury: "emerald_minimal",
  modern_split: "capsule_navy_gold",
  pricelist_catalog: "teal_glass",
  social_flyer: "botanical_coral",
};

export const BROCHURE_THEME_IDS = [
  "template_default",
  "forest_gold",
  "warm_ivory",
  "charcoal_slate",
  "navy_classic",
] as const;

export type BrochureThemeId = (typeof BROCHURE_THEME_IDS)[number];

export const HERO_FOCUS_OPTIONS = ["top", "center", "bottom"] as const;
export type HeroFocus = (typeof HERO_FOCUS_OPTIONS)[number];

const emptyToNull = (val: unknown) => {
  if (typeof val === "string" && val.trim() === "") return null;
  return val;
};

const normalizeMultilineToNull = (val: unknown) => {
  if (typeof val !== "string") return val;
  const normalized = val.replace(/\r\n?/g, "\n");
  if (normalized.trim() === "") return null;
  return normalized;
};

const optionalUrlSchema = z.preprocess(
  emptyToNull,
  z
    .string()
    .url("URL gambar tidak valid.")
    .refine((u) => u.startsWith("https://"), "URL gambar wajib menggunakan HTTPS.")
    .nullable()
    .optional()
    .default(null)
);

const optionalHexSchema = z.preprocess(
  emptyToNull,
  z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Kode warna harus format hex (#RRGGBB).")
    .nullable()
    .optional()
    .default(null)
);

export const brochureGalleryItemSchema = z.object({
  url: z
    .string()
    .url("URL foto galeri tidak valid.")
    .refine(
      (u) => u.startsWith("https://"),
      "URL foto galeri wajib menggunakan HTTPS."
    ),
  label: z.preprocess(
    emptyToNull,
    z.string().trim().max(40, "Label foto maksimal 40 karakter.").nullable().optional().default(null)
  ),
});

export type BrochureGalleryItem = z.infer<typeof brochureGalleryItemSchema>;

export const brochureBenefitSchema = z.object({
  title: z.preprocess(
    emptyToNull,
    z.string().trim().max(50, "Judul benefit maksimal 50 karakter.").nullable().optional().default(null)
  ),
  text: z.preprocess(
    emptyToNull,
    z.string().trim().max(140, "Keterangan benefit maksimal 140 karakter.").nullable().optional().default(null)
  ),
});

export type BrochureBenefitItem = z.infer<typeof brochureBenefitSchema>;

export const DEFAULT_LOGO_BADGE_COLOR = "#100F0E";

export const brochureBrandSchema = z.object({
  brandName: z.preprocess(
    emptyToNull,
    z.string().trim().max(80, "Nama brand maksimal 80 karakter.").nullable().optional().default(null)
  ),
  brandTagline: z.preprocess(
    emptyToNull,
    z.string().trim().max(100, "Tagline brand maksimal 100 karakter.").nullable().optional().default(null)
  ),
  logoUrl: optionalUrlSchema,
  logoScale: z.number().min(0.5).max(2.0).default(1),
  logoBadgeEnabled: z.boolean().default(true),
  logoBadgeColor: z.preprocess(
    emptyToNull,
    z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/, "Kode warna badge harus format hex (#RRGGBB).")
      .nullable()
      .optional()
      .default(DEFAULT_LOGO_BADGE_COLOR)
  ),
});

const rawAssetsSchema = z.object({
  heroPhotoUrl: optionalUrlSchema,
  heroFocus: z.enum(HERO_FOCUS_OPTIONS).default("center"),
  galleryItems: z
    .array(brochureGalleryItemSchema)
    .max(5, "Maksimal 5 foto pendukung.")
    .default([]),
  floorplanUrl: optionalUrlSchema,
});

export const brochureAssetsSchema = z.preprocess((raw) => {
  if (!raw || typeof raw !== "object") return raw;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.galleryItems) && Array.isArray(obj.galleryUrls)) {
    const converted = obj.galleryUrls
      .filter((u): u is string => typeof u === "string" && u.trim() !== "")
      .slice(0, 5)
      .map((url) => ({ url, label: null }));
    return { ...obj, galleryItems: converted };
  }
  return obj;
}, rawAssetsSchema);

export const brochureVisibilitySchema = z.object({
  showDescription: z.boolean().default(true),
  showPrice: z.boolean().default(true),
  showStock: z.boolean().default(true),
  showUnitTable: z.boolean().default(false),
  showPayments: z.boolean().default(true),
  showDeveloper: z.boolean().default(true),
  showAddress: z.boolean().default(true),
  showMapsQr: z.boolean().default(true),
});

export const brochureContactSchema = z.object({
  salesName: z.preprocess(
    emptyToNull,
    z.string().trim().max(80, "Nama sales maksimal 80 karakter.").nullable().optional().default(null)
  ),
  whatsappNumber: z.preprocess(
    emptyToNull,
    z.string().trim().max(32, "Nomor WhatsApp maksimal 32 karakter.").nullable().optional().default(null)
  ),
  secondaryPhone: z.preprocess(
    emptyToNull,
    z.string().trim().max(32, "Nomor telepon ke-2 maksimal 32 karakter.").nullable().optional().default(null)
  ),
  email: z.preprocess(
    emptyToNull,
    z.string().trim().max(100, "Email maksimal 100 karakter.").nullable().optional().default(null)
  ),
  website: z.preprocess(
    emptyToNull,
    z.string().trim().max(120, "Website maksimal 120 karakter.").nullable().optional().default(null)
  ),
  footerNote: z.preprocess(
    emptyToNull,
    z.string().trim().max(240, "Catatan kaki maksimal 240 karakter.").nullable().optional().default(null)
  ),
});

export const brochureCustomColorsSchema = z.object({
  primary: optionalHexSchema,
  accent: optionalHexSchema,
});

const rawBrochureConfigSchema = z.object({
  brand: brochureBrandSchema.default({
    brandName: null,
    brandTagline: null,
    logoUrl: null,
    logoScale: 1,
    logoBadgeEnabled: true,
    logoBadgeColor: DEFAULT_LOGO_BADGE_COLOR,
  }),
  tagline: z.preprocess(
    emptyToNull,
    z.string().trim().max(120, "Tagline promo maksimal 120 karakter.").nullable().optional().default(null)
  ),
  titleOverride: z.preprocess(
    emptyToNull,
    z.string().trim().max(160, "Judul brosur maksimal 160 karakter.").nullable().optional().default(null)
  ),
  subheadline: z.preprocess(
    emptyToNull,
    z.string().trim().max(180, "Subjudul maksimal 180 karakter.").nullable().optional().default(null)
  ),
  promoBadge: z.preprocess(
    emptyToNull,
    z.string().trim().max(36, "Label badge promo maksimal 36 karakter.").nullable().optional().default(null)
  ),
  pillTag: z.preprocess(
    emptyToNull,
    z.string().trim().max(36, "Label pill maksimal 36 karakter.").nullable().optional().default(null)
  ),
  priceLabel: z.preprocess(
    emptyToNull,
    z.string().trim().max(40, "Label harga maksimal 40 karakter.").nullable().optional().default(null)
  ),
  priceOverride: z.preprocess(
    emptyToNull,
    z.string().trim().max(60, "Teks harga kustom maksimal 60 karakter.").nullable().optional().default(null)
  ),
  ctaLabel: z.preprocess(
    emptyToNull,
    z.string().trim().max(40, "Label CTA maksimal 40 karakter.").nullable().optional().default(null)
  ),
  calloutText: z.preprocess(
    emptyToNull,
    z.string().trim().max(140, "Teks callout maksimal 140 karakter.").nullable().optional().default(null)
  ),
  descriptionOverride: z.preprocess(
    normalizeMultilineToNull,
    z.string().max(4000, "Deskripsi brosur maksimal 4000 karakter.").nullable().optional().default(null)
  ),
  secondaryHeading: z.preprocess(
    emptyToNull,
    z.string().trim().max(80, "Judul blok kedua maksimal 80 karakter.").nullable().optional().default(null)
  ),
  secondaryDescription: z.preprocess(
    normalizeMultilineToNull,
    z.string().max(2000, "Isi blok kedua maksimal 2000 karakter.").nullable().optional().default(null)
  ),
  highlights: z
    .array(z.string().trim().min(1).max(90, "Poin fitur maksimal 90 karakter."))
    .max(8, "Maksimal 8 poin fitur.")
    .default([]),
  benefits: z
    .array(brochureBenefitSchema)
    .max(3, "Maksimal 3 kolom benefit.")
    .default([]),
  assets: brochureAssetsSchema.default({
    heroPhotoUrl: null,
    heroFocus: "center",
    galleryItems: [],
    floorplanUrl: null,
  }),
  customColors: brochureCustomColorsSchema.default({
    primary: null,
    accent: null,
  }),
  selectedUnitIds: z.array(z.string().uuid()).nullable().optional().default(null),
  visibility: brochureVisibilitySchema.default({
    showDescription: true,
    showPrice: true,
    showStock: true,
    showUnitTable: false,
    showPayments: true,
    showDeveloper: true,
    showAddress: true,
    showMapsQr: true,
  }),
  contact: brochureContactSchema.default({
    salesName: null,
    whatsappNumber: null,
    secondaryPhone: null,
    email: null,
    website: null,
    footerNote: null,
  }),
});

export const brochureConfigSchema = z.preprocess((raw) => {
  if (!raw || typeof raw !== "object") return raw;
  const obj = raw as Record<string, unknown>;
  const assets =
    obj.assets && typeof obj.assets === "object"
      ? (obj.assets as Record<string, unknown>)
      : null;
  if (assets && typeof assets.logoUrl === "string" && assets.logoUrl.trim() !== "") {
    const existingBrand =
      obj.brand && typeof obj.brand === "object"
        ? (obj.brand as Record<string, unknown>)
        : {};
    if (!existingBrand.logoUrl) {
      return {
        ...obj,
        brand: { ...existingBrand, logoUrl: assets.logoUrl },
      };
    }
  }
  return obj;
}, rawBrochureConfigSchema);

export const brochurePayloadSchema = z.object({
  templateId: z.preprocess((val) => {
    if (typeof val === "string" && val in LEGACY_TEMPLATE_MAP) {
      return LEGACY_TEMPLATE_MAP[val];
    }
    return val;
  }, z.enum(BROCHURE_TEMPLATE_IDS).default("teal_glass")),
  themeId: z.enum(BROCHURE_THEME_IDS).default("template_default"),
  config: brochureConfigSchema,
});

export type BrochureConfig = z.infer<typeof brochureConfigSchema>;
export type BrochureState = z.infer<typeof brochurePayloadSchema>;

export const DEFAULT_FOOTER_NOTE =
  "Harga, promo, dan ketersediaan unit dapat berubah sewaktu-waktu sesuai ketentuan developer.";

export interface BrochureOwnerDefaults {
  brandName?: string | null;
  brandTagline?: string | null;
  logoUrl?: string | null;
  logoScale?: number;
  logoBadgeEnabled?: boolean;
  logoBadgeColor?: string | null;
  salesName?: string | null;
  whatsappNumber?: string | null;
  secondaryPhone?: string | null;
  email?: string | null;
  website?: string | null;
}

export function buildDefaultBrochureState(
  input: {
    coverPhotoUrl?: string | null;
    galleryUrls?: string[];
  },
  defaultSalesName?: string | null,
  ownerDefaults?: BrochureOwnerDefaults | null
): BrochureState {
  const galleryItems: BrochureGalleryItem[] = (input.galleryUrls ?? [])
    .slice(0, 5)
    .map((url) => ({ url, label: null }));

  return {
    templateId: "teal_glass",
    themeId: "template_default",
    config: {
      brand: {
        brandName: ownerDefaults?.brandName?.trim() || null,
        brandTagline: ownerDefaults?.brandTagline?.trim() || null,
        logoUrl: ownerDefaults?.logoUrl?.trim() || null,
        logoScale:
          typeof ownerDefaults?.logoScale === "number" &&
          Number.isFinite(ownerDefaults.logoScale)
            ? Math.min(2, Math.max(0.5, ownerDefaults.logoScale))
            : 1,
        logoBadgeEnabled:
          typeof ownerDefaults?.logoBadgeEnabled === "boolean"
            ? ownerDefaults.logoBadgeEnabled
            : true,
        logoBadgeColor:
          ownerDefaults?.logoBadgeColor?.trim() || DEFAULT_LOGO_BADGE_COLOR,
      },
      tagline: null,
      titleOverride: null,
      subheadline: null,
      promoBadge: null,
      pillTag: null,
      priceLabel: null,
      priceOverride: null,
      ctaLabel: null,
      calloutText: null,
      descriptionOverride: null,
      secondaryHeading: null,
      secondaryDescription: null,
      highlights: [],
      benefits: [],
      assets: {
        heroPhotoUrl: input.coverPhotoUrl ?? null,
        heroFocus: "center",
        galleryItems,
        floorplanUrl: null,
      },
      customColors: {
        primary: null,
        accent: null,
      },
      selectedUnitIds: null,
      visibility: {
        showDescription: true,
        showPrice: true,
        showStock: true,
        showUnitTable: false,
        showPayments: true,
        showDeveloper: true,
        showAddress: true,
        showMapsQr: true,
      },
      contact: {
        salesName:
          ownerDefaults?.salesName?.trim() || defaultSalesName?.trim() || null,
        whatsappNumber: ownerDefaults?.whatsappNumber?.trim() || null,
        secondaryPhone: ownerDefaults?.secondaryPhone?.trim() || null,
        email: ownerDefaults?.email?.trim() || null,
        website: ownerDefaults?.website?.trim() || null,
        footerNote: DEFAULT_FOOTER_NOTE,
      },
    },
  };
}

export function normalizeWhatsappNumber(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("0")) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith("8")) {
    return `62${digits}`;
  }
  return digits;
}

export function buildWhatsappHref(
  rawNumber: string | null | undefined,
  projectName: string
): string | null {
  const normalized = normalizeWhatsappNumber(rawNumber);
  if (!normalized || normalized.length < 9) return null;
  const text = encodeURIComponent(
    `Halo, saya tertarik mendapatkan informasi lengkap mengenai perumahan ${projectName}.`
  );
  return `https://wa.me/${normalized}?text=${text}`;
}
