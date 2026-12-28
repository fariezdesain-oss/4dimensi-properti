import { describe, expect, it } from "vitest";
import {
  validateUnitBatchForm,
  validateUnitModalForm,
} from "./unit-form-validation";

describe("unit-form-validation", () => {
  describe("validateUnitModalForm", () => {
    it("reports clear required error messages for every missing non-optional field", () => {
      expect(
        validateUnitModalForm({
          needsProjectPicker: true,
          isSingleUnitEdit: false,
          projectId: "",
          typeName: "   ",
          unitsTotal: "",
          unitsAvailable: "",
          buildingArea: "",
          landArea: "",
          bedrooms: "",
          bathrooms: "",
        })
      ).toEqual({
        projectId: "Properti harus dipilih.",
        typeName: "Tipe unit harus diisi.",
        unitsTotal: "Jumlah total unit harus diisi.",
        unitsAvailable: "Stok tersedia harus diisi.",
        buildingArea: "Luas bangunan harus diisi.",
        landArea: "Luas tanah harus diisi.",
        bedrooms: "Kamar tidur harus diisi.",
        bathrooms: "Kamar mandi harus diisi.",
      });
    });

    it("validates minimum bounds for area and room fields", () => {
      expect(
        validateUnitModalForm({
          needsProjectPicker: false,
          isSingleUnitEdit: true,
          projectId: "",
          typeName: "36/60",
          unitsTotal: "",
          unitsAvailable: "",
          buildingArea: "0",
          landArea: "-10",
          bedrooms: "-1",
          bathrooms: "100",
        })
      ).toEqual({
        buildingArea: "Luas bangunan minimal 1 m².",
        landArea: "Luas tanah minimal 1 m².",
        bedrooms: "Kamar tidur tidak boleh negatif.",
        bathrooms: "Kamar mandi maksimal 99.",
      });
    });

    it("passes with empty object when required fields are valid (including 0 rooms)", () => {
      expect(
        validateUnitModalForm({
          needsProjectPicker: true,
          isSingleUnitEdit: false,
          projectId: "proj-1",
          typeName: "36/60",
          unitsTotal: "4",
          unitsAvailable: "4",
          buildingArea: "36",
          landArea: "60",
          bedrooms: "0",
          bathrooms: "0",
        })
      ).toEqual({});
    });

    it("skips projectId and stock fields when not applicable", () => {
      expect(
        validateUnitModalForm({
          needsProjectPicker: false,
          isSingleUnitEdit: true,
          projectId: "",
          typeName: "45/90",
          unitsTotal: "",
          unitsAvailable: "",
          buildingArea: "45",
          landArea: "90",
          bedrooms: "2",
          bathrooms: "1",
        })
      ).toEqual({});
    });
  });

  describe("validateUnitBatchForm", () => {
    it("reports projectError and per-row field errors for missing required inputs", () => {
      expect(
        validateUnitBatchForm({
          projectId: "",
          rows: [
            {
              typeName: "",
              buildingAreaInput: "",
              landAreaInput: "",
              bedroomsInput: "",
              bathroomsInput: "",
            },
            {
              typeName: "40/80",
              buildingAreaInput: "40",
              landAreaInput: "80",
              bedroomsInput: "2",
              bathroomsInput: "1",
            },
          ],
        })
      ).toEqual({
        projectError: "Properti harus dipilih.",
        rowFieldErrors: {
          0: {
            typeName: "Tipe unit harus diisi.",
            buildingAreaInput: "Luas bangunan harus diisi.",
            landAreaInput: "Luas tanah harus diisi.",
            bedroomsInput: "Kamar tidur harus diisi.",
            bathroomsInput: "Kamar mandi harus diisi.",
          },
        },
        hasErrors: true,
      });
    });

    it("passes when project and all required row fields are valid", () => {
      expect(
        validateUnitBatchForm({
          projectId: "proj-1",
          rows: [
            {
              typeName: "36/60",
              buildingAreaInput: "36",
              landAreaInput: "60",
              bedroomsInput: "2",
              bathroomsInput: "1",
            },
          ],
        })
      ).toEqual({
        projectError: null,
        rowFieldErrors: {},
        hasErrors: false,
      });
    });

    it("enforces category-specific spec rules for kavling and kontrakan", () => {
      expect(
        validateUnitModalForm({
          needsProjectPicker: false,
          isSingleUnitEdit: true,
          projectId: "proj-k",
          propertyType: "kavling",
          typeName: "Kavling 100 m²",
          unitsTotal: "",
          unitsAvailable: "",
          buildingArea: "",
          landArea: "100",
          bedrooms: "",
          bathrooms: "",
        })
      ).toEqual({});

      expect(
        validateUnitModalForm({
          needsProjectPicker: false,
          isSingleUnitEdit: true,
          projectId: "proj-k",
          propertyType: "kavling",
          typeName: "Kavling 100 m²",
          unitsTotal: "",
          unitsAvailable: "",
          buildingArea: "",
          landArea: "",
          bedrooms: "",
          bathrooms: "",
        })
      ).toEqual({
        landArea: "Luas tanah harus diisi.",
      });

      expect(
        validateUnitBatchForm({
          projectId: "proj-c",
          propertyType: "kontrakan",
          rows: [
            {
              typeName: "Pintu 2 KT",
              buildingAreaInput: "",
              landAreaInput: "",
              bedroomsInput: "2",
              bathroomsInput: "1",
            },
          ],
        })
      ).toEqual({
        projectError: null,
        rowFieldErrors: {},
        hasErrors: false,
      });

      expect(
        validateUnitBatchForm({
          projectId: "proj-c",
          propertyType: "kontrakan",
          rows: [
            {
              typeName: "Pintu 2 KT",
              buildingAreaInput: "",
              landAreaInput: "",
              bedroomsInput: "",
              bathroomsInput: "",
            },
          ],
        })
      ).toEqual({
        projectError: null,
        rowFieldErrors: {
          0: {
            bedroomsInput: "Kamar tidur harus diisi.",
            bathroomsInput: "Kamar mandi harus diisi.",
          },
        },
        hasErrors: true,
      });
    });
  });
});

