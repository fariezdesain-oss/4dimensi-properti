import { describe, expect, it } from "vitest";
import {
  developerSchema,
  isValidGoogleMapsUrl,
  paymentOptionSchema,
  photoInputSchema,
  profileUpdateSchema,
  projectSchema,
  registerSchema,
  unitListingSchema,
} from "./validators";

describe("validators (Bahasa Indonesia)", () => {
  it("menolak konfirmasi password yang tidak cocok", () => {
    const res = registerSchema.safeParse({
      name: "Budi Santoso",
      email: "budi@example.com",
      password: "password123",
      confirmPassword: "password456",
    });
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.error.issues[0]?.message).toContain("Konfirmasi password");
    }
  });

  it("memvalidasi tautan Google Maps resmi dan menolak URL sembarangan", () => {
    expect(isValidGoogleMapsUrl("https://maps.app.goo.gl/abc123")).toBe(true);
    expect(
      isValidGoogleMapsUrl("https://www.google.com/maps/place/Bogor")
    ).toBe(true);
    expect(isValidGoogleMapsUrl("https://example.com/peta")).toBe(false);
  });

  it("menolak stok unit negatif atau melebihi jumlah total", () => {
    const overTotal = unitListingSchema.safeParse({
      typeName: "36/72",
      buildingStatus: "siap_huni",
      unitsTotal: 10,
      unitsAvailable: 12,
      price: 185000000,
    });
    expect(overTotal.success).toBe(false);

    const negative = unitListingSchema.safeParse({
      typeName: "36/72",
      buildingStatus: "siap_huni",
      unitsTotal: 10,
      unitsAvailable: -1,
    });
    expect(negative.success).toBe(false);

    const optionalBlock = unitListingSchema.safeParse({
      blockName: "",
      typeName: "36/72",
      buildingStatus: "indent",
      unitsTotal: 8,
      unitsAvailable: 8,
      price: "",
    });
    expect(optionalBlock.success).toBe(true);
    if (optionalBlock.success) {
      expect(optionalBlock.data.blockName).toBeNull();
      expect(optionalBlock.data.price).toBeNull();
    }

    const dottedUnit = unitListingSchema.safeParse({
      typeName: "45/90",
      buildingStatus: "siap_huni",
      unitsTotal: 5,
      unitsAvailable: 5,
      price: "1.000.000",
    });
    expect(dottedUnit.success).toBe(true);
    if (dottedUnit.success) {
      expect(dottedUnit.data.price).toBe(1000000);
    }

    const dottedPayment = paymentOptionSchema.safeParse({
      method: "kpr",
      downPayment: "5.000.000",
      installmentEstimate: "1.250.000",
    });
    expect(dottedPayment.success).toBe(true);
    if (dottedPayment.success) {
      expect(dottedPayment.data.downPayment).toBe(5000000);
      expect(dottedPayment.data.installmentEstimate).toBe(1250000);
    }
  });

  it("memvalidasi developer, project, payment, dan photo", () => {
    expect(
      developerSchema.safeParse({ name: "PT Griya Nusantara" }).success
    ).toBe(true);
    expect(
      projectSchema.safeParse({
        name: "Griya Asri",
        developerId: "11111111-1111-4111-8111-111111111111",
        area: "Cibinong",
        housingType: "subsidi",
      }).success
    ).toBe(true);
    expect(
      projectSchema.safeParse({
        name: "Griya Campuran",
        area: "Magelang",
        housingType: "campuran",
      }).success
    ).toBe(true);
    expect(paymentOptionSchema.safeParse({ method: "kpr" }).success).toBe(true);
    expect(
      photoInputSchema.safeParse({
        cloudinaryPublicId: "perumahan/abc",
        url: "https://res.cloudinary.com/demo/image/upload/v1/abc.jpg",
      }).success
    ).toBe(false);
  });

  it("membolehkan developerId dan mapsUrl kosong serta menjaga format paragraf deskripsi", () => {
    const rawDescription =
      "Paragraf pembuka keunggulan perumahan.\n\n  - 5 menit ke stasiun\n  - Bebas banjir\n\nParagraf penutup.";
    const parsed = projectSchema.safeParse({
      name: "Griya Mandiri",
      developerId: "",
      area: "Cibinong",
      mapsUrl: "",
      housingType: "komersil",
      description: rawDescription.replace(/\n/g, "\r\n"),
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.developerId).toBeNull();
      expect(parsed.data.mapsUrl).toBeNull();
      expect(parsed.data.description).toBe(rawDescription);
    }
  });

  it("memvalidasi profileUpdateSchema (nama 2-80 karakter dan URL foto HTTPS atau null)", () => {
    const valid = profileUpdateSchema.safeParse({
      name: "  Prazo Pratama  ",
      image: "https://res.cloudinary.com/demo/image/upload/v1/profil.webp",
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.name).toBe("Prazo Pratama");
      expect(valid.data.image).toBe(
        "https://res.cloudinary.com/demo/image/upload/v1/profil.webp"
      );
    }

    const removePhoto = profileUpdateSchema.safeParse({
      name: "Prazo",
      image: null,
    });
    expect(removePhoto.success).toBe(true);
    if (removePhoto.success) {
      expect(removePhoto.data.image).toBeNull();
    }

    expect(profileUpdateSchema.safeParse({ name: "Prazo" }).success).toBe(true);
    expect(profileUpdateSchema.safeParse({ name: "   " }).success).toBe(false);
    expect(profileUpdateSchema.safeParse({ name: "A" }).success).toBe(false);
    expect(
      profileUpdateSchema.safeParse({ name: "A".repeat(81) }).success
    ).toBe(false);
    expect(
      profileUpdateSchema.safeParse({
        name: "Prazo",
        image: "javascript:alert(1)",
      }).success
    ).toBe(false);
    expect(
      profileUpdateSchema.safeParse({
        name: "Prazo",
        image: "http://example.com/a.jpg",
      }).success
    ).toBe(false);
    expect(
      profileUpdateSchema.safeParse({
        name: "Prazo",
        image: "not-a-url",
      }).success
    ).toBe(false);
  });

  it("menolak angka harga atau integer yang melampaui batas kolom PostgreSQL", () => {
    expect(
      unitListingSchema.safeParse({
        typeName: "36/72",
        buildingStatus: "siap_huni",
        unitsTotal: 5,
        unitsAvailable: 5,
        price: 1_000_000_000_000_000,
      }).success
    ).toBe(false);

    expect(
      unitListingSchema.safeParse({
        typeName: "36/72",
        buildingStatus: "siap_huni",
        unitsTotal: 3_000_000_000,
        unitsAvailable: 1,
      }).success
    ).toBe(false);

    expect(
      paymentOptionSchema.safeParse({
        method: "kpr",
        tenorMonths: 3_000_000_000,
      }).success
    ).toBe(false);
  });
});

