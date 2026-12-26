import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  developers,
  paymentOptions,
  photos,
  projectBrochures,
  projects,
  publicCatalogShares,
  publicProjectShares,
  unitListings,
  user,
} from "@/db/schema";

const { mockSelect, mockUpdate, mockDelete, mockRequireApiSession, mockLogActivity } =
  vi.hoisted(() => ({
    mockSelect: vi.fn(),
    mockUpdate: vi.fn(),
    mockDelete: vi.fn(),
    mockRequireApiSession: vi.fn(),
    mockLogActivity: vi.fn(),
  }));

vi.mock("@/db", () => ({
  db: {
    select: mockSelect,
    update: mockUpdate,
    delete: mockDelete,
  },
}));

vi.mock("@/lib/session", () => ({
  requireApiSession: mockRequireApiSession,
}));

vi.mock("@/lib/activity", () => ({
  logActivity: mockLogActivity,
}));

vi.mock("@/lib/unit-assets-db", () => ({
  loadUnitAssetsMapForProject: vi.fn(async () => new Map()),
}));

import { computeShareMissingAssets } from "@/lib/public-catalog";
import { getPublicCatalogProjectDetail } from "@/lib/public-project";
import {
  DELETE as deleteCatalogShare,
  PATCH as patchCatalogShare,
} from "@/app/api/catalog/public-share/[id]/route";

const CATALOG_ID = "11111111-1111-4111-8111-111111111111";
const PROJECT_ID = "22222222-2222-4222-8222-222222222222";
const OTHER_PROJECT_ID = "33333333-3333-4333-8333-333333333333";

function mockCatalogDetailSelect(params: {
  catalogRows: unknown[];
  projectRows?: unknown[];
}) {
  mockSelect.mockImplementation(() => ({
    from: (table: unknown) => {
      if (table === publicCatalogShares) {
        return {
          where: () => ({
            limit: async () => params.catalogRows,
          }),
        };
      }
      if (table === projects) {
        return {
          leftJoin: () => ({
            where: () => ({
              limit: async () => params.projectRows ?? [],
            }),
          }),
        };
      }
      if (table === unitListings) {
        return {
          where: () => ({
            orderBy: async () => [],
          }),
        };
      }
      if (table === paymentOptions) {
        return {
          where: async () => [],
        };
      }
      if (table === photos) {
        return {
          where: () => ({
            orderBy: async () => [],
          }),
        };
      }
      if (table === publicProjectShares) {
        return {
          where: () => ({
            orderBy: () => ({
              limit: async () => [
                {
                  id: "44444444-4444-4444-8444-444444444444",
                  layoutId: "editorial_luxury",
                  salesName: "Sales Share",
                  whatsappNumber: "081200001111",
                },
              ],
            }),
            limit: async () => [
              {
                id: "44444444-4444-4444-8444-444444444444",
                layoutId: "editorial_luxury",
                salesName: "Sales Share",
                whatsappNumber: "081200001111",
              },
            ],
          }),
        };
      }
      if (table === projectBrochures) {
        return {
          where: () => ({
            limit: async () => [{ id: "55555555-5555-4555-8555-555555555555" }],
          }),
        };
      }
      if (table === user) {
        return {
          where: () => ({
            limit: async () => [{ name: "Fariz", image: null }],
          }),
        };
      }
      void developers;
      return {
        where: () => ({
          limit: async () => [],
        }),
      };
    },
  }));
}

describe("getPublicCatalogProjectDetail (kunci Google Maps katalog)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("selalu menyembunyikan Google Maps meskipun hideMaps pada perumahan bernilai false", async () => {
    mockCatalogDetailSelect({
      catalogRows: [
        {
          id: CATALOG_ID,
          ownerId: "user-1",
          showBrochure: true,
          selectedProjectIds: [PROJECT_ID],
          salesName: "Fariz Katalog",
          whatsappNumber: "083110396009",
        },
      ],
      projectRows: [
        {
          id: PROJECT_ID,
          name: "Griya Asri",
          developerName: "PT Asri",
          area: "Mertoyudan",
          address: "Jl. Raya Magelang",
          mapsUrl: "https://maps.app.goo.gl/secret",
          hideMaps: false,
          housingType: "komersil",
          status: "active",
          description: "Hunian nyaman",
          coverPhotoId: null,
          siteplanUrl: null,
        },
      ],
    });

    const result = await getPublicCatalogProjectDetail(CATALOG_ID, PROJECT_ID);
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.project.mapsUrl).toBeNull();
    expect(result.project.mapsHidden).toBe(true);
    expect(result.project.salesContact?.salesName).toBe("Fariz");
    expect(result.project.salesContact?.whatsappNumber).toBe("083110396009");
    expect(result.project.layoutId).toBe("editorial_luxury");
    expect(result.project.brochureId).toBe(
      "55555555-5555-4555-8555-555555555555"
    );
  });

  it("mengembalikan not_found jika perumahan tidak ada dalam selectedProjectIds katalog", async () => {
    mockCatalogDetailSelect({
      catalogRows: [
        {
          id: CATALOG_ID,
          ownerId: "user-1",
          selectedProjectIds: [PROJECT_ID],
          salesName: "Fariz",
          whatsappNumber: "083110396009",
        },
      ],
    });

    const result = await getPublicCatalogProjectDetail(
      CATALOG_ID,
      OTHER_PROJECT_ID
    );
    expect(result).toEqual({ status: "not_found" });
  });

  it("mengembalikan not_found jika tautan katalog sudah dihapus", async () => {
    mockCatalogDetailSelect({ catalogRows: [] });

    const result = await getPublicCatalogProjectDetail(CATALOG_ID, PROJECT_ID);
    expect(result).toEqual({ status: "not_found" });
  });
});

describe("DELETE /api/catalog/public-share/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "user-1", name: "Fariz" } },
      errorResponse: null,
    });
  });

  it("mengembalikan 404 saat tautan tidak ditemukan atau bukan milik akun", async () => {
    mockDelete.mockReturnValue({
      where: () => ({
        returning: async () => [],
      }),
    });

    const res = await deleteCatalogShare(
      new Request(`http://localhost/api/catalog/public-share/${CATALOG_ID}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: CATALOG_ID }) }
    );
    expect(res.status).toBe(404);
    expect(mockLogActivity).not.toHaveBeenCalled();
  });

  it("menghapus tautan milik akun aktif dan mencatat activity log", async () => {
    mockDelete.mockReturnValue({
      where: () => ({
        returning: async () => [
          {
            id: CATALOG_ID,
            label: "Klien Pak Andi",
            title: "Katalog Subsidi",
          },
        ],
      }),
    });

    const res = await deleteCatalogShare(
      new Request(`http://localhost/api/catalog/public-share/${CATALOG_ID}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: CATALOG_ID }) }
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; deletedId: string };
    expect(body).toEqual({ ok: true, deletedId: CATALOG_ID });
    expect(mockLogActivity).toHaveBeenCalledTimes(1);
  });
});

describe("PATCH /api/catalog/public-share/[id] (quick rename)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "user-1", name: "Fariz" } },
      errorResponse: null,
    });
  });

  it("menyimpan nama link baru dengan status 200 untuk pemilik akun", async () => {
    const now = new Date("2026-12-21T03:00:00.000Z");
    mockUpdate.mockReturnValue({
      set: () => ({
        where: () => ({
          returning: async () => [
            {
              id: CATALOG_ID,
              label: "Pak Andi - Lead IG",
              updatedAt: now,
            },
          ],
        }),
      }),
    });

    const res = await patchCatalogShare(
      new Request(`http://localhost/api/catalog/public-share/${CATALOG_ID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: "Pak Andi - Lead IG" }),
      }),
      { params: Promise.resolve({ id: CATALOG_ID }) }
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      catalogId: string;
      label: string | null;
      updatedAt: string;
    };
    expect(body).toEqual({
      ok: true,
      catalogId: CATALOG_ID,
      label: "Pak Andi - Lead IG",
      updatedAt: now.toISOString(),
    });
    expect(mockLogActivity).toHaveBeenCalledTimes(1);
  });

  it("mengembalikan 404 saat quick rename dilakukan pada link milik akun lain", async () => {
    mockUpdate.mockReturnValue({
      set: () => ({
        where: () => ({
          returning: async () => [],
        }),
      }),
    });

    const res = await patchCatalogShare(
      new Request(`http://localhost/api/catalog/public-share/${CATALOG_ID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: "Coba Rename" }),
      }),
      { params: Promise.resolve({ id: CATALOG_ID }) }
    );
    expect(res.status).toBe(404);
    expect(mockLogActivity).not.toHaveBeenCalled();
  });
});

describe("computeShareMissingAssets", () => {
  it("mengelompokkan perumahan tanpa Google Maps dan tanpa brosur sesuai set ownerId", () => {
    const projectMap = new Map<
      string,
      { name: string; mapsUrl: string | null }
    >([
      [
        PROJECT_ID,
        { name: "Griya Asri", mapsUrl: "https://maps.app.goo.gl/abc" },
      ],
      [OTHER_PROJECT_ID, { name: "Pesona Mertoyudan", mapsUrl: "   " }],
    ]);
    const ownerBrochures = new Set<string>([OTHER_PROJECT_ID]);

    const result = computeShareMissingAssets(
      [PROJECT_ID, OTHER_PROJECT_ID],
      projectMap,
      ownerBrochures
    );

    expect(result.missingMapsProjects).toEqual([
      { id: OTHER_PROJECT_ID, name: "Pesona Mertoyudan" },
    ]);
    expect(result.missingBrochureProjects).toEqual([
      { id: PROJECT_ID, name: "Griya Asri" },
    ]);
  });
});
