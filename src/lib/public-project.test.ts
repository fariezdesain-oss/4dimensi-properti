import { beforeEach, describe, expect, it, vi } from "vitest";
import { projects, projectBrochures, publicProjectShares, user } from "@/db/schema";

const { mockSelect } = vi.hoisted(() => ({
  mockSelect: vi.fn(),
}));

vi.mock("@/db", () => ({
  db: {
    select: mockSelect,
  },
}));

import {
  getUserProjectShareDraft,
  resolvePublicMapsState,
} from "./public-project";

const PROJ_ID = "22222222-2222-4222-8222-222222222222";
const SHARE_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";

function makeSelectChain(rows: unknown[]) {
  return {
    from: (table: unknown) => {
      void table;
      return {
        where: () => ({
          limit: async () => rows,
          orderBy: () => ({
            limit: async () => rows,
          }),
        }),
      };
    },
  };
}

describe("getUserProjectShareDraft", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("prioritizes defaultSalesName over stale latestShare and latestBrochure names while still inheriting WhatsApp", async () => {
    mockSelect.mockImplementation(() => ({
      from: (table: unknown) => {
        if (table === projects) {
          return {
            where: () => ({
              limit: async () => [{ id: PROJ_ID }],
            }),
          };
        }
        if (table === publicProjectShares) {
          return {
            where: () => ({
              // existing share query
              limit: async () => [],
              // latest share query
              orderBy: () => ({
                limit: async () => [
                  {
                    layoutId: "editorial_luxury",
                    salesName: "Nama Lama Share",
                    whatsappNumber: null,
                  },
                ],
              }),
            }),
          };
        }
        if (table === projectBrochures) {
          return {
            where: () => ({
              limit: async () => [],
              orderBy: () => ({
                limit: async () => [
                  {
                    templateId: "navy_chevron",
                    themeId: "template_default",
                    config: {
                      contact: {
                        salesName: "Nama Lama Brosur",
                        whatsappNumber: "081234567890",
                      },
                    },
                  },
                ],
              }),
            }),
          };
        }
        if (table === user) {
          return {
            where: () => ({
              limit: async () => [{ name: "Nama Profil Baru", phone: "083110396009" }],
            }),
          };
        }
        return makeSelectChain([]).from(table);
      },
    }));

    const result = await getUserProjectShareDraft(
      PROJ_ID,
      "user-1",
      "Nama Profil Baru"
    );

    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.share.salesName).toBe("Nama Profil Baru");
    expect(result.share.whatsappNumber).toBe("083110396009");
    expect(result.share.layoutId).toBe("editorial_luxury");
  });

  it("falls back to stale latestShare/latestBrochure WhatsApp when profile phone is null", async () => {
    mockSelect.mockImplementation(() => ({
      from: (table: unknown) => {
        if (table === projects) {
          return {
            where: () => ({
              limit: async () => [{ id: PROJ_ID }],
            }),
          };
        }
        if (table === user) {
          return {
            where: () => ({
              limit: async () => [{ name: "Nama Profil Baru", phone: null }],
            }),
          };
        }
        if (table === publicProjectShares) {
          return {
            where: () => ({
              limit: async () => [],
              orderBy: () => ({
                limit: async () => [
                  {
                    layoutId: "editorial_luxury",
                    salesName: "Nama Lama Share",
                    whatsappNumber: null,
                  },
                ],
              }),
            }),
          };
        }
        if (table === projectBrochures) {
          return {
            where: () => ({
              limit: async () => [],
              orderBy: () => ({
                limit: async () => [
                  {
                    templateId: "navy_chevron",
                    themeId: "template_default",
                    config: {
                      contact: {
                        salesName: "Nama Lama Brosur",
                        whatsappNumber: "081234567890",
                      },
                    },
                  },
                ],
              }),
            }),
          };
        }
        return makeSelectChain([]).from(table);
      },
    }));

    const result = await getUserProjectShareDraft(
      PROJ_ID,
      "user-1",
      "Nama Profil Baru"
    );

    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.share.salesName).toBe("Nama Profil Baru");
    expect(result.share.whatsappNumber).toBe("081234567890");
    expect(result.share.layoutId).toBe("editorial_luxury");
  });

  it("falls back to defaultSalesName when existingShare has empty salesName", async () => {
    mockSelect.mockImplementation(() => ({
      from: (table: unknown) => {
        if (table === projects) {
          return {
            where: () => ({
              limit: async () => [{ id: PROJ_ID }],
            }),
          };
        }
        if (table === publicProjectShares) {
          return {
            where: () => ({
              limit: async () => [
                {
                  id: SHARE_ID,
                  layoutId: "portal_modern",
                  salesName: "",
                  whatsappNumber: "081299990000",
                },
              ],
            }),
          };
        }
        if (table === projectBrochures) {
          return {
            where: () => ({
              limit: async () => [],
            }),
          };
        }
        return makeSelectChain([]).from(table);
      },
    }));

    const result = await getUserProjectShareDraft(
      PROJ_ID,
      "user-1",
      "Nama Profil Baru"
    );

    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.share.salesName).toBe("Nama Profil Baru");
    expect(result.share.whatsappNumber).toBe("081299990000");
  });
});

describe("resolvePublicMapsState", () => {
  const sampleUrl = "https://maps.app.goo.gl/abc123";

  it("returns mapsUrl null and mapsHidden false when rawMapsUrl is empty", () => {
    expect(
      resolvePublicMapsState({
        rawMapsUrl: null,
        projectHideMaps: true,
        shareHideMaps: true,
      })
    ).toEqual({ mapsUrl: null, mapsHidden: false });

    expect(
      resolvePublicMapsState({
        rawMapsUrl: "   ",
        projectHideMaps: false,
        shareHideMaps: null,
      })
    ).toEqual({ mapsUrl: null, mapsHidden: false });
  });

  it("hides mapsUrl completely when projectHideMaps is true and shareHideMaps is null", () => {
    expect(
      resolvePublicMapsState({
        rawMapsUrl: sampleUrl,
        projectHideMaps: true,
        shareHideMaps: null,
      })
    ).toEqual({ mapsUrl: null, mapsHidden: true });
  });

  it("lets per-account shareHideMaps override projectHideMaps in both directions", () => {
    expect(
      resolvePublicMapsState({
        rawMapsUrl: sampleUrl,
        projectHideMaps: true,
        shareHideMaps: false,
      })
    ).toEqual({ mapsUrl: sampleUrl, mapsHidden: false });

    expect(
      resolvePublicMapsState({
        rawMapsUrl: sampleUrl,
        projectHideMaps: false,
        shareHideMaps: true,
      })
    ).toEqual({ mapsUrl: null, mapsHidden: true });
  });

  it("forces maps hidden when forceHideMaps is true even if project and share allow maps", () => {
    expect(
      resolvePublicMapsState({
        rawMapsUrl: sampleUrl,
        projectHideMaps: false,
        shareHideMaps: false,
        forceHideMaps: true,
      })
    ).toEqual({ mapsUrl: null, mapsHidden: true });

    expect(
      resolvePublicMapsState({
        rawMapsUrl: null,
        projectHideMaps: false,
        shareHideMaps: false,
        forceHideMaps: true,
      })
    ).toEqual({ mapsUrl: null, mapsHidden: false });
  });
});
