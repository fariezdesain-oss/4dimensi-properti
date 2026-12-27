import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  appSettings,
  developers,
  paymentOptions,
  photos,
  projectBrochures,
  projects,
  publicCatalogShares,
  publicProjectShares,
  unitListings,
} from "@/db/schema";
import { buildDefaultBrochureState } from "@/lib/brochure/schema";

const { mockSelect } = vi.hoisted(() => ({
  mockSelect: vi.fn(),
}));

vi.mock("@/db", () => ({
  db: {
    select: mockSelect,
  },
}));

import { getPublicBrochureById } from "@/lib/public-brochure";

const BROCHURE_ID = "bbbbbbbb-1111-4111-8111-bbbbbbbbbbbb";
const PROJECT_ID = "22222222-2222-4222-8222-222222222222";
const SHARE_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const CATALOG_ID = "cccccccc-1111-4111-8111-cccccccccccc";

function setupBrochureMocks(params: {
  hasSavedBrochure: boolean;
  hideMaps?: boolean;
  mapsUrl?: string | null;
  showMapsQr?: boolean;
  brochureFeatureEnabled?: boolean;
  share?: {
    projectId?: string;
    hideMaps: boolean | null;
    showBrochure?: boolean;
    isActive: boolean;
  } | null;
  catalog?: {
    ownerId?: string;
    hideMaps?: boolean;
    showBrochure: boolean;
    selectedProjectIds?: string[];
  } | null;
  lockedShares?: Array<{ id: string }>;
  lockedCatalogs?: Array<{ selectedProjectIds: string[] }>;
}) {
  const defaultState = buildDefaultBrochureState({
    coverPhotoUrl: null,
    galleryUrls: [],
  });
  defaultState.config.visibility.showMapsQr = params.showMapsQr ?? true;

  mockSelect.mockImplementation(() => ({
    from: (table: unknown) => {
      if (table === appSettings) {
        return {
          where: () => ({
            limit: async () =>
              params.brochureFeatureEnabled === false
                ? [{ value: "false" }]
                : [],
          }),
        };
      }
      if (table === projectBrochures) {
        return {
          where: () => ({
            limit: async () =>
              params.hasSavedBrochure
                ? [
                    {
                      id: BROCHURE_ID,
                      projectId: PROJECT_ID,
                      ownerId: "user-1",
                      templateId: defaultState.templateId,
                      themeId: defaultState.themeId,
                      config: defaultState.config,
                    },
                  ]
                : [],
          }),
        };
      }
      if (table === publicProjectShares) {
        return {
          where: () => ({
            limit: async () =>
              params.share !== undefined
                ? params.share
                  ? [
                      {
                        ownerId: "user-1",
                        projectId: params.share.projectId ?? PROJECT_ID,
                        hideMaps: params.share.hideMaps,
                        showBrochure: params.share.showBrochure ?? true,
                        isActive: params.share.isActive,
                      },
                    ]
                  : []
                : (params.lockedShares ?? []),
          }),
        };
      }
      if (table === publicCatalogShares) {
        return {
          where: () => ({
            limit: async () =>
              params.catalog !== undefined
                ? params.catalog
                  ? [
                      {
                        ownerId: params.catalog.ownerId ?? "user-1",
                        hideMaps: params.catalog.hideMaps ?? true,
                        showBrochure: params.catalog.showBrochure,
                        selectedProjectIds:
                          params.catalog.selectedProjectIds ?? [PROJECT_ID],
                      },
                    ]
                  : []
                : (params.lockedCatalogs ?? []),
          }),
        };
      }
      if (table === projects) {
        return {
          leftJoin: () => ({
            where: () => ({
              limit: async () => [
                {
                  id: PROJECT_ID,
                  name: "Griya Asri",
                  developerName: "PT Asri",
                  area: "Bandung",
                  address: "Jl. Test No. 1",
                  mapsUrl:
                    params.mapsUrl === undefined
                      ? "https://maps.app.goo.gl/real"
                      : params.mapsUrl,
                  hideMaps: params.hideMaps ?? false,
                  housingType: "komersil",
                  status: "active",
                  description: "Deskripsi",
                  coverPhotoId: null,
                },
              ],
            }),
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

describe("getPublicBrochureById keamanan & penguncian Maps", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("menolak raw projectId dengan status not_found tanpa fallback", async () => {
    setupBrochureMocks({ hasSavedBrochure: false });
    const result = await getPublicBrochureById(PROJECT_ID);
    expect(result).toEqual({ status: "not_found" });
  });

  it("menghapus mapsUrl saat projects.hideMaps true", async () => {
    setupBrochureMocks({ hasSavedBrochure: true, hideMaps: true });
    const result = await getPublicBrochureById(BROCHURE_ID);
    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      expect(result.project.mapsUrl).toBeNull();
    }
  });

  it("menghapus mapsUrl saat dibuka dari katalog (forceHideMaps: true)", async () => {
    setupBrochureMocks({
      hasSavedBrochure: true,
      hideMaps: false,
      showMapsQr: true,
    });
    const result = await getPublicBrochureById(BROCHURE_ID, {
      forceHideMaps: true,
    });
    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      expect(result.project.mapsUrl).toBeNull();
    }
  });

  it("menghapus mapsUrl saat showMapsQr false pada brosur", async () => {
    setupBrochureMocks({
      hasSavedBrochure: true,
      hideMaps: false,
      showMapsQr: false,
    });
    const result = await getPublicBrochureById(BROCHURE_ID);
    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      expect(result.project.mapsUrl).toBeNull();
    }
  });

  it("tetap mengembalikan mapsUrl aman saat terbuka dan bukan dari katalog", async () => {
    setupBrochureMocks({
      hasSavedBrochure: true,
      hideMaps: false,
      showMapsQr: true,
      mapsUrl: "https://maps.app.goo.gl/real",
    });
    const result = await getPublicBrochureById(BROCHURE_ID);
    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      expect(result.project.mapsUrl).toBe("https://maps.app.goo.gl/real");
    }
  });

  it("menolak mapsUrl dengan protokol berbahaya javascript:", async () => {
    setupBrochureMocks({
      hasSavedBrochure: true,
      hideMaps: false,
      showMapsQr: true,
      mapsUrl: "javascript:alert(1)",
    });
    const result = await getPublicBrochureById(BROCHURE_ID);
    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      expect(result.project.mapsUrl).toBeNull();
    }
  });

  it("menghapus mapsUrl saat dibuka dari share mandiri dengan share.hideMaps true meski project & brosur terbuka", async () => {
    setupBrochureMocks({
      hasSavedBrochure: true,
      hideMaps: false,
      showMapsQr: true,
      mapsUrl: "https://maps.app.goo.gl/real",
      share: { hideMaps: true, isActive: true },
    });
    const result = await getPublicBrochureById(BROCHURE_ID, {
      fromShareId: SHARE_ID,
    });
    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      expect(result.project.mapsUrl).toBeNull();
    }
  });

  it("mempertahankan mapsUrl saat dibuka dari share mandiri aktif dengan share.hideMaps false", async () => {
    setupBrochureMocks({
      hasSavedBrochure: true,
      hideMaps: false,
      showMapsQr: true,
      mapsUrl: "https://maps.app.goo.gl/real",
      share: { hideMaps: false, isActive: true },
    });
    const result = await getPublicBrochureById(BROCHURE_ID, {
      fromShareId: SHARE_ID,
    });
    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      expect(result.project.mapsUrl).toBe("https://maps.app.goo.gl/real");
    }
  });

  it("mengembalikan disabled saat dibuka dari share mandiri nonaktif (isActive: false)", async () => {
    setupBrochureMocks({
      hasSavedBrochure: true,
      hideMaps: false,
      showMapsQr: true,
      mapsUrl: "https://maps.app.goo.gl/real",
      share: { hideMaps: false, isActive: false },
    });
    const result = await getPublicBrochureById(BROCHURE_ID, {
      fromShareId: SHARE_ID,
    });
    expect(result).toEqual({ status: "disabled" });
  });

  it("mengembalikan disabled saat fromShareId tidak ditemukan di database (fail-closed)", async () => {
    setupBrochureMocks({
      hasSavedBrochure: true,
      hideMaps: false,
      showMapsQr: true,
      mapsUrl: "https://maps.app.goo.gl/real",
      share: null,
    });
    const result = await getPublicBrochureById(BROCHURE_ID, {
      fromShareId: SHARE_ID,
    });
    expect(result).toEqual({ status: "disabled" });
  });

  it("memblokir brosur via fromCatalog/fromShare saat showBrochure false, namun mengizinkan tautan langsung (Opsi 2A)", async () => {
    setupBrochureMocks({
      hasSavedBrochure: true,
      share: { hideMaps: true, showBrochure: false, isActive: true },
      catalog: { hideMaps: true, showBrochure: false },
    });
    expect((await getPublicBrochureById(BROCHURE_ID)).status).toBe("ok");
    expect(
      await getPublicBrochureById(BROCHURE_ID, { fromCatalogId: CATALOG_ID })
    ).toEqual({ status: "disabled" });
    expect(
      await getPublicBrochureById(BROCHURE_ID, { fromShareId: SHARE_ID })
    ).toEqual({ status: "disabled" });
  });

  it("mengizinkan brosur via fromCatalog saat showBrochure true dan tetap mengunci Maps", async () => {
    setupBrochureMocks({
      hasSavedBrochure: true,
      hideMaps: false,
      mapsUrl: "https://maps.app.goo.gl/real",
      catalog: { hideMaps: true, showBrochure: true },
    });
    const result = await getPublicBrochureById(BROCHURE_ID, {
      fromCatalogId: CATALOG_ID,
    });
    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      expect(result.project.mapsUrl).toBeNull();
    }
  });

  it("menghapus mapsUrl pada akses brosur langsung bila pemilik punya share proyek aktif yang mengunci Maps", async () => {
    setupBrochureMocks({
      hasSavedBrochure: true,
      hideMaps: false,
      showMapsQr: true,
      mapsUrl: "https://maps.app.goo.gl/real",
      lockedShares: [{ id: SHARE_ID }],
    });
    const result = await getPublicBrochureById(BROCHURE_ID);
    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      expect(result.project.mapsUrl).toBeNull();
    }
  });

  it("menghapus mapsUrl pada akses brosur langsung bila pemilik punya katalog terkunci yang memuat proyek ini", async () => {
    setupBrochureMocks({
      hasSavedBrochure: true,
      hideMaps: false,
      showMapsQr: true,
      mapsUrl: "https://maps.app.goo.gl/real",
      lockedCatalogs: [{ selectedProjectIds: [PROJECT_ID] }],
    });
    const result = await getPublicBrochureById(BROCHURE_ID);
    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      expect(result.project.mapsUrl).toBeNull();
    }
  });
});
