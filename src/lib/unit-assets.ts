export type UnitAssetKind = "unit_photo" | "floor_plan";

export interface UnitMediaItem {
  id: string;
  assetId: string;
  kind: UnitAssetKind;
  label: string | null;
  thumbnailUrl: string;
  fullUrl: string;
}

export interface ProjectUnitAssetItem {
  id: string;
  projectId: string;
  kind: UnitAssetKind;
  label: string | null;
  url: string;
  thumbnailUrl: string;
  fullUrl: string;
  width: number | null;
  height: number | null;
  createdAt: string;
}

export function normalizeBlockKey(blockName: string | null | undefined): string {
  return (blockName ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

export interface BatchBlockValidationResult {
  errorsByIndex: Record<number, string>;
  hasErrors: boolean;
}

/**
 * Validasi nama blok untuk input batch unit 1-per-1:
 * 1) Menolak blok yang sudah ada di perumahan ini.
 * 2) Menolak blok yang muncul kembali setelah disela blok berbeda pada sesi yang sama.
 */
export function validateBatchBlocks(
  existingBlocks: string[],
  rowBlocks: Array<string | null | undefined>
): BatchBlockValidationResult {
  const existingSet = new Set(
    existingBlocks.map((b) => normalizeBlockKey(b)).filter(Boolean)
  );
  const errorsByIndex: Record<number, string> = {};
  const closedBlocks = new Set<string>();
  let prevKey: string | null = null;

  for (let i = 0; i < rowBlocks.length; i += 1) {
    const raw = (rowBlocks[i] ?? "").trim().replace(/\s+/g, " ");
    const key = normalizeBlockKey(raw);

    if (key !== prevKey) {
      if (prevKey) {
        closedBlocks.add(prevKey);
      }
    }

    if (key && existingSet.has(key)) {
      errorsByIndex[i] =
        `Nama blok "${raw}" sudah tersedia di perumahan ini. Gunakan nama blok lain agar tidak duplikat.`;
    } else if (key && closedBlocks.has(key)) {
      errorsByIndex[i] =
        `Nama blok "${raw}" sudah digunakan pada bagian sebelumnya. Gabungkan unit satu blok secara berurutan atau gunakan nama blok lain.`;
    }

    prevKey = key || null;
  }

  return {
    errorsByIndex,
    hasErrors: Object.keys(errorsByIndex).length > 0,
  };
}

/**
 * Menaikkan angka di akhir kode unit dengan mempertahankan zero-padding
 * (misal "A1" -> "A2", "A-09" -> "A-10", "No. 01" -> "No. 02").
 */
export function incrementUnitCode(code: string | null | undefined): string {
  const trimmed = (code ?? "").trim();
  if (!trimmed) return "";

  const match = trimmed.match(/^(.*?)(\d+)$/);
  if (!match) return "";

  const prefix = match[1];
  const digits = match[2];
  const nextNumber = Number(digits) + 1;
  if (!Number.isSafeInteger(nextNumber)) return "";

  const padded = String(nextNumber).padStart(digits.length, "0");
  return `${prefix}${padded}`;
}

export interface UnitBlockGroup<T> {
  key: string;
  label: string | null;
  units: T[];
  totalUnits: number;
  totalAvailable: number;
}

export function groupUnitsByBlock<
  T extends {
    blockName: string | null;
    unitsTotal?: number;
    unitsAvailable?: number;
  },
>(units: T[]): Array<UnitBlockGroup<T>> {
  const groupMap = new Map<string, UnitBlockGroup<T>>();

  for (const unit of units) {
    const rawLabel = (unit.blockName ?? "").trim().replace(/\s+/g, " ");
    const key = normalizeBlockKey(rawLabel);
    const existing = groupMap.get(key);
    const addTotal = unit.unitsTotal ?? 1;
    const addAvail = unit.unitsAvailable ?? 1;

    if (existing) {
      existing.units.push(unit);
      existing.totalUnits += addTotal;
      existing.totalAvailable += addAvail;
    } else {
      groupMap.set(key, {
        key,
        label: rawLabel || null,
        units: [unit],
        totalUnits: addTotal,
        totalAvailable: addAvail,
      });
    }
  }

  return Array.from(groupMap.values()).sort((a, b) => {
    if (!a.key && b.key) return 1;
    if (a.key && !b.key) return -1;
    return (a.label ?? "").localeCompare(b.label ?? "", "id", {
      numeric: true,
      sensitivity: "base",
    });
  });
}
