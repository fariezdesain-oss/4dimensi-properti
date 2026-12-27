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

export function normalizeUnitCodeKey(code: string | null | undefined): string {
  return (code ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

function compareNatural(a: string, b: string): number {
  return a.localeCompare(b, "id", { numeric: true, sensitivity: "base" });
}

export function buildExistingUnitCodesByBlock(
  rows: Array<{ blockName: string | null; unitCode: string | null }>
): Record<string, string[]> {
  const seenByBlock = new Map<string, Map<string, string>>();

  for (const row of rows) {
    const blockKey = normalizeBlockKey(row.blockName);
    const rawCode = (row.unitCode ?? "").trim().replace(/\s+/g, " ");
    const codeKey = normalizeUnitCodeKey(rawCode);
    if (!codeKey) continue;

    let codeMap = seenByBlock.get(blockKey);
    if (!codeMap) {
      codeMap = new Map<string, string>();
      seenByBlock.set(blockKey, codeMap);
    }
    if (!codeMap.has(codeKey)) {
      codeMap.set(codeKey, rawCode);
    }
  }

  const result: Record<string, string[]> = {};
  for (const [blockKey, codeMap] of seenByBlock.entries()) {
    result[blockKey] = Array.from(codeMap.values()).sort(compareNatural);
  }
  return result;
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

export function findLastUnitCode(
  codes: Array<string | null | undefined>
): string | null {
  const numericCodes = codes
    .map((c) => (c ?? "").trim().replace(/\s+/g, " "))
    .filter((c) => Boolean(c) && incrementUnitCode(c) !== "");

  if (numericCodes.length === 0) return null;
  numericCodes.sort(compareNatural);
  return numericCodes[numericCodes.length - 1] ?? null;
}

export function suggestNextAvailableUnitCode(
  existingCodes: Array<string | null | undefined>,
  baseCode?: string | null
): string {
  const usedSet = new Set(
    existingCodes.map((c) => normalizeUnitCodeKey(c)).filter(Boolean)
  );
  const seed =
    baseCode !== undefined && baseCode !== null && baseCode.trim()
      ? baseCode
      : findLastUnitCode(existingCodes);
  if (!seed) return "";

  let candidate = incrementUnitCode(seed);
  for (let i = 0; i < 1000 && candidate; i += 1) {
    const key = normalizeUnitCodeKey(candidate);
    if (!usedSet.has(key)) {
      return candidate;
    }
    candidate = incrementUnitCode(candidate);
  }
  return "";
}

export interface BatchUnitCodeValidationResult {
  errorsByIndex: Record<number, string>;
  hasErrors: boolean;
}

export function validateBatchUnitCodes(
  existingCodesByBlock: Record<string, string[]>,
  rows: Array<{
    blockName: string | null | undefined;
    unitCode: string | null | undefined;
  }>
): BatchUnitCodeValidationResult {
  const existingMapByBlock = new Map<string, Map<string, string>>();
  for (const [blockKey, codes] of Object.entries(existingCodesByBlock)) {
    const codeMap = new Map<string, string>();
    for (const code of codes) {
      const raw = code.trim().replace(/\s+/g, " ");
      const key = normalizeUnitCodeKey(raw);
      if (key && !codeMap.has(key)) {
        codeMap.set(key, raw);
      }
    }
    existingMapByBlock.set(normalizeBlockKey(blockKey), codeMap);
  }

  const seenInBatch = new Map<string, number>();
  const errorsByIndex: Record<number, string> = {};

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const blockLabel = (row.blockName ?? "").trim().replace(/\s+/g, " ");
    const blockKey = normalizeBlockKey(blockLabel);
    const rawCode = (row.unitCode ?? "").trim().replace(/\s+/g, " ");
    const codeKey = normalizeUnitCodeKey(rawCode);
    if (!codeKey) continue;

    const existingForBlock = existingMapByBlock.get(blockKey);
    const canonical = existingForBlock?.get(codeKey);
    if (canonical) {
      errorsByIndex[i] = blockLabel
        ? `Kode unit "${canonical}" sudah ada di ${blockLabel}. Gunakan kode unit lain.`
        : `Kode unit "${canonical}" sudah ada di perumahan ini. Gunakan kode unit lain.`;
      continue;
    }

    const batchKey = `${blockKey}\0${codeKey}`;
    const firstIdx = seenInBatch.get(batchKey);
    if (firstIdx !== undefined) {
      errorsByIndex[i] = `Kode unit "${rawCode}" duplikat dengan Unit #${firstIdx + 1} pada sesi ini. Gunakan kode unit lain.`;
    } else {
      seenInBatch.set(batchKey, i);
    }
  }

  return {
    errorsByIndex,
    hasErrors: Object.keys(errorsByIndex).length > 0,
  };
}

export interface UnitBlockGroup<T> {
  key: string;
  label: string | null;
  units: T[];
  totalUnits: number;
  totalAvailable: number;
}

export type UnitCatalogSortKey = "default" | "price_asc" | "price_desc";

export const UNIT_CATALOG_SORT_OPTIONS: ReadonlyArray<{
  value: UnitCatalogSortKey;
  label: string;
}> = [
  { value: "default", label: "Urutan Blok & Nomor" },
  { value: "price_asc", label: "Harga Termurah" },
  { value: "price_desc", label: "Harga Termahal" },
];

export function shouldShowUnitControls(unitCount: number): boolean {
  return unitCount > 0;
}

function compareUnitNatural<
  T extends {
    blockName: string | null;
    unitCode?: string | null;
    typeName: string;
  },
>(a: T, b: T): number {
  const blockA = (a.blockName ?? "").trim().replace(/\s+/g, " ");
  const blockB = (b.blockName ?? "").trim().replace(/\s+/g, " ");
  if (!blockA && blockB) return 1;
  if (blockA && !blockB) return -1;
  const blockCmp = compareNatural(blockA, blockB);
  if (blockCmp !== 0) return blockCmp;

  const codeA = (a.unitCode ?? "").trim().replace(/\s+/g, " ");
  const codeB = (b.unitCode ?? "").trim().replace(/\s+/g, " ");
  if (!codeA && codeB) return 1;
  if (codeA && !codeB) return -1;
  const codeCmp = compareNatural(codeA, codeB);
  if (codeCmp !== 0) return codeCmp;

  return compareNatural(a.typeName.trim(), b.typeName.trim());
}

export function sortUnitsCatalog<
  T extends {
    blockName: string | null;
    unitCode?: string | null;
    typeName: string;
    price: number | null;
  },
>(units: T[], sortBy: UnitCatalogSortKey): T[] {
  return [...units].sort((a, b) => {
    if (sortBy === "price_asc") {
      const pa = a.price ?? Number.MAX_SAFE_INTEGER;
      const pb = b.price ?? Number.MAX_SAFE_INTEGER;
      if (pa !== pb) return pa - pb;
      return compareUnitNatural(a, b);
    }
    if (sortBy === "price_desc") {
      const pa = a.price ?? -1;
      const pb = b.price ?? -1;
      if (pa !== pb) return pb - pa;
      return compareUnitNatural(a, b);
    }
    return compareUnitNatural(a, b);
  });
}

export interface GalleryPhotoItem {
  id: string;
  thumbnailUrl: string;
  fullUrl: string;
  isCover: boolean;
  unitListingId: string | null;
}

export function extractCanonicalPhotoKey(
  url: string | null | undefined
): string {
  const trimmed = (url ?? "").trim();
  if (!trimmed) return "";
  const stripped = trimmed.split(/[?#]/, 1)[0];
  const cloudMatch = stripped.match(
    /\/image\/upload\/(?:(?:[a-z]{1,4}_[^/]+)\/)*(?:v\d+\/)?(.+)$/i
  );
  if (cloudMatch && cloudMatch[1]) {
    return `cloudinary:${cloudMatch[1].toLowerCase()}`;
  }
  return stripped.toLowerCase();
}

export function mergeProjectGalleryPhotos(
  projectPhotos: Array<{
    id: string;
    url?: string;
    thumbnailUrl?: string | null;
    fullUrl?: string | null;
    isCover?: boolean;
    unitListingId?: string | null;
  }>,
  units: Array<{
    id: string;
    photoUrl?: string | null;
    photoFullUrl?: string | null;
    unitPhotos?: UnitMediaItem[];
  }>
): GalleryPhotoItem[] {
  const result: GalleryPhotoItem[] = [];
  const seenKeys = new Set<string>();
  const seenAssetIds = new Set<string>();

  for (const photo of projectPhotos) {
    const fullUrl = photo.fullUrl ?? photo.url ?? photo.thumbnailUrl ?? "";
    const thumbnailUrl = photo.thumbnailUrl ?? photo.url ?? photo.fullUrl ?? "";
    if (!fullUrl && !thumbnailUrl) continue;
    const key = extractCanonicalPhotoKey(fullUrl || thumbnailUrl);
    if (key && seenKeys.has(key)) continue;
    if (key) seenKeys.add(key);
    result.push({
      id: photo.id,
      thumbnailUrl: thumbnailUrl || fullUrl,
      fullUrl: fullUrl || thumbnailUrl,
      isCover: Boolean(photo.isCover),
      unitListingId: photo.unitListingId ?? null,
    });
  }

  for (const unit of units) {
    if (unit.unitPhotos && unit.unitPhotos.length > 0) {
      for (const media of unit.unitPhotos) {
        if (media.assetId && seenAssetIds.has(media.assetId)) continue;
        const key = extractCanonicalPhotoKey(media.fullUrl || media.thumbnailUrl);
        if (key && seenKeys.has(key)) continue;
        if (media.assetId) seenAssetIds.add(media.assetId);
        if (key) seenKeys.add(key);
        result.push({
          id: `unit-asset:${media.assetId}`,
          thumbnailUrl: media.thumbnailUrl,
          fullUrl: media.fullUrl,
          isCover: false,
          unitListingId: unit.id,
        });
      }
    } else if (unit.photoFullUrl || unit.photoUrl) {
      const fullUrl = unit.photoFullUrl ?? unit.photoUrl!;
      const thumbnailUrl = unit.photoUrl ?? unit.photoFullUrl!;
      const key = extractCanonicalPhotoKey(fullUrl || thumbnailUrl);
      if (key && seenKeys.has(key)) continue;
      if (key) seenKeys.add(key);
      result.push({
        id: `unit-photo:${unit.id}`,
        thumbnailUrl,
        fullUrl,
        isCover: false,
        unitListingId: unit.id,
      });
    }
  }

  return result;
}

export interface ManageablePhotoItem {
  id: string;
  source: "photo" | "unit_asset";
  assetId: string | null;
  url: string;
  thumbnailUrl: string;
  fullUrl: string;
  width: number | null;
  height: number | null;
  sortOrder: number;
  isCover: boolean;
  unitListingId: string | null;
  targetLabel: string;
}

export function buildManageableProjectPhotos(
  projectPhotos: Array<{
    id: string;
    url: string;
    thumbnailUrl?: string | null;
    fullUrl?: string | null;
    width?: number | null;
    height?: number | null;
    sortOrder?: number;
    isCover?: boolean;
    unitListingId?: string | null;
  }>,
  units: Array<{
    id: string;
    photoUrl?: string | null;
    photoFullUrl?: string | null;
    unitPhotos?: UnitMediaItem[];
  }>,
  unitLabelById: ReadonlyMap<string, string>
): ManageablePhotoItem[] {
  const result: ManageablePhotoItem[] = [];
  const seenKeys = new Set<string>();
  const seenAssetIds = new Set<string>();

  for (const photo of projectPhotos) {
    const thumbnailUrl = photo.thumbnailUrl ?? photo.url;
    const fullUrl = photo.fullUrl ?? photo.url;
    if (!thumbnailUrl && !fullUrl) continue;
    const key = extractCanonicalPhotoKey(fullUrl || thumbnailUrl || photo.url);
    if (key && seenKeys.has(key)) continue;
    if (key) seenKeys.add(key);

    result.push({
      id: photo.id,
      source: "photo",
      assetId: null,
      url: thumbnailUrl || fullUrl,
      thumbnailUrl: thumbnailUrl || fullUrl,
      fullUrl: fullUrl || thumbnailUrl,
      width: photo.width ?? 1200,
      height: photo.height ?? 750,
      sortOrder: photo.sortOrder ?? result.length,
      isCover: Boolean(photo.isCover),
      unitListingId: photo.unitListingId ?? null,
      targetLabel: photo.unitListingId
        ? (unitLabelById.get(photo.unitListingId) ?? "Unit Perumahan")
        : "Perumahan (Umum)",
    });
  }

  for (const unit of units) {
    const baseUnitLabel = unitLabelById.get(unit.id) ?? "Unit Perumahan";
    if (unit.unitPhotos && unit.unitPhotos.length > 0) {
      for (const media of unit.unitPhotos) {
        if (media.assetId && seenAssetIds.has(media.assetId)) continue;
        const key = extractCanonicalPhotoKey(media.fullUrl || media.thumbnailUrl);
        if (key && seenKeys.has(key)) continue;
        if (media.assetId) seenAssetIds.add(media.assetId);
        if (key) seenKeys.add(key);

        const mediaLabel = media.label?.trim();
        result.push({
          id: `unit-asset:${media.assetId}`,
          source: "unit_asset",
          assetId: media.assetId,
          url: media.thumbnailUrl || media.fullUrl,
          thumbnailUrl: media.thumbnailUrl || media.fullUrl,
          fullUrl: media.fullUrl || media.thumbnailUrl,
          width: null,
          height: null,
          sortOrder: result.length,
          isCover: false,
          unitListingId: unit.id,
          targetLabel: mediaLabel
            ? `${baseUnitLabel} · ${mediaLabel}`
            : baseUnitLabel,
        });
      }
    } else if (unit.photoFullUrl || unit.photoUrl) {
      const fullUrl = unit.photoFullUrl ?? unit.photoUrl!;
      const thumbnailUrl = unit.photoUrl ?? unit.photoFullUrl!;
      const key = extractCanonicalPhotoKey(fullUrl || thumbnailUrl);
      if (key && seenKeys.has(key)) continue;
      if (key) seenKeys.add(key);

      result.push({
        id: `unit-photo:${unit.id}`,
        source: "unit_asset",
        assetId: null,
        url: thumbnailUrl,
        thumbnailUrl,
        fullUrl,
        width: null,
        height: null,
        sortOrder: result.length,
        isCover: false,
        unitListingId: unit.id,
        targetLabel: baseUnitLabel,
      });
    }
  }

  return result;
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
