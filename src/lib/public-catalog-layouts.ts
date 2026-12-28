import { z } from "zod";
import { hasHousingType, type HousingType } from "@/lib/format";
import {
  normalizePropertyType,
  type PropertyType,
} from "@/lib/property-type";
import {
  DEFAULT_PUBLIC_LAYOUT_ID,
  PUBLIC_PROJECT_LAYOUT_IDS,
} from "@/lib/public-project-layouts";

export type CatalogHousingTypeFilter = "subsidi" | "komersil";

/**
 * Mengaktifkan / menonaktifkan pilihan filter Subsidi atau Komersil secara independen
 * sehingga pengguna dapat memilih salah satu maupun keduanya sekaligus.
 */
export function toggleCatalogHousingType(
  current: readonly CatalogHousingTypeFilter[],
  clicked: CatalogHousingTypeFilter
): CatalogHousingTypeFilter[] {
  if (current.includes(clicked)) {
    return current.filter((item) => item !== clicked);
  }
  return [...current, clicked];
}

export function matchesCatalogPropertyType(
  propertyType: PropertyType | string | undefined,
  selectedPropertyType: "" | PropertyType
): boolean {
  if (!selectedPropertyType) return true;
  return normalizePropertyType(propertyType) === selectedPropertyType;
}

/**
 * Menentukan apakah jenis perumahan cocok dengan pilihan filter aktif.
 * - Tidak ada filter terpilih → cocok semua.
 * - Properti non-perumahan (kavling/kontrakan) tidak dicocokkan dengan filter Subsidi/Komersil.
 * - Subsidi dipilih → cocok `subsidi` & `campuran`.
 * - Komersil dipilih → cocok `komersil` & `campuran`.
 * - Keduanya dipilih → hanya cocok `campuran` (perumahan yang memiliki jenis Subsidi dan Komersil sekaligus).
 */
export function matchesCatalogHousingTypes(
  housingType: HousingType,
  selectedTypes: readonly CatalogHousingTypeFilter[],
  propertyType?: PropertyType | string
): boolean {
  if (selectedTypes.length === 0) return true;
  if (propertyType && normalizePropertyType(propertyType) !== "perumahan") {
    return false;
  }
  return selectedTypes.every((target) => hasHousingType(housingType, target));
}

export const PUBLIC_CATALOG_LAYOUT_IDS = [
  "signature_gallery",
  "obsidian_prestige",
  "compact_portal",
  "editorial_magazine",
  "emerald_bento",
  "warm_resort",
] as const;

export type PublicCatalogLayoutId = (typeof PUBLIC_CATALOG_LAYOUT_IDS)[number];

export const DEFAULT_PUBLIC_CATALOG_LAYOUT_ID: PublicCatalogLayoutId =
  "signature_gallery";

export interface PublicCatalogLayoutMeta {
  id: PublicCatalogLayoutId;
  code: "A" | "B" | "C" | "D" | "E" | "F";
  name: string;
  tagline: string;
  highlight: string;
}

export const PUBLIC_CATALOG_LAYOUTS: PublicCatalogLayoutMeta[] = [
  {
    id: "signature_gallery",
    code: "A",
    name: "Galeri Arsitektur",
    tagline: "Kartu sorotan lebar + grid 2 kolom berfoto 16:10 bersih",
    highlight: "Fokus Visual Rumah",
  },
  {
    id: "obsidian_prestige",
    code: "B",
    name: "Prestige Gelap (Nocturne)",
    tagline: "Latar obsidian gelap dengan aksen emas hangat kontras tinggi",
    highlight: "Kesan Eksklusif",
  },
  {
    id: "compact_portal",
    code: "C",
    name: "Portal Katalog Cepat",
    tagline: "Filter lengkap + kartu horizontal praktis untuk banding cepat",
    highlight: "Ideal Banyak Proyek",
  },
  {
    id: "editorial_magazine",
    code: "D",
    name: "Majalah Hunian",
    tagline: "Bernomor urut 01, 02 dengan foto selang-seling kiri dan kanan",
    highlight: "Kurasi Editorial",
  },
  {
    id: "emerald_bento",
    code: "E",
    name: "Showcase Emerald Bento",
    tagline: "Kartu profil sales zamrud + ringkasan stok nyata & grid 3 kolom",
    highlight: "Identitas Brand Kuat",
  },
  {
    id: "warm_resort",
    code: "F",
    name: "Hunian Hangat (Warm Living)",
    tagline: "Nuansa pasir hangat + chip daerah & tombol WA tiap perumahan",
    highlight: "Ramah Layar HP",
  },
];

export const upsertCatalogShareSchema = z.object({
  layoutId: z
    .enum(PUBLIC_CATALOG_LAYOUT_IDS)
    .default(DEFAULT_PUBLIC_CATALOG_LAYOUT_ID),
  detailLayoutId: z
    .enum(PUBLIC_PROJECT_LAYOUT_IDS)
    .default(DEFAULT_PUBLIC_LAYOUT_ID),
  hideMaps: z.boolean().default(true),
  showBrochure: z.boolean().default(false),
  selectedProjectIds: z
    .array(z.string().uuid("ID perumahan tidak valid."))
    .min(1, "Pilih minimal 1 perumahan untuk ditampilkan ke publik.")
    .max(200, "Maksimal 200 perumahan dalam satu katalog."),
  label: z
    .string()
    .trim()
    .max(100, "Label klien maksimal 100 karakter.")
    .nullable()
    .optional(),
  title: z
    .string()
    .trim()
    .max(120, "Judul katalog maksimal 120 karakter.")
    .nullable()
    .optional(),
  subtitle: z
    .string()
    .trim()
    .max(240, "Subjudul katalog maksimal 240 karakter.")
    .nullable()
    .optional(),
  salesName: z
    .string()
    .trim()
    .max(120, "Nama sales maksimal 120 karakter.")
    .nullable()
    .optional(),
  whatsappNumber: z
    .string()
    .trim()
    .max(40, "Nomor WhatsApp maksimal 40 karakter.")
    .nullable()
    .optional(),
});

export const renameCatalogShareSchema = z.object({
  label: z
    .string()
    .trim()
    .max(100, "Nama link maksimal 100 karakter.")
    .nullable(),
});

export const toggleCatalogMapsSchema = z.object({
  hideMaps: z.boolean(),
});

export const toggleCatalogBrochureSchema = z.object({
  showBrochure: z.boolean(),
});

export function normalizePublicCatalogLayoutId(
  raw: unknown
): PublicCatalogLayoutId {
  if (
    typeof raw === "string" &&
    (PUBLIC_CATALOG_LAYOUT_IDS as readonly string[]).includes(raw)
  ) {
    return raw as PublicCatalogLayoutId;
  }
  return DEFAULT_PUBLIC_CATALOG_LAYOUT_ID;
}

export function getPublicCatalogShareUrl(catalogId: string): string {
  if (typeof window !== "undefined" && window.location?.origin) {
    return `${window.location.origin}/katalog/${catalogId}`;
  }
  return `/katalog/${catalogId}`;
}

export function getPublicCatalogCanvasBgClass(
  layoutId: PublicCatalogLayoutId
): string {
  switch (layoutId) {
    case "obsidian_prestige":
      return "bg-[#12110F] text-[#F5F2EC]";
    case "compact_portal":
      return "bg-[#F5F6F5] dark:bg-[#11100E] text-[#171412] dark:text-[#F5F2EC]";
    case "editorial_magazine":
      return "bg-[#F6F1E7] dark:bg-[#11100E] text-[#171412] dark:text-[#F5F2EC]";
    case "emerald_bento":
      return "bg-[#F5F4F0] dark:bg-[#11100E] text-[#171412] dark:text-[#F5F2EC]";
    case "warm_resort":
      return "bg-[#F8F4EC] dark:bg-[#11100E] text-[#171412] dark:text-[#F5F2EC]";
    case "signature_gallery":
    default:
      return "bg-[#FAF8F5] dark:bg-[#11100E] text-[#171412] dark:text-[#F5F2EC]";
  }
}

export function formatIndonesianPhoneDisplay(
  raw: string | null | undefined
): string | null {
  const digits = (raw ?? "").replace(/\D/g, "");
  if (!digits) return null;
  const local = digits.startsWith("62")
    ? `0${digits.slice(2)}`
    : digits.startsWith("0")
      ? digits
      : `0${digits}`;
  if (local.length <= 4) return local;
  if (local.length <= 8) return `${local.slice(0, 4)}-${local.slice(4)}`;
  return `${local.slice(0, 4)}-${local.slice(4, 8)}-${local.slice(8)}`;
}

export function buildWhatsappCatalogUrl(params: {
  whatsappNumber: string | null | undefined;
  message: string;
}): string | null {
  const digits = (params.whatsappNumber ?? "").replace(/\D/g, "");
  if (!digits) return null;
  const normalized = digits.startsWith("0")
    ? `62${digits.slice(1)}`
    : digits.startsWith("62")
      ? digits
      : `62${digits}`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(params.message)}`;
}
