import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockRequireApiSession,
  mockSelect,
  mockInsert,
  mockLogActivity,
  mockEnsureProjectSharesForCatalog,
  mockGetUserCatalogShareDraft,
} = vi.hoisted(() => ({
  mockRequireApiSession: vi.fn(),
  mockSelect: vi.fn(),
  mockInsert: vi.fn(),
  mockLogActivity: vi.fn(),
  mockEnsureProjectSharesForCatalog: vi.fn(),
  mockGetUserCatalogShareDraft: vi.fn(),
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

vi.mock("@/lib/public-catalog", () => ({
  ensureProjectSharesForCatalog: mockEnsureProjectSharesForCatalog,
  getUserCatalogShareDraft: mockGetUserCatalogShareDraft,
}));

import { GET, PUT } from "./route";

const PROJ_1 = "11111111-1111-4111-8111-111111111111";
const PROJ_2 = "22222222-2222-4222-8222-222222222222";
const CATALOG_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

describe("API Pengaturan Tampilan Publik Katalog (/api/catalog/public-share)", () => {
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

    const putRes = await PUT(
      new Request("http://localhost/api/catalog/public-share", {
        method: "PUT",
        body: JSON.stringify({ selectedProjectIds: [PROJ_1] }),
      })
    );
    expect(putRes.status).toBe(401);
  });

  it("menolak PUT jika tidak ada perumahan yang dipilih", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-a", name: "Fariz" } },
      errorResponse: null,
    });

    const res = await PUT(
      new Request("http://localhost/api/catalog/public-share", {
        method: "PUT",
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

  it("menyimpan pilihan perumahan, gaya katalog, dan memicu auto-ensure share detail", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-a", name: "Fariz" } },
      errorResponse: null,
    });

    mockSelect.mockReturnValueOnce({
      from: () => ({
        where: async () => [{ id: PROJ_1 }, { id: PROJ_2 }],
      }),
    });

    mockInsert.mockReturnValueOnce({
      values: () => ({
        onConflictDoUpdate: () => ({
          returning: async () => [
            {
              id: CATALOG_ID,
              layoutId: "editorial_magazine",
              selectedProjectIds: [PROJ_1, PROJ_2],
              title: "Hunian Pilihan",
              subtitle: null,
              salesName: "Fariz",
              whatsappNumber: "081234567890",
            },
          ],
        }),
      }),
    });

    const res = await PUT(
      new Request("http://localhost/api/catalog/public-share", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          layoutId: "editorial_magazine",
          selectedProjectIds: [PROJ_1, PROJ_2, PROJ_1],
          title: "Hunian Pilihan",
          whatsappNumber: "081234567890",
        }),
      })
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("private, no-store");
    const data = await res.json();
    expect(data.share.catalogId).toBe(CATALOG_ID);
    expect(data.share.layoutId).toBe("editorial_magazine");
    expect(mockEnsureProjectSharesForCatalog).toHaveBeenCalledWith({
      ownerId: "sales-a",
      projectIds: [PROJ_1, PROJ_2],
      salesName: "Fariz",
      whatsappNumber: "081234567890",
    });
    expect(mockLogActivity).toHaveBeenCalledTimes(1);
  });
});
