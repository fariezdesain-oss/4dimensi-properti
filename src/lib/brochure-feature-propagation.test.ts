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
  userProjectLayoutPreferences,
} from "@/db/schema";

const { mockSelect, mockIsUserBrochureFeatureEnabled } = vi.hoisted(() => ({
  mockSelect: vi.fn(),
  mockIsUserBrochureFeatureEnabled: vi.fn(),
}));

vi.mock("@/db", () => ({
  db: {
    select: mockSelect,
  },
}));

vi.mock("@/lib/brochure-feature", () => ({
  isUserBrochureFeatureEnabled: mockIsUserBrochureFeatureEnabled,
}));

vi.mock("@/lib/unit-assets-db", () => ({
  loadUnitAssetsMapForProject: vi.fn(async () => new Map()),
}));

import { getPublicCatalogById } from "./public-catalog";
import {
  getPublicCatalogProjectDetail,
  getPublicProjectById,
} from "./public-project";

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";
const SHARE_ID = "22222222-2222-4222-8222-222222222222";
const CATALOG_ID = "33333333-3333-4333-8333-333333333333";
const BROCHURE_A_ID = "44444444-4444-4444-8444-444444444444";
const BROCHURE_B_ID = "55555555-5555-4555-8555-555555555555";

function setupMocks(ownerId: string, brochureId: string, showBrochure: boolean) {
  mockSelect.mockImplementation(() => ({
    from: (table: unknown) => {
      if (table === publicProjectShares) {
        return {
          where: () => ({
            limit: async () => [
              {
                id: SHARE_ID,
                projectId: PROJECT_ID,
                ownerId,
                isActive: true,
                layoutId: "portal_modern",
                salesName: "Sales",
                whatsappNumber: "081234567890",
                hideMaps: false,
                showBrochure,
              },
            ],
            orderBy: () => ({
              limit: async () => [],
            }),
          }),
        };
      }
      if (table === publicCatalogShares) {
        return {
          where: () => ({
            limit: async () => [
              {
                id: CATALOG_ID,
                ownerId,
                layoutId: "signature_gallery",
                selectedProjectIds: [PROJECT_ID],
                title: "Katalog",
                subtitle: null,
                salesName: "Sales",
                whatsappNumber: "081234567890",
                showBrochure,
              },
            ],
          }),
        };
      }
      if (table === projects) {
        return {
          leftJoin: () => ({
            where: () => {
              const rows = [
                {
                  id: PROJECT_ID,
                  name: "Griya Asri",
                  developerName: "PT Asri",
                  area: "Magelang",
                  address: "Jl. Test",
                  mapsUrl: null,
                  hideMaps: false,
                  housingType: "komersil",
                  status: "active",
                  description: "Hunian nyaman",
                  coverPhotoId: null,
                  siteplanUrl: null,
                },
              ];
              return Object.assign(Promise.resolve(rows), {
                limit: async () => rows,
              });
            },
          }),
        };
      }
      if (table === projectBrochures) {
        return {
          where: () => {
            const rows = [{ id: brochureId, projectId: PROJECT_ID }];
            return Object.assign(Promise.resolve(rows), {
              limit: async () => rows,
            });
          },
        };
      }
      if (table === user) {
        return {
          where: () => ({
            limit: async () => [
              { name: "Sales", image: null, phone: "081234567890" },
            ],
          }),
        };
      }
      if (table === userProjectLayoutPreferences) {
        return {
          where: () => ({
            limit: async () => [],
          }),
        };
      }
      if (
        table === unitListings ||
        table === paymentOptions ||
        table === photos ||
        table === developers
      ) {
        return {
          where: () => {
            const arr = Promise.resolve([]);
            return Object.assign(arr, {
              orderBy: () => Promise.resolve([]),
            });
          },
        };
      }
      return {
        where: () => ({
          limit: async () => [],
        }),
      };
    },
  }));
}

describe("Propagasi & isolasi kontrol brosur per link publik", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsUserBrochureFeatureEnabled.mockResolvedValue(true);
  });

  it("menyembunyikan brochureId/publicBrochureId saat showBrochure link bernilai false", async () => {
    setupMocks("sales-off", BROCHURE_A_ID, false);

    const detailRes = await getPublicProjectById(SHARE_ID);
    expect(detailRes.status).toBe("ok");
    if (detailRes.status === "ok") {
      expect(detailRes.project.brochureId).toBeNull();
    }

    const catalogDetailRes = await getPublicCatalogProjectDetail(
      CATALOG_ID,
      PROJECT_ID
    );
    expect(catalogDetailRes.status).toBe("ok");
    if (catalogDetailRes.status === "ok") {
      expect(catalogDetailRes.project.brochureId).toBeNull();
    }

    const catalogRes = await getPublicCatalogById(CATALOG_ID);
    expect(catalogRes.status).toBe("ok");
    if (catalogRes.status === "ok") {
      expect(catalogRes.catalog.projects[0]?.publicBrochureId).toBeNull();
    }
  });

  it("menampilkan brochureId/publicBrochureId saat showBrochure link bernilai true", async () => {
    setupMocks("sales-on", BROCHURE_B_ID, true);

    const detailRes = await getPublicProjectById(SHARE_ID);
    expect(detailRes.status).toBe("ok");
    if (detailRes.status === "ok") {
      expect(detailRes.project.brochureId).toBe(BROCHURE_B_ID);
    }

    const catalogDetailRes = await getPublicCatalogProjectDetail(
      CATALOG_ID,
      PROJECT_ID
    );
    expect(catalogDetailRes.status).toBe("ok");
    if (catalogDetailRes.status === "ok") {
      expect(catalogDetailRes.project.brochureId).toBe(BROCHURE_B_ID);
    }

    const catalogRes = await getPublicCatalogById(CATALOG_ID);
    expect(catalogRes.status).toBe("ok");
    if (catalogRes.status === "ok") {
      expect(catalogRes.catalog.projects[0]?.publicBrochureId).toBe(
        BROCHURE_B_ID
      );
    }
  });
});

