import { describe, expect, it } from "vitest";
import {
  formatPropertyType,
  formatRentPeriodSuffix,
  formatUnitPrice,
  getActiveStatusLabel,
  getAllowedPaymentMethods,
  getDefaultBuildingStatus,
  getPropertyFormCopy,
  getSoldOutLabel,
  getSoldVerb,
  getUnitConditionBadgeLabel,
  getUnitFormCopy,
  getUnitSpecRules,
  isRentalProperty,
  normalizePropertyType,
  normalizeRentPeriod,
  resolveDefaultCatalogTitle,
  resolvePublicCatalogTitle,
  sanitizeUnitFieldsForPropertyType,
  supportsBuildingStatus,
  supportsHousingType,
  supportsSiteplan,
} from "./property-type";

describe("property-type domain helpers", () => {
  it("normalizes unknown values safely to perumahan", () => {
    expect(normalizePropertyType(undefined)).toBe("perumahan");
    expect(normalizePropertyType("rumah")).toBe("perumahan");
    expect(normalizePropertyType("kavling")).toBe("kavling");
    expect(normalizePropertyType("kontrakan")).toBe("kontrakan");
  });

  it("formats property labels and rental helpers", () => {
    expect(formatPropertyType("perumahan")).toBe("Perumahan");
    expect(formatPropertyType("kavling")).toBe("Kavling");
    expect(formatPropertyType("kontrakan")).toBe("Kontrakan");

    expect(supportsHousingType("perumahan")).toBe(true);
    expect(supportsHousingType("kavling")).toBe(false);
    expect(supportsHousingType("kontrakan")).toBe(false);

    expect(supportsBuildingStatus("perumahan")).toBe(true);
    expect(supportsBuildingStatus("kavling")).toBe(false);
    expect(supportsBuildingStatus("kontrakan")).toBe(true);

    expect(isRentalProperty("kontrakan")).toBe(true);
    expect(isRentalProperty("perumahan")).toBe(false);
    expect(getSoldVerb("kontrakan")).toBe("Tersewa");
    expect(getSoldVerb("kavling")).toBe("Terjual");
    expect(getSoldOutLabel("kontrakan")).toBe("Habis Tersewa");
    expect(getSoldOutLabel("perumahan")).toBe("Habis Terjual");
    expect(getActiveStatusLabel("kontrakan")).toBe("Aktif Disewakan");
    expect(getActiveStatusLabel("kavling")).toBe("Aktif Dijual");
  });

  it("formats unit price with rent suffix only for kontrakan", () => {
    expect(formatRentPeriodSuffix("monthly")).toBe("/bulan");
    expect(formatRentPeriodSuffix("yearly")).toBe("/tahun");
    expect(formatRentPeriodSuffix("monthly", true)).toBe("/bln");
    expect(formatRentPeriodSuffix("yearly", true)).toBe("/thn");

    expect(formatUnitPrice(1500000, "kontrakan", "monthly")).toBe(
      "Rp 1.500.000/bulan"
    );
    expect(formatUnitPrice(18000000, "kontrakan", "yearly", true)).toBe(
      "Rp 18.000.000/thn"
    );
    expect(formatUnitPrice(1500000, "kontrakan", null)).toBe(
      "Rp 1.500.000/bulan"
    );
    expect(formatUnitPrice(null, "kontrakan", "monthly")).toBe("Hubungi Sales");
    expect(formatUnitPrice(350000000, "perumahan", "monthly")).toBe(
      "Rp 350.000.000"
    );
    expect(formatUnitPrice(120000000, "kavling", null)).toBe("Rp 120.000.000");
  });

  it("returns exact unit spec rules per category", () => {
    expect(getUnitSpecRules("perumahan")).toMatchObject({
      requireLandArea: true,
      requireBuildingArea: true,
      requireBedrooms: true,
      requireBathrooms: true,
      showBuildingStatus: true,
      showRentPeriod: false,
    });
    expect(getUnitSpecRules("kavling")).toMatchObject({
      showLandArea: true,
      requireLandArea: true,
      showBuildingArea: false,
      showBedrooms: false,
      showBathrooms: false,
      showBuildingStatus: false,
      showRentPeriod: false,
    });
    expect(getUnitSpecRules("kontrakan")).toMatchObject({
      showLandArea: true,
      requireLandArea: false,
      showBuildingArea: true,
      requireBuildingArea: false,
      requireBedrooms: true,
      requireBathrooms: true,
      showBuildingStatus: true,
      showRentPeriod: true,
    });
  });

  it("returns Tanah Kavling condition badge for kavling", () => {
    expect(getUnitConditionBadgeLabel("kavling", "siap_huni")).toBe(
      "Tanah Kavling"
    );
    expect(getUnitConditionBadgeLabel("perumahan", "siap_huni")).toBe(
      "Siap Huni"
    );
  });

  it("sanitizes unit fields per property type", () => {
    expect(
      normalizeRentPeriod("yearly", "perumahan")
    ).toBeNull();
    expect(
      normalizeRentPeriod(null, "kontrakan")
    ).toBe("monthly");

    expect(
      sanitizeUnitFieldsForPropertyType("kavling", {
        buildingStatus: "siap_huni",
        landArea: 120,
        buildingArea: 45,
        bedrooms: 2,
        bathrooms: 1,
        rentPeriod: "monthly",
      })
    ).toEqual({
      buildingStatus: "siap_bangun",
      landArea: 120,
      buildingArea: null,
      bedrooms: null,
      bathrooms: null,
      rentPeriod: null,
    });

    expect(
      sanitizeUnitFieldsForPropertyType("kontrakan", {
        buildingStatus: undefined,
        landArea: null,
        buildingArea: null,
        bedrooms: 2,
        bathrooms: 1,
        rentPeriod: null,
      })
    ).toEqual({
      buildingStatus: "siap_huni",
      landArea: null,
      buildingArea: null,
      bedrooms: 2,
      bathrooms: 1,
      rentPeriod: "monthly",
    });

    expect(
      sanitizeUnitFieldsForPropertyType("perumahan", {
        buildingStatus: "indent",
        landArea: 72,
        buildingArea: 36,
        bedrooms: 2,
        bathrooms: 1,
        rentPeriod: "yearly",
      })
    ).toEqual({
      buildingStatus: "indent",
      landArea: 72,
      buildingArea: 36,
      bedrooms: 2,
      bathrooms: 1,
      rentPeriod: null,
    });
  });

  it("provides category-specific form defaults, allowed payments, siteplan support, and UX copy", () => {
    expect(getDefaultBuildingStatus("kontrakan")).toBe("siap_huni");
    expect(getDefaultBuildingStatus("perumahan")).toBe("siap_bangun");
    expect(getDefaultBuildingStatus("kavling")).toBe("siap_bangun");

    expect(getAllowedPaymentMethods("perumahan")).toEqual([
      "kpr",
      "cash",
      "tempo",
    ]);
    expect(getAllowedPaymentMethods("kavling")).toEqual(["cash", "tempo"]);
    expect(getAllowedPaymentMethods("kontrakan")).toEqual([]);

    expect(supportsSiteplan("perumahan")).toBe(true);
    expect(supportsSiteplan("kavling")).toBe(true);
    expect(supportsSiteplan("kontrakan")).toBe(false);

    expect(getPropertyFormCopy("kontrakan").developerLabel).toBe(
      "Pemilik / Pengelola (Opsional)"
    );
    expect(getPropertyFormCopy("kavling").paymentNotesPlaceholder).toContain(
      "Cash keras"
    );
    expect(getUnitFormCopy("perumahan").modeBanner).toBeNull();
    expect(getUnitFormCopy("kavling").unitCodeLabel).toBe(
      "No. Kavling (Opsional)"
    );
    expect(getUnitFormCopy("kontrakan").typeNameLabel).toBe(
      "Tipe Pintu / Kamar *"
    );
  });

  it("resolves catalog title dynamically based on included property types", () => {
    expect(resolveDefaultCatalogTitle([])).toBe("Katalog Perumahan");
    expect(
      resolveDefaultCatalogTitle([
        { propertyType: "perumahan" },
        { propertyType: undefined },
      ])
    ).toBe("Katalog Perumahan");
    expect(
      resolveDefaultCatalogTitle([
        { propertyType: "perumahan" },
        { propertyType: "kavling" },
      ])
    ).toBe("Katalog Properti");
    expect(
      resolveDefaultCatalogTitle([{ propertyType: "kontrakan" }])
    ).toBe("Katalog Properti");

    expect(
      resolvePublicCatalogTitle("Katalog Properti", [
        { propertyType: "perumahan" },
      ])
    ).toBe("Katalog Perumahan");
    expect(
      resolvePublicCatalogTitle("Katalog Perumahan", [
        { propertyType: "perumahan" },
        { propertyType: "kontrakan" },
      ])
    ).toBe("Katalog Properti");
    expect(
      resolvePublicCatalogTitle("  ", [{ propertyType: "kavling" }])
    ).toBe("Katalog Properti");
    expect(
      resolvePublicCatalogTitle("Pilihan Spesial Bogor", [
        { propertyType: "perumahan" },
      ])
    ).toBe("Pilihan Spesial Bogor");
  });
});
