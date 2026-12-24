import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  photos,
  projectBrochures,
  projectUnitAssets,
  projects,
  publicCatalogShares,
} from "@/db/schema";
import { hashOwnerFolderSegment } from "@/lib/cloudinary";

const {
  mockRequireApiSession,
  mockSelect,
  mockTransaction,
  mockDeleteCloudinaryAsset,
} = vi.hoisted(() => ({
  mockRequireApiSession: vi.fn(),
  mockSelect: vi.fn(),
  mockTransaction: vi.fn(),
  mockDeleteCloudinaryAsset: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  requireApiSession: mockRequireApiSession,
}));

vi.mock("@/lib/cloudinary", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/cloudinary")>();
  return {
    ...actual,
    deleteCloudinaryAsset: mockDeleteCloudinaryAsset,
  };
});

vi.mock("@/db", () => ({
  db: {
    select: mockSelect,
    insert: () => ({
      values: () => ({ returning: async () => [{ id: "notif-mock-1" }] }),
    }),
    transaction: mockTransaction,
  },
}));

import { DELETE } from "./route";

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";

interface SetupOptions {
  projectRow?: {
    id: string;
    name: string;
    siteplanPublicId?: string | null;
  };
  txPhotos?: Array<{ cloudinaryPublicId: string }>;
  txUnitAssets?: Array<{ cloudinaryPublicId: string }>;
  txBrochures?: Array<{ ownerId: string; config: unknown }>;
  remainingPhotos?: Array<{ cloudinaryPublicId: string }>;
  remainingUnitAssets?: Array<{ cloudinaryPublicId: string }>;
  remainingBrochures?: Array<{ ownerId: string; config: unknown }>;
}

function setupMocks(options: SetupOptions = {}) {
  const {
    projectRow = { id: PROJECT_ID, name: "Griya Asri", siteplanPublicId: null },
    txPhotos = [],
    txUnitAssets = [],
    txBrochures = [],
    remainingPhotos = [],
    remainingUnitAssets = [],
    remainingBrochures = [],
  } = options;

  const updateCalls: Array<{ table: unknown; values: unknown }> = [];

  mockSelect.mockImplementation(() => ({
    from: (table: unknown) => ({
      where: () => {
        if (table === projects) {
          const result = Promise.resolve([]);
          return Object.assign(result, {
            limit: async () => [projectRow],
          });
        }
        if (table === photos) {
          return Promise.resolve(remainingPhotos);
        }
        if (table === projectUnitAssets) {
          return Promise.resolve(remainingUnitAssets);
        }
        if (table === projectBrochures) {
          return Promise.resolve(remainingBrochures);
        }
        return {
          limit: async () => [],
        };
      },
    }),
  }));

  mockTransaction.mockImplementation(async (fn) => {
    const tx = {
      select: () => ({
        from: (table: unknown) => ({
          where: async () => {
            if (table === photos) return txPhotos;
            if (table === projectUnitAssets) return txUnitAssets;
            if (table === projectBrochures) return txBrochures;
            return [];
          },
        }),
      }),
      update: (table: unknown) => ({
        set: (values: unknown) => {
          updateCalls.push({ table, values });
          return {
            where: async () => undefined,
          };
        },
      }),
      delete: () => ({
        where: () => ({
          returning: async () => [{ id: PROJECT_ID }],
        }),
      }),
      insert: () => ({
        values: async () => undefined,
      }),
    };
    return fn(tx);
  });

  return { updateCalls };
}

describe("DELETE /api/projects/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-1", name: "Rina" } },
      errorResponse: null,
    });
    mockDeleteCloudinaryAsset.mockResolvedValue(true);
  });

  it("menghapus foto galeri, siteplan, dan project_unit_assets (dedup) serta melewati yang masih direferensikan", async () => {
    setupMocks({
      projectRow: {
        id: PROJECT_ID,
        name: "Griya Asri",
        siteplanPublicId: "data-properti/siteplan-1",
      },
      txPhotos: [
        { cloudinaryPublicId: "data-properti/foto-1" },
        { cloudinaryPublicId: "data-properti/shared-foto" },
        { cloudinaryPublicId: "data-properti/still-in-photos" },
      ],
      txUnitAssets: [
        { cloudinaryPublicId: "data-properti/unit-asset-1" },
        { cloudinaryPublicId: "data-properti/shared-foto" },
        { cloudinaryPublicId: "data-properti/still-in-unit-assets" },
      ],
      remainingPhotos: [
        { cloudinaryPublicId: "data-properti/still-in-photos" },
      ],
      remainingUnitAssets: [
        { cloudinaryPublicId: "data-properti/still-in-unit-assets" },
      ],
    });

    const res = await DELETE(
      new Request(`http://localhost/api/projects/${PROJECT_ID}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: PROJECT_ID }) }
    );

    expect(res.status).toBe(200);
    expect(mockDeleteCloudinaryAsset).toHaveBeenCalledTimes(4);
    expect(mockDeleteCloudinaryAsset).toHaveBeenCalledWith(
      "data-properti/foto-1"
    );
    expect(mockDeleteCloudinaryAsset).toHaveBeenCalledWith(
      "data-properti/shared-foto"
    );
    expect(mockDeleteCloudinaryAsset).toHaveBeenCalledWith(
      "data-properti/unit-asset-1"
    );
    expect(mockDeleteCloudinaryAsset).toHaveBeenCalledWith(
      "data-properti/siteplan-1"
    );
    expect(mockDeleteCloudinaryAsset).not.toHaveBeenCalledWith(
      "data-properti/still-in-photos"
    );
    expect(mockDeleteCloudinaryAsset).not.toHaveBeenCalledWith(
      "data-properti/still-in-unit-assets"
    );
  });

  it("menghapus aset brosur kustom yang sudah tidak dipakai dan menjaga logo yang masih dipakai brosur lain milik owner", async () => {
    const ownerHash = hashOwnerFolderSegment("sales-1");
    const sharedLogoId = `data-properti/brosur/${ownerHash}/shared-logo`;
    const unusedHeroId = `data-properti/brosur/${ownerHash}/unused-hero`;
    const galleryUrl =
      "https://res.cloudinary.com/demo/image/upload/v1/data-properti/gallery-only.webp";

    setupMocks({
      txBrochures: [
        {
          ownerId: "sales-1",
          config: {
            brand: {
              logoUrl: `https://res.cloudinary.com/demo/image/upload/v1/${sharedLogoId}.webp`,
            },
            assets: {
              heroPhotoUrl: `https://res.cloudinary.com/demo/image/upload/v1/${unusedHeroId}.webp`,
              galleryItems: [{ url: galleryUrl, label: "Foto Proyek" }],
            },
          },
        },
      ],
      remainingBrochures: [
        {
          ownerId: "sales-1",
          config: {
            brand: {
              logoUrl: `https://res.cloudinary.com/demo/image/upload/v1/${sharedLogoId}.webp`,
            },
            assets: { galleryItems: [] },
          },
        },
      ],
    });

    const res = await DELETE(
      new Request(`http://localhost/api/projects/${PROJECT_ID}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: PROJECT_ID }) }
    );

    expect(res.status).toBe(200);
    expect(mockDeleteCloudinaryAsset).toHaveBeenCalledTimes(1);
    expect(mockDeleteCloudinaryAsset).toHaveBeenCalledWith(unusedHeroId);
    expect(mockDeleteCloudinaryAsset).not.toHaveBeenCalledWith(sharedLogoId);
    expect(mockDeleteCloudinaryAsset).not.toHaveBeenCalledWith(
      "data-properti/gallery-only"
    );
  });

  it("membersihkan projectId dari public_catalog_shares.selectedProjectIds di dalam transaksi", async () => {
    const { updateCalls } = setupMocks();

    const res = await DELETE(
      new Request(`http://localhost/api/projects/${PROJECT_ID}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: PROJECT_ID }) }
    );

    expect(res.status).toBe(200);
    expect(updateCalls).toHaveLength(1);
    expect(updateCalls[0]?.table).toBe(publicCatalogShares);
    expect(updateCalls[0]?.values).toMatchObject({
      selectedProjectIds: expect.anything(),
      updatedAt: expect.any(Date),
    });
  });
});
