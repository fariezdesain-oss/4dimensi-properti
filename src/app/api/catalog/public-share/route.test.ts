import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockRequireApiSession,
  mockSelect,
  mockInsert,
  mockLogActivity,
  mockEnsureProjectSharesForCatalog,
  mockListUserCatalogShares,
} = vi.hoisted(() => ({
  mockRequireApiSession: vi.fn(),
  mockSelect: vi.fn(),
  mockInsert: vi.fn(),
  mockLogActivity: vi.fn(),
  mockEnsureProjectSharesForCatalog: vi.fn(),
  mockListUserCatalogShares: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  requireApiSession: mockRequireApiSession,
}));

vi.mock("@/db", () => ({
  db: {
    select: mockSelect,
    insert: mockInsert,
  },
}));

vi.mock("@/lib/activity", () => ({
  logActivity: mockLogActivity,
}));

vi.mock("@/lib/public-catalog", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/public-catalog")>();
  return {
    ...actual,
    ensureProjectSharesForCatalog: mockEnsureProjectSharesForCatalog,
    listUserCatalogShares: mockListUserCatalogShares,
  };
});

import { GET, POST } from "./route";

const PROJ_1 = "11111111-1111-4111-8111-111111111111";
const PROJ_2 = "22222222-2222-4222-8222-222222222222";
const CATALOG_ID_1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CATALOG_ID_2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

describe("API Manajemen Multi-Link Katalog Publik (/api/catalog/public-share)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("menolak request tanpa sesi dengan HTTP 401", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: null,
      errorResponse: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    });

    const getRes = await GET(
      new Request("http://localhost/api/catalog/public-share")
    );
    expect(getRes.status).toBe(401);

    const postRes = await POST(
      new Request("http://localhost/api/catalog/public-share", {
        method: "POST",
        body: JSON.stringify({ selectedProjectIds: [PROJ_1] }),
      })
    );
    expect(postRes.status).toBe(401);
  });

  it("mengembalikan seluruh daftar link milik akun dengan header private, no-store", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-a", name: "Fariz" } },
      errorResponse: null,
    });
    mockListUserCatalogShares.mockResolvedValue({
      shares: [
        {
          catalogId: CATALOG_ID_1,
          label: "Klien 1",
          layoutId: "signature_gallery",
          selectedProjectIds: [PROJ_1],
          selectedProjectNames: ["Griya Asri"],
          missingMapsProjects: [],
          missingBrochureProjects: [{ id: PROJ_1, name: "Griya Asri" }],
          title: "Katalog 1",
          subtitle: null,
          salesName: "Fariz",
          whatsappNumber: "083110396009",
          createdAt: "2026-12-21T01:00:00.000Z",
          updatedAt: "2026-12-21T01:00:00.000Z",
        },
        {
          catalogId: CATALOG_ID_2,
          label: "Klien 2",
          layoutId: "obsidian_prestige",
          selectedProjectIds: [PROJ_1, PROJ_2],
          selectedProjectNames: ["Griya Asri", "Pesona Mertoyudan"],
          missingMapsProjects: [{ id: PROJ_2, name: "Pesona Mertoyudan" }],
          missingBrochureProjects: [],
          title: "Katalog 2",
          subtitle: null,
          salesName: "Fariz",
          whatsappNumber: "083110396009",
          createdAt: "2026-12-21T01:05:00.000Z",
          updatedAt: "2026-12-21T01:05:00.000Z",
        },
      ],
      projectReadiness: {
        [PROJ_1]: { name: "Griya Asri", hasMaps: true, hasBrochure: false },
        [PROJ_2]: {
          name: "Pesona Mertoyudan",
          hasMaps: false,
          hasBrochure: true,
        },
      },
      defaults: { salesName: "Fariz", whatsappNumber: "083110396009" },
    });

    const res = await GET(
      new Request("http://localhost/api/catalog/public-share")
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("private, no-store");
    const data = await res.json();
    expect(data.shares).toHaveLength(2);
    expect(data.projectReadiness[PROJ_1]).toEqual({
      name: "Griya Asri",
      hasMaps: true,
      hasBrochure: false,
    });
    expect(data.projectReadiness[PROJ_2]).toEqual({
      name: "Pesona Mertoyudan",
      hasMaps: false,
      hasBrochure: true,
    });
    expect(data.defaults.whatsappNumber).toBe("083110396009");
  });

  it("menolak POST jika tidak ada perumahan yang dipilih", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-a", name: "Fariz" } },
      errorResponse: null,
    });

    const res = await POST(
      new Request("http://localhost/api/catalog/public-share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          layoutId: "obsidian_prestige",
          selectedProjectIds: [],
        }),
      })
    );
    expect(res.status).toBe(400);
    expect(mockEnsureProjectSharesForCatalog).not.toHaveBeenCalled();
  });

  it("membuat link katalog baru dengan HTTP 201, label internal, dan auto-ensure share detail", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-a", name: "Fariz" } },
      errorResponse: null,
    });

    mockSelect
      .mockReturnValueOnce({
        from: () => ({
          where: async () => [
            {
              id: PROJ_1,
              name: "Griya Asri",
              mapsUrl: "https://maps.app.goo.gl/griya",
            },
            { id: PROJ_2, name: "Pesona Mertoyudan", mapsUrl: null },
          ],
        }),
      })
      .mockReturnValueOnce({
        from: () => ({
          where: async () => [{ projectId: PROJ_1 }],
        }),
      });

    const now = new Date("2026-12-21T02:00:00.000Z");
    mockInsert.mockReturnValueOnce({
      values: () => ({
        returning: async () => [
          {
            id: CATALOG_ID_2,
            label: "Klien Pak Andi",
            layoutId: "editorial_magazine",
            detailLayoutId: "warm_tropical",
            hideMaps: false,
            selectedProjectIds: [PROJ_1, PROJ_2],
            title: "Hunian Pilihan",
            subtitle: null,
            salesName: "Fariz",
            whatsappNumber: "081234567890",
            createdAt: now,
            updatedAt: now,
          },
        ],
      }),
    });

    const res = await POST(
      new Request("http://localhost/api/catalog/public-share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: "Klien Pak Andi",
          layoutId: "editorial_magazine",
          detailLayoutId: "warm_tropical",
          hideMaps: false,
          selectedProjectIds: [PROJ_1, PROJ_2, PROJ_1],
          title: "Hunian Pilihan",
          whatsappNumber: "081234567890",
        }),
      })
    );

    expect(res.status).toBe(201);
    expect(res.headers.get("Cache-Control")).toContain("private, no-store");
    const data = await res.json();
    expect(data.share.catalogId).toBe(CATALOG_ID_2);
    expect(data.share.label).toBe("Klien Pak Andi");
    expect(data.share.layoutId).toBe("editorial_magazine");
    expect(data.share.detailLayoutId).toBe("warm_tropical");
    expect(data.share.hideMaps).toBe(false);
    expect(data.share.selectedProjectNames).toEqual([
      "Griya Asri",
      "Pesona Mertoyudan",
    ]);
    expect(data.share.missingMapsProjects).toEqual([
      { id: PROJ_2, name: "Pesona Mertoyudan" },
    ]);
    expect(data.share.missingBrochureProjects).toEqual([
      { id: PROJ_2, name: "Pesona Mertoyudan" },
    ]);
    expect(mockEnsureProjectSharesForCatalog).toHaveBeenCalledWith({
      ownerId: "sales-a",
      projectIds: [PROJ_1, PROJ_2],
      salesName: "Fariz",
      whatsappNumber: "081234567890",
    });
    expect(mockLogActivity).toHaveBeenCalledTimes(1);
  });
});
