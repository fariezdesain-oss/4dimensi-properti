import { z } from "zod";

export const WATERMARK_SETTING_KEY = "watermark_config";

export function getUserWatermarkSettingKey(userId: string): string {
  return `${WATERMARK_SETTING_KEY}:${userId.trim()}`;
}

export const WATERMARK_CLOUDINARY_FOLDER = "data-properti/watermark";

export const DEFAULT_WATERMARK_LOGO_URL = "/icons/logo-mark.png";

export function isCustomWatermarkLogo(
  logoUrl: string | null | undefined
): boolean {
  const trimmed = (logoUrl ?? "").trim();
  return trimmed !== "" && trimmed !== DEFAULT_WATERMARK_LOGO_URL;
}

export function resolveWatermarkLogoUrl(
  logoUrl: string | null | undefined
): string {
  const trimmed = (logoUrl ?? "").trim();
  return isCustomWatermarkLogo(trimmed) ? trimmed : DEFAULT_WATERMARK_LOGO_URL;
}

export const WATERMARK_MODES = ["single", "tiling"] as const;
export type WatermarkMode = (typeof WATERMARK_MODES)[number];

export const WATERMARK_POSITIONS = [
  "top-left",
  "top-center",
  "top-right",
  "center-left",
  "center",
  "center-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
] as const;
export type WatermarkPosition = (typeof WATERMARK_POSITIONS)[number];

export const WATERMARK_POSITION_LABELS: Record<WatermarkPosition, string> = {
  "top-left": "Kiri Atas",
  "top-center": "Tengah Atas",
  "top-right": "Kanan Atas",
  "center-left": "Kiri Tengah",
  center: "Tengah",
  "center-right": "Kanan Tengah",
  "bottom-left": "Kiri Bawah",
  "bottom-center": "Tengah Bawah",
  "bottom-right": "Kanan Bawah",
};

export type WatermarkAssetCategory =
  | "property_photo"
  | "siteplan"
  | "floor_plan"
  | "unit_photo"
  | "profile"
  | "brochure"
  | "watermark_logo";

export const WATERMARK_EXCLUDED_CATEGORIES: readonly WatermarkAssetCategory[] = [
  "profile",
  "brochure",
  "watermark_logo",
];

export function shouldApplyWatermarkForCategory(
  category?: WatermarkAssetCategory
): boolean {
  if (!category) return true;
  return !WATERMARK_EXCLUDED_CATEGORIES.includes(category);
}

export function shouldPreferLosslessOutput(
  fileType: string,
  category?: WatermarkAssetCategory
): boolean {
  return (
    fileType === "image/png" ||
    category === "siteplan" ||
    category === "floor_plan"
  );
}

export function isValidWatermarkLogoUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return false;
    if (parsed.hostname !== "res.cloudinary.com") return false;
    return parsed.pathname.includes("/image/upload/");
  } catch {
    return false;
  }
}

export const WATERMARK_MIN_SCALE = 0.05;
export const WATERMARK_MAX_SCALE = 0.8;

export const watermarkConfigSchema = z.object({
  enabled: z.boolean().default(false),
  logoUrl: z
    .string()
    .trim()
    .url("URL logo watermark tidak valid.")
    .refine(
      (val) => isValidWatermarkLogoUrl(val),
      "URL logo watermark harus berasal dari Cloudinary (res.cloudinary.com)."
    )
    .nullable()
    .default(null),
  logoPublicId: z
    .string()
    .trim()
    .max(260, "Public ID logo terlalu panjang.")
    .nullable()
    .default(null),
  mode: z.enum(WATERMARK_MODES).default("single"),
  position: z.enum(WATERMARK_POSITIONS).default("bottom-right"),
  customX: z.number().min(0).max(1).nullable().optional().default(null),
  customY: z.number().min(0).max(1).nullable().optional().default(null),
  opacity: z
    .number()
    .min(0.1, "Opacity minimal 10%.")
    .max(0.85, "Opacity maksimal 85%.")
    .default(0.38),
  scale: z
    .number()
    .min(WATERMARK_MIN_SCALE, "Ukuran logo minimal 5%.")
    .max(WATERMARK_MAX_SCALE, "Ukuran logo maksimal 80%.")
    .default(0.2),
  marginPercent: z
    .number()
    .min(0.01, "Jarak tepi minimal 1%.")
    .max(0.12, "Jarak tepi maksimal 12%.")
    .default(0.04),
  tileAngle: z
    .number()
    .min(-45, "Sudut kemiringan minimal -45 derajat.")
    .max(45, "Sudut kemiringan maksimal 45 derajat.")
    .default(-28),
  tileSpacing: z
    .number()
    .min(0.8, "Jarak antar logo minimal 0.8x.")
    .max(3.0, "Jarak antar logo maksimal 3.0x.")
    .default(1.5),
  tileOffsetX: z.number().min(0).max(1).optional().default(0),
  tileOffsetY: z.number().min(0).max(1).optional().default(0),
  antiTamperBlend: z.boolean().default(true),
  securityWeave: z.boolean().default(false),
  updatedAt: z.string().nullable().optional().default(null),
});

export type WatermarkConfig = z.infer<typeof watermarkConfigSchema>;

export interface WatermarkSummary {
  enabled: boolean;
  mode: WatermarkMode;
  hasLogo: boolean;
  logoUrl: string | null;
}

export const DEFAULT_WATERMARK_CONFIG: WatermarkConfig = {
  enabled: false,
  logoUrl: null,
  logoPublicId: null,
  mode: "single",
  position: "bottom-right",
  customX: null,
  customY: null,
  opacity: 0.38,
  scale: 0.2,
  marginPercent: 0.04,
  tileAngle: -28,
  tileSpacing: 1.5,
  tileOffsetX: 0,
  tileOffsetY: 0,
  antiTamperBlend: true,
  securityWeave: false,
  updatedAt: null,
};

export function parseStoredWatermarkConfig(
  raw: string | null | undefined
): WatermarkConfig {
  if (!raw || raw.trim() === "") {
    return { ...DEFAULT_WATERMARK_CONFIG };
  }
  try {
    const parsedJson: unknown = JSON.parse(raw);
    const result = watermarkConfigSchema.safeParse(parsedJson);
    if (!result.success) {
      return { ...DEFAULT_WATERMARK_CONFIG };
    }
    return result.data;
  } catch {
    return { ...DEFAULT_WATERMARK_CONFIG };
  }
}

export function toWatermarkSummary(config: WatermarkConfig): WatermarkSummary {
  return {
    enabled: Boolean(config.enabled),
    mode: config.mode,
    hasLogo: true,
    logoUrl: resolveWatermarkLogoUrl(config.logoUrl),
  };
}
