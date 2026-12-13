import { describe, expect, it } from "vitest";
import {
  developerSchema,
  isValidGoogleMapsUrl,
  paymentOptionSchema,
  photoInputSchema,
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
    expect(paymentOptionSchema.safeParse({ method: "kpr" }).success).toBe(true);
    expect(
      photoInputSchema.safeParse({
        cloudinaryPublicId: "perumahan/abc",
        url: "https://res.cloudinary.com/demo/image/upload/v1/abc.jpg",
      }).success
    ).toBe(false);
  });
});

