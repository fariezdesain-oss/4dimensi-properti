import { describe, expect, it } from "vitest";
import {
  UNIT_NOTE_COLLAPSE_THRESHOLD,
  isLongUnitNote,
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
