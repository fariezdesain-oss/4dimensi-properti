import { describe, expect, it } from "vitest";
import {
  buildWhatsappCatalogUrl,
  DEFAULT_PUBLIC_CATALOG_LAYOUT_ID,
  formatIndonesianPhoneDisplay,
  matchesCatalogHousingTypes,
  normalizePublicCatalogLayoutId,
  PUBLIC_CATALOG_LAYOUTS,
  PUBLIC_CATALOG_LAYOUT_IDS,
  toggleCatalogHousingType,
  upsertCatalogShareSchema,
} from "./public-catalog-layouts";

const VALID_UUID_1 = "11111111-1111-4111-8111-111111111111";

describe("Konfigurasi & Helper Gaya Katalog Publik", () => {
  it("menyediakan tepat 6 gaya katalog unik (A sampai F)", () => {
    expect(PUBLIC_CATALOG_LAYOUTS).toHaveLength(6);
    expect(PUBLIC_CATALOG_LAYOUT_IDS).toHaveLength(6);
    expect(new Set(PUBLIC_CATALOG_LAYOUTS.map((l) => l.code)).size).toBe(6);
    expect(new Set(PUBLIC_CATALOG_LAYOUTS.map((l) => l.id)).size).toBe(6);
  });

  it("menormalisasi layout ID tidak valid ke bawaan", () => {
    expect(normalizePublicCatalogLayoutId("obsidian_prestige")).toBe(
      "obsidian_prestige"
    );
    expect(normalizePublicCatalogLayoutId("unknown_style")).toBe(
      DEFAULT_PUBLIC_CATALOG_LAYOUT_ID
    );
    expect(normalizePublicCatalogLayoutId(null)).toBe(
      DEFAULT_PUBLIC_CATALOG_LAYOUT_ID
    );
  });

  it("menolak 0 perumahan terpilih dan menerima daftar UUID valid", () => {
    const empty = upsertCatalogShareSchema.safeParse({
      layoutId: "signature_gallery",
      selectedProjectIds: [],
    });
    expect(empty.success).toBe(false);

    const ok = upsertCatalogShareSchema.safeParse({
      layoutId: "warm_resort",
      selectedProjectIds: [VALID_UUID_1],
      label: "Klien Pak Andi - Subsidi",
      title: "Katalog Pilihan",
    });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.detailLayoutId).toBe("portal_modern");
      expect(ok.data.hideMaps).toBe(true);
    }

    const customDetailAndMaps = upsertCatalogShareSchema.safeParse({
      layoutId: "signature_gallery",
      detailLayoutId: "editorial_luxury",
      hideMaps: false,
      selectedProjectIds: [VALID_UUID_1],
    });
    expect(customDetailAndMaps.success).toBe(true);
    if (customDetailAndMaps.success) {
      expect(customDetailAndMaps.data.detailLayoutId).toBe("editorial_luxury");
      expect(customDetailAndMaps.data.hideMaps).toBe(false);
    }

    const invalidDetailLayout = upsertCatalogShareSchema.safeParse({
      layoutId: "signature_gallery",
      detailLayoutId: "unknown_detail_style",
      selectedProjectIds: [VALID_UUID_1],
    });
    expect(invalidDetailLayout.success).toBe(false);

    const tooLongLabel = upsertCatalogShareSchema.safeParse({
      layoutId: "signature_gallery",
      selectedProjectIds: [VALID_UUID_1],
      label: "a".repeat(101),
    });
    expect(tooLongLabel.success).toBe(false);
  });

  it("membangun URL WhatsApp dengan normalisasi kode negara 62", () => {
    const url = buildWhatsappCatalogUrl({
      whatsappNumber: "0812-3456-7890",
      message: "Halo sales",
    });
    expect(url).toContain("https://wa.me/6281234567890?text=");
    expect(
      buildWhatsappCatalogUrl({ whatsappNumber: "", message: "Halo" })
    ).toBeNull();
  });

  it("memformat nomor HP Indonesia menjadi 0831-1039-6009", () => {
    expect(formatIndonesianPhoneDisplay("083110396009")).toBe("0831-1039-6009");
    expect(formatIndonesianPhoneDisplay("6283110396009")).toBe("0831-1039-6009");
    expect(formatIndonesianPhoneDisplay("+62 831-1039-6009")).toBe("0831-1039-6009");
    expect(formatIndonesianPhoneDisplay("")).toBeNull();
  });

  it("mendukung filter multi-pilih Subsidi, Komersil, atau keduanya sekaligus termasuk campuran", () => {
    let selected = toggleCatalogHousingType([], "subsidi");
    expect(selected).toEqual(["subsidi"]);
    selected = toggleCatalogHousingType(selected, "komersil");
    expect(selected).toEqual(["subsidi", "komersil"]);
    selected = toggleCatalogHousingType(selected, "subsidi");
    expect(selected).toEqual(["komersil"]);
    selected = toggleCatalogHousingType(selected, "komersil");
    expect(selected).toEqual([]);

    // Tidak ada filter -> semua lolos
    expect(matchesCatalogHousingTypes("subsidi", [])).toBe(true);
    expect(matchesCatalogHousingTypes("komersil", [])).toBe(true);
    expect(matchesCatalogHousingTypes("campuran", [])).toBe(true);

    // Hanya subsidi -> subsidi & campuran lolos
    expect(matchesCatalogHousingTypes("subsidi", ["subsidi"])).toBe(true);
    expect(matchesCatalogHousingTypes("campuran", ["subsidi"])).toBe(true);
    expect(matchesCatalogHousingTypes("komersil", ["subsidi"])).toBe(false);

    // Hanya komersil -> komersil & campuran lolos
    expect(matchesCatalogHousingTypes("komersil", ["komersil"])).toBe(true);
    expect(matchesCatalogHousingTypes("campuran", ["komersil"])).toBe(true);
    expect(matchesCatalogHousingTypes("subsidi", ["komersil"])).toBe(false);

    // Keduanya aktif -> hanya campuran (Subsidi & Komersil sekaligus) yang lolos
    expect(matchesCatalogHousingTypes("subsidi", ["subsidi", "komersil"])).toBe(false);
    expect(matchesCatalogHousingTypes("komersil", ["subsidi", "komersil"])).toBe(false);
    expect(matchesCatalogHousingTypes("campuran", ["subsidi", "komersil"])).toBe(true);
  });
});
