import { describe, expect, it } from "vitest";
import {
  formatHousingType,
  formatPhoneNumberId,
  formatPriceOverrideInput,
  formatPriceOverrideOutput,
  formatRupiah,
  formatThousandDots,
  hasHousingType,
  parseThousandDots,
  toggleHousingTypeFilter,
  toggleHousingTypeSelection,
} from "./format";

describe("format harga bertitik otomatis Indonesia", () => {
  it("memformat digit angka menjadi bertitik ribuan otomatis", () => {
    expect(formatThousandDots(1000000)).toBe("1.000.000");
    expect(formatThousandDots("1000000")).toBe("1.000.000");
    expect(formatThousandDots("185000000")).toBe("185.000.000");
    expect(formatThousandDots("0001500")).toBe("1.500");
    expect(formatThousandDots("1.000.000")).toBe("1.000.000");
    expect(formatThousandDots("")).toBe("");
    expect(formatThousandDots(null)).toBe("");
  });

  it("mengurai string bertitik menjadi number murni tanpa kehilangan digit", () => {
    expect(parseThousandDots("1.000.000")).toBe(1000000);
    expect(parseThousandDots("385.000.000")).toBe(385000000);
    expect(parseThousandDots("185000000.00")).toBe(185000000);
    expect(parseThousandDots("")).toBeNull();
    expect(parseThousandDots(null)).toBeNull();
  });

  it("memformat output Rupiah secara konsisten untuk angka maupun string SQL/bertitik", () => {
    expect(formatRupiah(1000000)).toBe("Rp 1.000.000");
    expect(formatRupiah("1000000")).toBe("Rp 1.000.000");
    expect(formatRupiah("1.000.000")).toBe("Rp 1.000.000");
    expect(formatRupiah("185000000.00")).toBe("Rp 185.000.000");
    expect(formatRupiah(null)).toBe("Hubungi Sales");
  });

  it("memformat input dan output Nominal Harga Custom brosur secara otomatis", () => {
    expect(formatPriceOverrideInput("1000000")).toBe("1.000.000");
    expect(formatPriceOverrideInput("Rp 1000000")).toBe("Rp 1.000.000");
    expect(formatPriceOverrideInput("Mulai 350000000")).toBe("Mulai 350.000.000");
    expect(formatPriceOverrideOutput("1.000.000")).toBe("Rp 1.000.000");
    expect(formatPriceOverrideOutput("1000000")).toBe("Rp 1.000.000");
    expect(formatPriceOverrideOutput("Mulai 350000000")).toBe("Mulai 350.000.000");
  });

  it("mendukung pilih salah satu atau keduanya untuk Jenis Perumahan (komersil, subsidi, campuran)", () => {
    expect(toggleHousingTypeSelection("komersil", "subsidi")).toBe("campuran");
    expect(toggleHousingTypeSelection("subsidi", "komersil")).toBe("campuran");
    expect(toggleHousingTypeSelection("campuran", "komersil")).toBe("subsidi");
    expect(toggleHousingTypeSelection("campuran", "subsidi")).toBe("komersil");
    // Minimal 1 tetap terpilih
    expect(toggleHousingTypeSelection("komersil", "komersil")).toBe("komersil");
    expect(toggleHousingTypeSelection("subsidi", "subsidi")).toBe("subsidi");

    expect(hasHousingType("campuran", "komersil")).toBe(true);
    expect(hasHousingType("campuran", "subsidi")).toBe(true);
    expect(hasHousingType("komersil", "subsidi")).toBe(false);

    expect(formatHousingType("komersil")).toBe("Komersil");
    expect(formatHousingType("subsidi")).toBe("Subsidi");
    expect(formatHousingType("campuran")).toBe("Komersil & Subsidi");
  });

  it("mendukung filter Jenis Perumahan kosong, satu, maupun keduanya (campuran)", () => {
    expect(toggleHousingTypeFilter("", "subsidi")).toBe("subsidi");
    expect(toggleHousingTypeFilter("", "komersil")).toBe("komersil");
    expect(toggleHousingTypeFilter("subsidi", "komersil")).toBe("campuran");
    expect(toggleHousingTypeFilter("komersil", "subsidi")).toBe("campuran");
    expect(toggleHousingTypeFilter("campuran", "subsidi")).toBe("komersil");
    expect(toggleHousingTypeFilter("campuran", "komersil")).toBe("subsidi");
    expect(toggleHousingTypeFilter("subsidi", "subsidi")).toBe("");
    expect(toggleHousingTypeFilter("komersil", "komersil")).toBe("");

    expect(hasHousingType("", "subsidi")).toBe(false);
    expect(hasHousingType("", "komersil")).toBe(false);
    expect(hasHousingType("campuran", "subsidi")).toBe(true);
    expect(hasHousingType("campuran", "komersil")).toBe(true);
  });

  it("memformat nomor telepon/WhatsApp Indonesia ke format lokal bertanda hubung", () => {
    expect(formatPhoneNumberId("083110396009")).toBe("0831-1039-6009");
    expect(formatPhoneNumberId("0831-1039-6009")).toBe("0831-1039-6009");
    expect(formatPhoneNumberId("+62 831 1039 6009")).toBe("0831-1039-6009");
    expect(formatPhoneNumberId("6283110396009")).toBe("0831-1039-6009");
    expect(formatPhoneNumberId("83110396009")).toBe("0831-1039-6009");
    expect(formatPhoneNumberId("08123456789")).toBe("0812-3456-789");
    expect(formatPhoneNumberId("0812345678901")).toBe("0812-3456-78901");
    expect(formatPhoneNumberId("")).toBe("");
    expect(formatPhoneNumberId(null)).toBe("");
    expect(formatPhoneNumberId(undefined)).toBe("");
  });
});
