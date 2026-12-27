import { describe, expect, it } from "vitest";
import {
  UNIT_NOTE_COLLAPSE_THRESHOLD,
  buildUnitSpecItems,
  getUnitSpecStripTheme,
  isLongUnitNote,
  type UnitCardStyle,
} from "./UnitCatalogCard";

describe("isLongUnitNote", () => {
  it("mengembalikan false untuk keterangan kosong atau null", () => {
    expect(isLongUnitNote(null)).toBe(false);
    expect(isLongUnitNote(undefined)).toBe(false);
    expect(isLongUnitNote("")).toBe(false);
    expect(isLongUnitNote("   ")).toBe(false);
  });

  it("mengembalikan false untuk keterangan singkat satu baris", () => {
    expect(isLongUnitNote("Dekat taman utama")).toBe(false);
    expect(isLongUnitNote("a".repeat(UNIT_NOTE_COLLAPSE_THRESHOLD))).toBe(false);
  });

  it("mengembalikan true untuk keterangan melebihi batas karakter", () => {
    expect(isLongUnitNote("a".repeat(UNIT_NOTE_COLLAPSE_THRESHOLD + 1))).toBe(
      true
    );
    expect(
      isLongUnitNote(
        "Penjelasan / informasi: Uraian untuk menjelaskan detail spesifikasi unit secara lengkap."
      )
    ).toBe(true);
  });

  it("mengembalikan true untuk keterangan multi-baris meski pendek", () => {
    expect(isLongUnitNote("Baris 1\nBaris 2")).toBe(true);
  });
});

describe("buildUnitSpecItems", () => {
  it("returns empty array when all 4 spec fields are null or undefined", () => {
    expect(buildUnitSpecItems({})).toEqual([]);
    expect(
      buildUnitSpecItems({
        landArea: null,
        buildingArea: null,
        bedrooms: null,
        bathrooms: null,
      })
    ).toEqual([]);
  });

  it("returns ordered spec items for all 4 fields matching reference format", () => {
    expect(
      buildUnitSpecItems({
        landArea: 55,
        buildingArea: 55,
        bedrooms: 1,
        bathrooms: 2,
      })
    ).toEqual([
      { key: "land", label: "55m²", title: "Luas Tanah: 55 m²" },
      { key: "building", label: "55m²", title: "Luas Bangunan: 55 m²" },
      { key: "bedrooms", label: "1", title: "Kamar Tidur: 1" },
      { key: "bathrooms", label: "2", title: "Kamar Mandi: 2" },
    ]);
  });

  it("omits unset areas or rooms while keeping explicit zero rooms", () => {
    expect(
      buildUnitSpecItems({
        landArea: 72,
        buildingArea: 0,
        bedrooms: 0,
        bathrooms: null,
      })
    ).toEqual([
      { key: "land", label: "72m²", title: "Luas Tanah: 72 m²" },
      { key: "bedrooms", label: "0", title: "Kamar Tidur: 0" },
    ]);
  });
});

describe("getUnitSpecStripTheme", () => {
  it("returns distinct theme classes for all 6 detail card styles", () => {
    const styles: UnitCardStyle[] = [
      "portal",
      "editorial",
      "compact_row",
      "bento_nested",
      "outlined_cta",
      "warm_spacious",
    ];
    const signatures = styles.map((style) => {
      const theme = getUnitSpecStripTheme(style);
      return `${theme.containerClass}|${theme.itemClass}|${theme.iconClass}`;
    });
    expect(new Set(signatures).size).toBe(6);
  });
});
