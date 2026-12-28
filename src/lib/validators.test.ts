import { describe, expect, it } from "vitest";
import {
  batchUnitItemSchema,
  developerSchema,
  isValidGoogleMapsUrl,
  paymentOptionSchema,
  photoInputSchema,
  profileUpdateSchema,
  projectSchema,
  registerSchema,
  unitListingSchema,
  updateProjectSchema,
  wizardSubmitSchema,
} from "./validators";

describe("validators (Bahasa Indonesia)", () => {
  it("tidak menyertakan default status atau propertyType saat updateProjectSchema mem-parsing payload parsial", () => {
    const parsed = updateProjectSchema.safeParse({ name: "Griya Asri Baru" });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.status).toBeUndefined();
      expect(parsed.data.propertyType).toBeUndefined();
      expect(parsed.data.housingType).toBeUndefined();
    }
  });

  it("menerima payload kavling dan kontrakan tanpa housingType dan buildingStatus", () => {
    const kavlingProject = projectSchema.safeParse({
      name: "Kavling Bukit Indah",
      area: "Sleman",
      propertyType: "kavling",
    });
    expect(kavlingProject.success).toBe(true);
    if (kavlingProject.success) {
      expect(kavlingProject.data.propertyType).toBe("kavling");
      expect(kavlingProject.data.housingType).toBe("komersil");
    }

    const kavlingUnit = batchUnitItemSchema.safeParse({
      typeName: "Kavling 100 m²",
      landArea: 100,
    });
    expect(kavlingUnit.success).toBe(true);
    if (kavlingUnit.success) {
      expect(kavlingUnit.data.buildingStatus).toBeUndefined();
    }

    const kontrakanUnit = unitListingSchema.safeParse({
      typeName: "Pintu 2 KT",
      unitsTotal: 1,
      unitsAvailable: 1,
      price: 1200000,
      rentPeriod: "monthly",
      bedrooms: 2,
      bathrooms: 1,
    });
    expect(kontrakanUnit.success).toBe(true);
    if (kontrakanUnit.success) {
      expect(kontrakanUnit.data.rentPeriod).toBe("monthly");
    }

    const kontrakanWizard = wizardSubmitSchema.safeParse({
      project: {
        name: "Kontrakan Mawar",
        area: "Sleman",
        propertyType: "kontrakan",
      },
      units: [
        {
          typeName: "Pintu 2 KT",
          unitsTotal: 2,
          unitsAvailable: 2,
          price: 1200000,
          rentPeriod: "monthly",
          bedrooms: 2,
          bathrooms: 1,
        },
      ],
      payments: [],
    });
    expect(kontrakanWizard.success).toBe(true);

    const perumahanEmptyPayments = wizardSubmitSchema.safeParse({
      project: {
        name: "Perumahan Melati",
        area: "Magelang",
        propertyType: "perumahan",
      },
      units: [
        {
          typeName: "36/72",
          unitsTotal: 2,
          unitsAvailable: 2,
          price: 300000000,
        },
      ],
      payments: [],
    });
    expect(perumahanEmptyPayments.success).toBe(false);
  });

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

  it("menjaga format paragraf, baris kosong, bullet, dan indentasi pada catatan unit", () => {
    const rawNotes =
      "  Promo Spesial:\n\n  - Kavling Hook\n  - Hadap Timur\n\nFree kanopi.";
    const crlfNotes = rawNotes.replace(/\n/g, "\r\n");

    const singleParsed = unitListingSchema.safeParse({
      typeName: "36/72",
      buildingStatus: "siap_huni",
      unitsTotal: 5,
      unitsAvailable: 5,
      notes: crlfNotes,
    });
    expect(singleParsed.success).toBe(true);
    if (singleParsed.success) {
      expect(singleParsed.data.notes).toBe(rawNotes);
    }

    const batchParsed = batchUnitItemSchema.safeParse({
      typeName: "36/72",
      buildingStatus: "siap_huni",
      unitsTotal: 5,
      unitsAvailable: 5,
      notes: crlfNotes,
    });
    expect(batchParsed.success).toBe(true);
    if (batchParsed.success) {
      expect(batchParsed.data.notes).toBe(rawNotes);
    }

    const whitespaceParsed = unitListingSchema.safeParse({
      typeName: "36/72",
      buildingStatus: "siap_huni",
      unitsTotal: 5,
      unitsAvailable: 5,
      notes: "   \n  ",
    });
    expect(whitespaceParsed.success).toBe(true);
    if (whitespaceParsed.success) {
      expect(whitespaceParsed.data.notes).toBeNull();
    }
  });

  it("memvalidasi spesifikasi opsional unit (luas tanah, luas bangunan, kamar tidur, kamar mandi)", () => {
    const valid = unitListingSchema.safeParse({
      typeName: "55/55",
      buildingStatus: "siap_huni",
      unitsTotal: 1,
      unitsAvailable: 1,
      landArea: 55,
      buildingArea: 55,
      bedrooms: 1,
      bathrooms: 2,
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.landArea).toBe(55);
      expect(valid.data.buildingArea).toBe(55);
      expect(valid.data.bedrooms).toBe(1);
      expect(valid.data.bathrooms).toBe(2);
    }

    const fromStrings = batchUnitItemSchema.safeParse({
      typeName: "36/60",
      buildingStatus: "siap_bangun",
      landArea: "60",
      buildingArea: "36",
      bedrooms: "2",
      bathrooms: "1",
    });
    expect(fromStrings.success).toBe(true);
    if (fromStrings.success) {
      expect(fromStrings.data.landArea).toBe(60);
      expect(fromStrings.data.buildingArea).toBe(36);
      expect(fromStrings.data.bedrooms).toBe(2);
      expect(fromStrings.data.bathrooms).toBe(1);
    }

    const emptyStrings = unitListingSchema.safeParse({
      typeName: "36/60",
      buildingStatus: "indent",
      unitsTotal: 2,
      unitsAvailable: 2,
      landArea: "",
      buildingArea: "",
      bedrooms: "",
      bathrooms: "",
    });
    expect(emptyStrings.success).toBe(true);
    if (emptyStrings.success) {
      expect(emptyStrings.data.landArea).toBeNull();
      expect(emptyStrings.data.buildingArea).toBeNull();
      expect(emptyStrings.data.bedrooms).toBeNull();
      expect(emptyStrings.data.bathrooms).toBeNull();
    }

    expect(
      unitListingSchema.safeParse({
        typeName: "36/60",
        buildingStatus: "siap_huni",
        unitsTotal: 1,
        unitsAvailable: 1,
        landArea: 0,
      }).success
    ).toBe(false);
    expect(
      unitListingSchema.safeParse({
        typeName: "36/60",
        buildingStatus: "siap_huni",
        unitsTotal: 1,
        unitsAvailable: 1,
        buildingArea: -5,
      }).success
    ).toBe(false);
    expect(
      unitListingSchema.safeParse({
        typeName: "36/60",
        buildingStatus: "siap_huni",
        unitsTotal: 1,
        unitsAvailable: 1,
        landArea: 200000,
      }).success
    ).toBe(false);
    expect(
      unitListingSchema.safeParse({
        typeName: "36/60",
        buildingStatus: "siap_huni",
        unitsTotal: 1,
        unitsAvailable: 1,
        bedrooms: -1,
      }).success
    ).toBe(false);
    expect(
      unitListingSchema.safeParse({
        typeName: "36/60",
        buildingStatus: "siap_huni",
        unitsTotal: 1,
        unitsAvailable: 1,
        bathrooms: 100,
      }).success
    ).toBe(false);
  });
});

