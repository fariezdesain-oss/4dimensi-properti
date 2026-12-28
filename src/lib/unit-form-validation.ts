import { getUnitSpecRules, type PropertyType } from "@/lib/property-type";

export type UnitModalFieldKey =
  | "projectId"
  | "typeName"
  | "unitsTotal"
  | "unitsAvailable"
  | "buildingArea"
  | "landArea"
  | "bedrooms"
  | "bathrooms";

export type UnitModalFieldErrors = Partial<Record<UnitModalFieldKey, string>>;

export type UnitBatchRowFieldKey =
  | "typeName"
  | "buildingAreaInput"
  | "landAreaInput"
  | "bedroomsInput"
  | "bathroomsInput";

export type UnitBatchRowFieldErrors = Partial<
  Record<UnitBatchRowFieldKey, string>
>;

export interface UnitBatchValidationResult {
  projectError: string | null;
  rowFieldErrors: Record<number, UnitBatchRowFieldErrors>;
  hasErrors: boolean;
}

function validateIntegerField(
  raw: string,
  options: {
    label: string;
    min: number;
    max: number;
    required?: boolean;
    unitSuffix?: string;
    negativeMessage?: string;
  }
): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    if (options.required === false) {
      return null;
    }
    return `${options.label} harus diisi.`;
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num) || !Number.isInteger(num)) {
    return `${options.label} harus berupa angka bulat.`;
  }
  if (num < options.min) {
    if (options.min === 0 && options.negativeMessage) {
      return options.negativeMessage;
    }
    return `${options.label} minimal ${options.min}${options.unitSuffix ?? ""}.`;
  }
  if (num > options.max) {
    return `${options.label} maksimal ${options.max}${options.unitSuffix ?? ""}.`;
  }
  return null;
}

export function validateUnitModalForm(input: {
  needsProjectPicker: boolean;
  isSingleUnitEdit: boolean;
  projectId: string;
  propertyType?: PropertyType;
  typeName: string;
  unitsTotal: string;
  unitsAvailable: string;
  buildingArea: string;
  landArea: string;
  bedrooms: string;
  bathrooms: string;
}): UnitModalFieldErrors {
  const errors: UnitModalFieldErrors = {};
  const rules = getUnitSpecRules(input.propertyType ?? "perumahan");

  if (input.needsProjectPicker && !input.projectId.trim()) {
    errors.projectId = "Properti harus dipilih.";
  }

  if (!input.typeName.trim()) {
    errors.typeName = "Tipe unit harus diisi.";
  }

  if (!input.isSingleUnitEdit) {
    const totalErr = validateIntegerField(input.unitsTotal, {
      label: "Jumlah total unit",
      min: 0,
      max: 1_000_000,
      negativeMessage: "Jumlah total unit tidak boleh negatif.",
    });
    if (totalErr) errors.unitsTotal = totalErr;

    const availableErr = validateIntegerField(input.unitsAvailable, {
      label: "Stok tersedia",
      min: 0,
      max: 1_000_000,
      negativeMessage: "Stok tersedia tidak boleh negatif.",
    });
    if (availableErr) errors.unitsAvailable = availableErr;
  }

  if (rules.showBuildingArea) {
    const buildingErr = validateIntegerField(input.buildingArea, {
      label: "Luas bangunan",
      min: 1,
      max: 100_000,
      required: rules.requireBuildingArea,
      unitSuffix: " m²",
    });
    if (buildingErr) errors.buildingArea = buildingErr;
  }

  if (rules.showLandArea) {
    const landErr = validateIntegerField(input.landArea, {
      label: "Luas tanah",
      min: 1,
      max: 100_000,
      required: rules.requireLandArea,
      unitSuffix: " m²",
    });
    if (landErr) errors.landArea = landErr;
  }

  if (rules.showBedrooms) {
    const bedroomsErr = validateIntegerField(input.bedrooms, {
      label: "Kamar tidur",
      min: 0,
      max: 99,
      required: rules.requireBedrooms,
      negativeMessage: "Kamar tidur tidak boleh negatif.",
    });
    if (bedroomsErr) errors.bedrooms = bedroomsErr;
  }

  if (rules.showBathrooms) {
    const bathroomsErr = validateIntegerField(input.bathrooms, {
      label: "Kamar mandi",
      min: 0,
      max: 99,
      required: rules.requireBathrooms,
      negativeMessage: "Kamar mandi tidak boleh negatif.",
    });
    if (bathroomsErr) errors.bathrooms = bathroomsErr;
  }

  return errors;
}

export function validateUnitBatchForm(input: {
  projectId: string;
  propertyType?: PropertyType;
  rows: ReadonlyArray<{
    typeName: string;
    buildingAreaInput: string;
    landAreaInput: string;
    bedroomsInput: string;
    bathroomsInput: string;
  }>;
}): UnitBatchValidationResult {
  const rules = getUnitSpecRules(input.propertyType ?? "perumahan");
  const projectError = input.projectId.trim()
    ? null
    : "Properti harus dipilih.";
  const rowFieldErrors: Record<number, UnitBatchRowFieldErrors> = {};

  input.rows.forEach((row, idx) => {
    const errors: UnitBatchRowFieldErrors = {};
    if (!row.typeName.trim()) {
      errors.typeName = "Tipe unit harus diisi.";
    }

    if (rules.showBuildingArea) {
      const buildingErr = validateIntegerField(row.buildingAreaInput, {
        label: "Luas bangunan",
        min: 1,
        max: 100_000,
        required: rules.requireBuildingArea,
        unitSuffix: " m²",
      });
      if (buildingErr) errors.buildingAreaInput = buildingErr;
    }

    if (rules.showLandArea) {
      const landErr = validateIntegerField(row.landAreaInput, {
        label: "Luas tanah",
        min: 1,
        max: 100_000,
        required: rules.requireLandArea,
        unitSuffix: " m²",
      });
      if (landErr) errors.landAreaInput = landErr;
    }

    if (rules.showBedrooms) {
      const bedroomsErr = validateIntegerField(row.bedroomsInput, {
        label: "Kamar tidur",
        min: 0,
        max: 99,
        required: rules.requireBedrooms,
        negativeMessage: "Kamar tidur tidak boleh negatif.",
      });
      if (bedroomsErr) errors.bedroomsInput = bedroomsErr;
    }

    if (rules.showBathrooms) {
      const bathroomsErr = validateIntegerField(row.bathroomsInput, {
        label: "Kamar mandi",
        min: 0,
        max: 99,
        required: rules.requireBathrooms,
        negativeMessage: "Kamar mandi tidak boleh negatif.",
      });
      if (bathroomsErr) errors.bathroomsInput = bathroomsErr;
    }

    if (Object.keys(errors).length > 0) {
      rowFieldErrors[idx] = errors;
    }
  });

  return {
    projectError,
    rowFieldErrors,
    hasErrors: Boolean(projectError) || Object.keys(rowFieldErrors).length > 0,
  };
}

