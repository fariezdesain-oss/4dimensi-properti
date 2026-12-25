import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  appSettings,
  photos,
  projectBrochures,
  projectUnitAssets,
  projects,
  user,
} from "@/db/schema";
import { hashOwnerFolderSegment } from "@/lib/cloudinary";
import {
  getUserWatermarkSettingKey,
} from "@/lib/watermark-config";

const { mockSelect, mockDeleteCloudinaryAsset } = vi.hoisted(() => ({
  mockSelect: vi.fn(),
  mockDeleteCloudinaryAsset: vi.fn(),
}));

vi.mock("@/db", () => ({
  db: {
    select: mockSelect,
  },
}));

vi.mock("@/lib/cloudinary", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/cloudinary")>();
  return {
    ...actual,
    deleteCloudinaryAsset: mockDeleteCloudinaryAsset,
  };
});

import {
  discardUnreferencedCloudinaryAssets,
  isAllowedDiscardPublicId,
} from "./cloudinary-discard";

const USER_A = "user-alpha";
const USER_B = "user-beta";
const HASH_A = hashOwnerFolderSegment(USER_A);
const HASH_B = hashOwnerFolderSegment(USER_B);

const urlFor = (publicId: string) =>
  `https://res.cloudinary.com/demo/image/upload/v1700000000/${publicId}.webp`;

interface MockDbData {
  photosRows?: Array<{ id: string }>;
  projectsRows?: Array<{ id: string | null }>;
  unitAssetsRows?: Array<{ id: string }>;
  userRows?: Array<{ image: string | null }>;
  settingsRows?: Array<{ value: string }>;
  brochureRows?: Array<{ ownerId: string; config: unknown }>;
}

function setupDbMocks(data: MockDbData = {}) {
  mockSelect.mockImplementation(() => ({
    from: (table: unknown) => ({
      where: () => {
        if (table === photos) {
          return Promise.resolve(data.photosRows ?? []);
        }
        if (table === projects) {
          return Promise.resolve(data.projectsRows ?? []);
        }
        if (table === projectUnitAssets) {
          return Promise.resolve(data.unitAssetsRows ?? []);
        }
        if (table === user) {
          return Promise.resolve(data.userRows ?? []);
        }
        if (table === appSettings) {
          return {
            limit: async () => data.settingsRows ?? [],
          };
        }
        if (table === projectBrochures) {
          return Promise.resolve(data.brochureRows ?? []);
        }
        return Promise.resolve([]);
      },
    }),
  }));
}

describe("isAllowedDiscardPublicId", () => {
  it("mengizinkan public_id valid di bawah data-properti/ termasuk folder privat milik sendiri", () => {
    expect(isAllowedDiscardPublicId("data-properti/covers/abc", USER_A)).toBe(
      true
    );
    expect(isAllowedDiscardPublicId("data-properti/siteplans/xyz", USER_A)).toBe(
      true
    );
    expect(isAllowedDiscardPublicId("data-properti/units/u1", USER_A)).toBe(
      true
    );
    expect(
      isAllowedDiscardPublicId(`data-properti/watermark/${HASH_A}/w1`, USER_A)
    ).toBe(true);
    expect(
      isAllowedDiscardPublicId(`data-properti/profil/${HASH_A}/p1`, USER_A)
    ).toBe(true);
    expect(
      isAllowedDiscardPublicId(`data-properti/brosur/${HASH_A}/b1`, USER_A)
    ).toBe(true);
  });

  it("menolak public_id kosong, draft, existing-siteplan, di luar prefix, traversal, atau milik user lain", () => {
    expect(isAllowedDiscardPublicId("", USER_A)).toBe(false);
    expect(isAllowedDiscardPublicId("draft-12345", USER_A)).toBe(false);
    expect(isAllowedDiscardPublicId("existing-siteplan", USER_A)).toBe(false);
    expect(isAllowedDiscardPublicId("other-folder/file", USER_A)).toBe(false);
    expect(isAllowedDiscardPublicId("data-properti/", USER_A)).toBe(false);
    expect(isAllowedDiscardPublicId("data-properti/../secret", USER_A)).toBe(
      false
    );
    expect(isAllowedDiscardPublicId("data-properti/bad space", USER_A)).toBe(
      false
    );
    expect(
      isAllowedDiscardPublicId(`data-properti/profil/${HASH_B}/p1`, USER_A)
    ).toBe(false);
    expect(
      isAllowedDiscardPublicId(`data-properti/brosur/${HASH_B}/b1`, USER_A)
    ).toBe(false);
    expect(
      isAllowedDiscardPublicId(`data-properti/watermark/${HASH_B}/w1`, USER_A)
    ).toBe(false);
    expect(isAllowedDiscardPublicId("data-properti/watermark/w1", USER_A)).toBe(
      false
    );
  });
});

describe("discardUnreferencedCloudinaryAssets", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDeleteCloudinaryAsset.mockResolvedValue(true);
  });

  it("menghapus aset valid yang tidak direferensikan (dedup) dan melewati yang invalid/terlarang", async () => {
    setupDbMocks();

    const result = await discardUnreferencedCloudinaryAssets(
      [
        "data-properti/covers/new-cover",
        "data-properti/covers/new-cover",
        "data-properti/siteplans/new-sp",
        `data-properti/profil/${HASH_B}/stolen`,
        "draft-999",
      ],
      USER_A
    );

    expect(result.deleted).toEqual([
      "data-properti/covers/new-cover",
      "data-properti/siteplans/new-sp",
    ]);
    expect(result.skipped).toEqual([
      `data-properti/profil/${HASH_B}/stolen`,
      "draft-999",
    ]);
    expect(mockDeleteCloudinaryAsset).toHaveBeenCalledTimes(2);
    expect(mockDeleteCloudinaryAsset).toHaveBeenCalledWith(
      "data-properti/covers/new-cover"
    );
    expect(mockDeleteCloudinaryAsset).toHaveBeenCalledWith(
      "data-properti/siteplans/new-sp"
    );
  });

  it("melewati aset yang masih direferensikan di salah satu dari 6 sumber database", async () => {
    const inPhotos = "data-properti/covers/in-photos";
    const inProjects = "data-properti/siteplans/in-projects";
    const inUnitAssets = "data-properti/projects/p1/unit-assets/in-unit-assets";
    const inProfile = `data-properti/profil/${HASH_A}/in-profile`;
    const inWatermark = `data-properti/watermark/${HASH_A}/in-watermark`;
    const inBrochure = `data-properti/brosur/${HASH_A}/in-brochure`;
    const orphan = "data-properti/covers/true-orphan";

    setupDbMocks({
      photosRows: [{ id: inPhotos }],
      projectsRows: [{ id: inProjects }],
      unitAssetsRows: [{ id: inUnitAssets }],
      userRows: [{ image: urlFor(inProfile) }],
      settingsRows: [
        {
          value: JSON.stringify({
            key: getUserWatermarkSettingKey(USER_A),
            enabled: true,
            logoUrl: urlFor(inWatermark),
            logoPublicId: inWatermark,
          }),
        },
      ],
      brochureRows: [
        {
          ownerId: USER_A,
          config: {
            brand: { logoUrl: urlFor(inBrochure) },
            assets: { galleryItems: [] },
          },
        },
      ],
    });

    const result = await discardUnreferencedCloudinaryAssets(
      [
        inPhotos,
        inProjects,
        inUnitAssets,
        inProfile,
        inWatermark,
        inBrochure,
        orphan,
      ],
      USER_A
    );

    expect(result.deleted).toEqual([orphan]);
    expect(new Set(result.skipped)).toEqual(
      new Set([
        inPhotos,
        inProjects,
        inUnitAssets,
        inProfile,
        inWatermark,
        inBrochure,
      ])
    );
    expect(mockDeleteCloudinaryAsset).toHaveBeenCalledTimes(1);
    expect(mockDeleteCloudinaryAsset).toHaveBeenCalledWith(orphan);
  });
});

