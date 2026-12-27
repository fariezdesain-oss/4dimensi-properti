import { describe, expect, it } from "vitest";
import {
  buildExistingUnitCodesByBlock,
  buildManageableProjectPhotos,
  extractCanonicalPhotoKey,
  findLastUnitCode,
  groupUnitsByBlock,
  incrementUnitCode,
  mergeProjectGalleryPhotos,
  normalizeBlockKey,
  normalizeUnitCodeKey,
  shouldShowUnitControls,
  sortUnitsCatalog,
  suggestNextAvailableUnitCode,
  validateBatchBlocks,
  validateBatchUnitCodes,
} from "@/lib/unit-assets";

describe("unit-assets helpers", () => {
  it("normalizes block names case-insensitively and collapses spaces", () => {
    expect(normalizeBlockKey("  Blok   A ")).toBe("blok a");
    expect(normalizeBlockKey("BLOK A")).toBe("blok a");
    expect(normalizeBlockKey(null)).toBe("");
  });

  it("rejects blocks that already exist in the project", () => {
    const res = validateBatchBlocks(["Blok A"], ["blok  a", "Blok B"]);
    expect(res.hasErrors).toBe(true);
    expect(res.errorsByIndex[0]).toContain("sudah tersedia");
    expect(res.errorsByIndex[1]).toBeUndefined();
  });

  it("allows contiguous rows of the same block but rejects non-contiguous repeats", () => {
    const ok = validateBatchBlocks([], ["Blok B", "Blok B", "Blok C", "Blok C"]);
    expect(ok.hasErrors).toBe(false);

    const bad = validateBatchBlocks([], ["Blok B", "Blok C", "Blok B"]);
    expect(bad.hasErrors).toBe(true);
    expect(bad.errorsByIndex[2]).toContain("sudah digunakan");
  });

  it("increments trailing numbers while preserving zero padding", () => {
    expect(incrementUnitCode("A1")).toBe("A2");
    expect(incrementUnitCode("A-09")).toBe("A-10");
    expect(incrementUnitCode("No. 01")).toBe("No. 02");
    expect(incrementUnitCode("Hook")).toBe("");
    expect(incrementUnitCode("")).toBe("");
  });

  it("groups units by block naturally and places unnamed units last", () => {
    const groups = groupUnitsByBlock([
      { blockName: null, unitsTotal: 1, unitsAvailable: 1 },
      { blockName: "Blok B", unitsTotal: 1, unitsAvailable: 0 },
      { blockName: "Blok A", unitsTotal: 1, unitsAvailable: 1 },
      { blockName: "blok a", unitsTotal: 1, unitsAvailable: 1 },
    ]);

    expect(groups.map((g) => g.label)).toEqual(["Blok A", "Blok B", null]);
    expect(groups[0].totalUnits).toBe(2);
    expect(groups[0].totalAvailable).toBe(2);
    expect(groups[1].totalAvailable).toBe(0);
  });

  it("normalizes unit codes case-insensitively and collapses spaces", () => {
    expect(normalizeUnitCodeKey("  A  05 ")).toBe("a 05");
    expect(normalizeUnitCodeKey("a5")).toBe("a5");
    expect(normalizeUnitCodeKey(null)).toBe("");
  });

  it("builds deduplicated, naturally sorted existing unit codes grouped by normalized block", () => {
    const grouped = buildExistingUnitCodesByBlock([
      { blockName: "Blok A", unitCode: "A10" },
      { blockName: "blok  a", unitCode: "A2" },
      { blockName: "BLOK A", unitCode: "a2" },
      { blockName: "Blok A", unitCode: "A1" },
      { blockName: "Blok A", unitCode: "A9" },
      { blockName: "Blok A", unitCode: "   " },
      { blockName: null, unitCode: "U2" },
      { blockName: null, unitCode: "U1" },
      { blockName: "Blok B", unitCode: null },
    ]);

    expect(grouped).toEqual({
      "blok a": ["A1", "A2", "A9", "A10"],
      "": ["U1", "U2"],
    });
  });

  it("finds the last numeric unit code using natural numeric order", () => {
    expect(findLastUnitCode(["A1", "A5", "A3"])).toBe("A5");
    expect(findLastUnitCode(["A1", "A10", "A9"])).toBe("A10");
    expect(findLastUnitCode(["A-01", "A-09"])).toBe("A-09");
    expect(findLastUnitCode(["A1", "A5", "Hook"])).toBe("A5");
    expect(findLastUnitCode(["Hook"])).toBeNull();
    expect(findLastUnitCode([])).toBeNull();
  });

  it("suggests the next available unit code and skips already used codes", () => {
    expect(suggestNextAvailableUnitCode(["A1", "A5"])).toBe("A6");
    expect(suggestNextAvailableUnitCode(["A1", "A9", "A10"])).toBe("A11");
    expect(suggestNextAvailableUnitCode(["A-09"])).toBe("A-10");
    expect(suggestNextAvailableUnitCode(["A1", "A2", "A4"], "A3")).toBe("A5");
    expect(suggestNextAvailableUnitCode(["Hook"])).toBe("");
  });

  it("validates duplicate unit codes against DB and within the same batch", () => {
    const existing = {
      "blok a": ["A1", "A5"],
      "": ["U1"],
    };

    const dbDup = validateBatchUnitCodes(existing, [
      { blockName: "Blok A", unitCode: "a5" },
      { blockName: "Blok A", unitCode: " A5 " },
      { blockName: null, unitCode: "u1" },
    ]);
    expect(dbDup.hasErrors).toBe(true);
    expect(dbDup.errorsByIndex[0]).toContain("A5");
    expect(dbDup.errorsByIndex[0]).toContain("Blok A");
    expect(dbDup.errorsByIndex[0]).toContain("sudah ada");
    expect(dbDup.errorsByIndex[1]).toContain("sudah ada");
    expect(dbDup.errorsByIndex[2]).toContain("sudah ada di perumahan ini");

    const intraDup = validateBatchUnitCodes(existing, [
      { blockName: "Blok A", unitCode: "A6" },
      { blockName: "Blok A", unitCode: "a6" },
    ]);
    expect(intraDup.hasErrors).toBe(true);
    expect(intraDup.errorsByIndex[0]).toBeUndefined();
    expect(intraDup.errorsByIndex[1]).toContain("duplikat dengan Unit #1");

    const crossBlockAndEmpty = validateBatchUnitCodes(
      { "blok a": ["1"] },
      [
        { blockName: "Blok B", unitCode: "1" },
        { blockName: "Blok B", unitCode: "" },
        { blockName: "Blok B", unitCode: null },
      ]
    );
    expect(crossBlockAndEmpty.hasErrors).toBe(false);
  });

  it("sorts units naturally by block & code while keeping sold units in place under default", () => {
    const sample = [
      { blockName: "Blok B", unitCode: "B1", typeName: "45/90", unitsAvailable: 1, price: 300_000_000 },
      { blockName: "Blok A", unitCode: "A10", typeName: "36/72", unitsAvailable: 1, price: 250_000_000 },
      { blockName: "Blok A", unitCode: "A2", typeName: "36/72", unitsAvailable: 0, price: 200_000_000 },
      { blockName: "Blok A", unitCode: "A1", typeName: "36/72", unitsAvailable: 1, price: 250_000_000 },
      { blockName: "Blok A", unitCode: "A9", typeName: "40/80", unitsAvailable: 1, price: null },
    ];

    expect(
      sortUnitsCatalog(sample, "default").map((u) => u.unitCode)
    ).toEqual(["A1", "A2", "A9", "A10", "B1"]);

    expect(
      sortUnitsCatalog(sample, "price_asc").map((u) => u.unitCode)
    ).toEqual(["A2", "A1", "A10", "B1", "A9"]);

    expect(
      sortUnitsCatalog(sample, "price_desc").map((u) => u.unitCode)
    ).toEqual(["B1", "A1", "A10", "A2", "A9"]);
  });

  it("extracts canonical photo keys across Cloudinary transforms and query strings", () => {
    const thumb =
      "https://res.cloudinary.com/demo/image/upload/c_fill,w_480,h_270/v123/data-properti/house-1.webp";
    const full =
      "https://res.cloudinary.com/demo/image/upload/w_1600,q_auto,f_auto/v123/data-properti/house-1.webp?cors=1";
    expect(extractCanonicalPhotoKey(thumb)).toBe(
      extractCanonicalPhotoKey(full)
    );
    expect(extractCanonicalPhotoKey("https://example.com/a.jpg?foo=1#bar")).toBe(
      "https://example.com/a.jpg"
    );
    expect(extractCanonicalPhotoKey(null)).toBe("");
  });

  it("merges project photos with deduplicated unit photos and ignores floor plans", () => {
    const sharedPhoto = {
      id: "rel-1",
      assetId: "asset-shared",
      kind: "unit_photo" as const,
      label: "Tampak Depan",
      thumbnailUrl:
        "https://res.cloudinary.com/demo/image/upload/c_fill,w_480/v1/proj/shared.webp",
      fullUrl:
        "https://res.cloudinary.com/demo/image/upload/w_1600,q_auto/v1/proj/shared.webp",
    };
    const uniqueUnitPhoto = {
      id: "rel-2",
      assetId: "asset-unique",
      kind: "unit_photo" as const,
      label: "Interior",
      thumbnailUrl:
        "https://res.cloudinary.com/demo/image/upload/c_fill,w_480/v1/proj/interior.webp",
      fullUrl:
        "https://res.cloudinary.com/demo/image/upload/w_1600,q_auto/v1/proj/interior.webp",
    };
    const coverDupPhoto = {
      id: "rel-3",
      assetId: "asset-cover-dup",
      kind: "unit_photo" as const,
      label: "Cover Dup",
      thumbnailUrl:
        "https://res.cloudinary.com/demo/image/upload/c_fill,w_480/v1/proj/cover.webp",
      fullUrl:
        "https://res.cloudinary.com/demo/image/upload/w_1600,q_auto/v1/proj/cover.webp",
    };

    const merged = mergeProjectGalleryPhotos(
      [
        {
          id: "p-cover",
          thumbnailUrl:
            "https://res.cloudinary.com/demo/image/upload/c_fill,w_640/v1/proj/cover.webp",
          fullUrl:
            "https://res.cloudinary.com/demo/image/upload/w_1600,f_auto/v1/proj/cover.webp",
          isCover: true,
          unitListingId: null,
        },
      ],
      [
        { id: "u-1", unitPhotos: [coverDupPhoto, sharedPhoto] },
        { id: "u-2", unitPhotos: [sharedPhoto, uniqueUnitPhoto] },
        {
          id: "u-3",
          photoUrl: "https://example.com/legacy-thumb.jpg",
          photoFullUrl: "https://example.com/legacy-full.jpg",
        },
        {
          id: "u-4",
          photoUrl: "https://example.com/legacy-thumb.jpg?v=2",
          photoFullUrl: "https://example.com/legacy-full.jpg?v=2",
        },
      ]
    );

    expect(merged.map((m) => m.id)).toEqual([
      "p-cover",
      "unit-asset:asset-shared",
      "unit-asset:asset-unique",
      "unit-photo:u-3",
    ]);
  });

  it("builds manageable project photos combining project photos and deduplicated unit photos with labels", () => {
    const unitLabelById = new Map<string, string>([
      ["u-1", "Blok A · Tipe 36/72"],
      ["u-2", "Blok B · Tipe 45/90"],
    ]);

    const sharedUnitPhoto = {
      id: "rel-shared",
      assetId: "asset-shared",
      kind: "unit_photo" as const,
      label: "Fasad",
      thumbnailUrl:
        "https://res.cloudinary.com/demo/image/upload/c_fill,w_480/v1/proj/shared.webp",
      fullUrl:
        "https://res.cloudinary.com/demo/image/upload/w_1600,q_auto/v1/proj/shared.webp",
    };
    const dupCoverPhoto = {
      id: "rel-cover",
      assetId: "asset-cover",
      kind: "unit_photo" as const,
      label: null,
      thumbnailUrl:
        "https://res.cloudinary.com/demo/image/upload/w_600/v1/proj/cover.webp",
      fullUrl:
        "https://res.cloudinary.com/demo/image/upload/w_1600/v1/proj/cover.webp",
    };
    const uniqueUnitPhoto = {
      id: "rel-u2",
      assetId: "asset-u2",
      kind: "unit_photo" as const,
      label: "Dapur",
      thumbnailUrl:
        "https://res.cloudinary.com/demo/image/upload/c_fill,w_480/v1/proj/dapur.webp",
      fullUrl:
        "https://res.cloudinary.com/demo/image/upload/w_1600/v1/proj/dapur.webp",
    };

    const items = buildManageableProjectPhotos(
      [
        {
          id: "p-cover",
          url: "https://res.cloudinary.com/demo/image/upload/v1/proj/cover.webp",
          thumbnailUrl:
            "https://res.cloudinary.com/demo/image/upload/c_fill,w_640/v1/proj/cover.webp",
          fullUrl:
            "https://res.cloudinary.com/demo/image/upload/w_2048/v1/proj/cover.webp",
          width: 1200,
          height: 800,
          sortOrder: 0,
          isCover: true,
          unitListingId: null,
        },
        {
          // Duplicate project photo pointing to same Cloudinary asset
          id: "p-cover-dup",
          url: "https://res.cloudinary.com/demo/image/upload/w_800,q_auto/v1/proj/cover.webp",
          width: 1200,
          height: 800,
          sortOrder: 1,
          isCover: false,
          unitListingId: null,
        },
      ],
      [
        { id: "u-1", unitPhotos: [dupCoverPhoto, sharedUnitPhoto] },
        { id: "u-2", unitPhotos: [sharedUnitPhoto, uniqueUnitPhoto] },
      ],
      unitLabelById
    );

    expect(items.map((item) => item.id)).toEqual([
      "p-cover",
      "unit-asset:asset-shared",
      "unit-asset:asset-u2",
    ]);
    expect(items[0]).toMatchObject({
      source: "photo",
      isCover: true,
      targetLabel: "Perumahan (Umum)",
      sortOrder: 0,
    });
    expect(items[1]).toMatchObject({
      source: "unit_asset",
      assetId: "asset-shared",
      isCover: false,
      unitListingId: "u-1",
      targetLabel: "Blok A · Tipe 36/72 · Fasad",
      sortOrder: 1,
    });
    expect(items[2]).toMatchObject({
      source: "unit_asset",
      assetId: "asset-u2",
      isCover: false,
      unitListingId: "u-2",
      targetLabel: "Blok B · Tipe 45/90 · Dapur",
      sortOrder: 2,
    });
  });

  it("shows unit filter and sort controls whenever at least one unit exists", () => {
    expect(shouldShowUnitControls(0)).toBe(false);
    expect(shouldShowUnitControls(1)).toBe(true);
    expect(shouldShowUnitControls(4)).toBe(true);
    expect(shouldShowUnitControls(11)).toBe(true);
  });
});
