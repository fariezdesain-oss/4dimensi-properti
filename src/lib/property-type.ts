import { formatBuildingStatus, formatRupiah } from "@/lib/format";

export const PROPERTY_TYPES = ["perumahan", "kavling", "kontrakan"] as const;
export type PropertyType = (typeof PROPERTY_TYPES)[number];
export type PropertyTypeFilter = "" | PropertyType;

export const RENT_PERIODS = ["monthly", "yearly"] as const;
export type RentPeriod = (typeof RENT_PERIODS)[number];

export interface UnitSpecRules {
  showLandArea: boolean;
  requireLandArea: boolean;
  showBuildingArea: boolean;
  requireBuildingArea: boolean;
  showBedrooms: boolean;
  requireBedrooms: boolean;
  showBathrooms: boolean;
  requireBathrooms: boolean;
  showBuildingStatus: boolean;
  showRentPeriod: boolean;
}

const UNIT_SPEC_RULES: Record<PropertyType, UnitSpecRules> = {
  perumahan: {
    showLandArea: true,
    requireLandArea: true,
    showBuildingArea: true,
    requireBuildingArea: true,
    showBedrooms: true,
    requireBedrooms: true,
    showBathrooms: true,
    requireBathrooms: true,
    showBuildingStatus: true,
    showRentPeriod: false,
  },
  kavling: {
    showLandArea: true,
    requireLandArea: true,
    showBuildingArea: false,
    requireBuildingArea: false,
    showBedrooms: false,
    requireBedrooms: false,
    showBathrooms: false,
    requireBathrooms: false,
    showBuildingStatus: false,
    showRentPeriod: false,
  },
  kontrakan: {
    showLandArea: true,
    requireLandArea: false,
    showBuildingArea: true,
    requireBuildingArea: false,
    showBedrooms: true,
    requireBedrooms: true,
    showBathrooms: true,
    requireBathrooms: true,
    showBuildingStatus: true,
    showRentPeriod: true,
  },
};

export function normalizePropertyType(raw: unknown): PropertyType {
  if (raw === "kavling" || raw === "kontrakan" || raw === "perumahan") {
    return raw;
  }
  return "perumahan";
}

export function normalizeRentPeriod(
  raw: unknown,
  propertyType: PropertyType | string
): RentPeriod | null {
  if (normalizePropertyType(propertyType) !== "kontrakan") {
    return null;
  }
  if (raw === "yearly" || raw === "monthly") {
    return raw;
  }
  return "monthly";
}

export function formatPropertyType(type: PropertyType | string): string {
  switch (normalizePropertyType(type)) {
    case "kavling":
      return "Kavling";
    case "kontrakan":
      return "Kontrakan";
    default:
      return "Perumahan";
  }
}

export function formatRentPeriodSuffix(
  period: RentPeriod | string | null | undefined,
  compact = false
): string {
  if (period === "yearly") {
    return compact ? "/thn" : "/tahun";
  }
  return compact ? "/bln" : "/bulan";
}

export function formatUnitPrice(
  price: number | string | null | undefined,
  propertyType: PropertyType | string = "perumahan",
  rentPeriod: RentPeriod | string | null | undefined = null,
  compact = false
): string {
  const base = formatRupiah(price);
  if (base === "Hubungi Sales") return base;
  if (isRentalProperty(propertyType)) {
    const resolvedPeriod = normalizeRentPeriod(rentPeriod, propertyType);
    return `${base}${formatRentPeriodSuffix(resolvedPeriod, compact)}`;
  }
  return base;
}

export function supportsHousingType(type: PropertyType | string): boolean {
  return normalizePropertyType(type) === "perumahan";
}

export function supportsBuildingStatus(type: PropertyType | string): boolean {
  return normalizePropertyType(type) !== "kavling";
}

export function isRentalProperty(type: PropertyType | string): boolean {
  return normalizePropertyType(type) === "kontrakan";
}

export function getUnitSpecRules(type: PropertyType | string): UnitSpecRules {
  return UNIT_SPEC_RULES[normalizePropertyType(type)];
}

export function getUnitConditionBadgeLabel(
  propertyType: PropertyType | string,
  buildingStatus: string
): string {
  if (normalizePropertyType(propertyType) === "kavling") {
    return "Tanah Kavling";
  }
  return formatBuildingStatus(buildingStatus);
}

export function getSoldVerb(
  propertyType: PropertyType | string
): "Tersewa" | "Terjual" {
  return isRentalProperty(propertyType) ? "Tersewa" : "Terjual";
}

export function getSoldOutLabel(
  propertyType: PropertyType | string
): "Habis Tersewa" | "Habis Terjual" {
  return isRentalProperty(propertyType) ? "Habis Tersewa" : "Habis Terjual";
}

export function getActiveStatusLabel(
  propertyType: PropertyType | string
): "Aktif Disewakan" | "Aktif Dijual" {
  return isRentalProperty(propertyType) ? "Aktif Disewakan" : "Aktif Dijual";
}

export function getUnitTypePlaceholder(type: PropertyType | string): string {
  switch (normalizePropertyType(type)) {
    case "kavling":
      return "Kavling 100 m²";
    case "kontrakan":
      return "Pintu 2 KT";
    default:
      return "36/72";
  }
}

export function getPropertyNounLower(type: PropertyType | string): string {
  switch (normalizePropertyType(type)) {
    case "kavling":
      return "kavling";
    case "kontrakan":
      return "kontrakan";
    default:
      return "perumahan";
  }
}

export interface UnitFieldsForSanitize {
  buildingStatus?: "siap_huni" | "indent" | "siap_bangun" | null;
  landArea?: number | null;
  buildingArea?: number | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
  rentPeriod?: RentPeriod | null;
}

export function sanitizeUnitFieldsForPropertyType(
  propertyType: PropertyType | string,
  payload: UnitFieldsForSanitize
): {
  buildingStatus: "siap_huni" | "indent" | "siap_bangun";
  landArea: number | null;
  buildingArea: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  rentPeriod: RentPeriod | null;
} {
  const resolvedType = normalizePropertyType(propertyType);

  if (resolvedType === "kavling") {
    return {
      buildingStatus: "siap_bangun",
      landArea: payload.landArea ?? null,
      buildingArea: null,
      bedrooms: null,
      bathrooms: null,
      rentPeriod: null,
    };
  }

  const safeBuildingStatus =
    payload.buildingStatus === "siap_huni" ||
    payload.buildingStatus === "indent" ||
    payload.buildingStatus === "siap_bangun"
      ? payload.buildingStatus
      : getDefaultBuildingStatus(resolvedType);

  if (resolvedType === "kontrakan") {
    return {
      buildingStatus: safeBuildingStatus,
      landArea: payload.landArea ?? null,
      buildingArea: payload.buildingArea ?? null,
      bedrooms: payload.bedrooms ?? null,
      bathrooms: payload.bathrooms ?? null,
      rentPeriod: normalizeRentPeriod(payload.rentPeriod, resolvedType),
    };
  }

  return {
    buildingStatus: safeBuildingStatus,
    landArea: payload.landArea ?? null,
    buildingArea: payload.buildingArea ?? null,
    bedrooms: payload.bedrooms ?? null,
    bathrooms: payload.bathrooms ?? null,
    rentPeriod: null,
  };
}

export type PropertyPaymentMethod = "kpr" | "cash" | "tempo";

export function getDefaultBuildingStatus(
  type: PropertyType | string
): "siap_huni" | "siap_bangun" {
  return normalizePropertyType(type) === "kontrakan"
    ? "siap_huni"
    : "siap_bangun";
}

export function getAllowedPaymentMethods(
  type: PropertyType | string
): PropertyPaymentMethod[] {
  switch (normalizePropertyType(type)) {
    case "kavling":
      return ["cash", "tempo"];
    case "kontrakan":
      return [];
    default:
      return ["kpr", "cash", "tempo"];
  }
}

export function supportsSiteplan(type: PropertyType | string): boolean {
  return normalizePropertyType(type) !== "kontrakan";
}

export interface PropertyFormCopy {
  developerLabel: string;
  developerEmptyOption: string;
  descriptionPlaceholder: string;
  paymentSectionLabel: string;
  paymentNotesPlaceholder: string;
  siteplanHint: string;
}

export function getPropertyFormCopy(
  type: PropertyType | string
): PropertyFormCopy {
  switch (normalizePropertyType(type)) {
    case "kavling":
      return {
        developerLabel: "Developer (Opsional)",
        developerEmptyOption: "Tanpa developer (opsional)",
        descriptionPlaceholder:
          "Contoh: SHM pecah, akses mobil, bebas banjir, dekat jalan raya...",
        paymentSectionLabel: "Keterangan Metode Pembayaran (Opsional)",
        paymentNotesPlaceholder:
          "Catatan singkat, misal: Cash keras diskon 5%, Tempo 12 bln tanpa bunga",
        siteplanHint:
          "Opsional. Menampilkan peta blok & kavling properti dengan fitur zoom pada halaman Tampilan Publik.",
      };
    case "kontrakan":
      return {
        developerLabel: "Pemilik / Pengelola (Opsional)",
        developerEmptyOption: "Tanpa pemilik / pengelola (opsional)",
        descriptionPlaceholder:
          "Contoh: Dekat kampus/kawasan kerja, parkir motor luas, listrik token, air lancar...",
        paymentSectionLabel: "Catatan Pembayaran Sewa (Opsional)",
        paymentNotesPlaceholder:
          "Catatan sewa, misal: Bayar per bulan/tahun, deposit 1 bulan, listrik token sendiri",
        siteplanHint:
          "Opsional. Menampilkan peta blok & kavling properti dengan fitur zoom pada halaman Tampilan Publik.",
      };
    default:
      return {
        developerLabel: "Developer (Opsional)",
        developerEmptyOption: "Tanpa developer (opsional)",
        descriptionPlaceholder:
          "Contoh: Dekat tol, bebas banjir, lingkungan asri...",
        paymentSectionLabel: "Keterangan Metode Pembayaran (Opsional)",
        paymentNotesPlaceholder:
          "Catatan singkat, misal: KPR BTN, Cash Keras, Tempo 6 bln",
        siteplanHint:
          "Opsional. Menampilkan peta blok & kavling properti dengan fitur zoom pada halaman Tampilan Publik.",
      };
  }
}

export interface UnitFormCopy {
  modeBanner: string | null;
  blockLabel: string;
  blockPlaceholder: string;
  photoLibraryTitle: string;
  floorPlanLibraryTitle: string;
  unitCodeLabel: string;
  unitCodePlaceholder: string;
  typeNameLabel: string;
  priceLabel: string;
  pricePlaceholder: string;
  notesPlaceholder: string;
}

export function getUnitFormCopy(type: PropertyType | string): UnitFormCopy {
  switch (normalizePropertyType(type)) {
    case "kavling":
      return {
        modeBanner:
          "Mode Kavling: fokus pada Luas Tanah (LT) dan status Tanah Kavling (LB, KT, KM tidak diperlukan).",
        blockLabel: "Nama Blok / Zona (Opsional)",
        blockPlaceholder: "Mis. Blok A / Zona Utara",
        photoLibraryTitle: "2A. Pustaka Foto Kavling",
        floorPlanLibraryTitle: "2B. Pustaka Sketsa / Peta Kavling (Opsional)",
        unitCodeLabel: "No. Kavling (Opsional)",
        unitCodePlaceholder: "Mis. K1",
        typeNameLabel: "Nama / Ukuran Kavling *",
        priceLabel: "Harga Kavling (Rp)",
        pricePlaceholder: "Mis. 120.000.000",
        notesPlaceholder:
          "Mis. Kavling Hook, Tanah Datar, SHM Pecah, Lebar Jalan 6m",
      };
    case "kontrakan":
      return {
        modeBanner:
          "Mode Kontrakan: harga sewa per bulan/tahun, default Siap Huni, KT & KM wajib (LB & LT opsional).",
        blockLabel: "Nama Deret / Lantai / Blok (Opsional)",
        blockPlaceholder: "Mis. Lantai 1 / Deret A",
        photoLibraryTitle: "2A. Pustaka Foto Kontrakan / Kamar",
        floorPlanLibraryTitle: "2B. Pustaka Denah Pintu / Ruang (Opsional)",
        unitCodeLabel: "No. Pintu / Kamar (Opsional)",
        unitCodePlaceholder: "Mis. Pintu 1",
        typeNameLabel: "Tipe Pintu / Kamar *",
        priceLabel: "Harga Sewa (Rp)",
        pricePlaceholder: "Mis. 1.500.000",
        notesPlaceholder:
          "Mis. Token 900W, Air PDAM, Parkir Motor, Free Wifi",
      };
    default:
      return {
        modeBanner: null,
        blockLabel: "Nama Blok (Opsional)",
        blockPlaceholder: "Mis. Blok A",
        photoLibraryTitle: "2A. Pustaka Foto Unit",
        floorPlanLibraryTitle: "2B. Pustaka Denah",
        unitCodeLabel: "No. / Kode Unit (Opsional)",
        unitCodePlaceholder: "Mis. A1",
        typeNameLabel: "Tipe Unit *",
        priceLabel: "Harga (Rp)",
        pricePlaceholder: "Mis. 260.000.000",
        notesPlaceholder: "Mis. Kavling Hook, Hadap Timur, Free Kanopi",
      };
  }
}

export function resolveDefaultCatalogTitle(
  projects: ReadonlyArray<{ propertyType?: PropertyType | string }>
): "Katalog Perumahan" | "Katalog Properti" {
  const hasNonPerumahan = projects.some(
    (p) => normalizePropertyType(p.propertyType) !== "perumahan"
  );
  return hasNonPerumahan ? "Katalog Properti" : "Katalog Perumahan";
}

export function resolvePublicCatalogTitle(
  rawTitle: string | null | undefined,
  projects: ReadonlyArray<{ propertyType?: PropertyType | string }>
): string {
  const trimmed = (rawTitle ?? "").trim();
  const lower = trimmed.toLowerCase();
  if (
    !trimmed ||
    lower === "katalog perumahan" ||
    lower === "katalog properti"
  ) {
    return resolveDefaultCatalogTitle(projects);
  }
  return trimmed;
}
