import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockGetPublicCatalogById } = vi.hoisted(() => ({
  mockGetPublicCatalogById: vi.fn(),
}));

vi.mock("@/lib/public-catalog", () => ({
  getPublicCatalogById: mockGetPublicCatalogById,
}));

import { GET } from "./route";

const CATALOG_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

describe("API Publik Katalog (/api/public/catalog/[id])", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("mengembalikan HTTP 400 untuk UUID tidak valid", async () => {
    mockGetPublicCatalogById.mockResolvedValue({ status: "invalid_id" });
    const res = await GET(
      new Request("http://localhost/api/public/catalog/bukan-uuid"),
      { params: Promise.resolve({ id: "bukan-uuid" }) }
    );
    expect(res.status).toBe(400);
  });

  it("mengembalikan HTTP 404 saat katalog tidak ditemukan", async () => {
    mockGetPublicCatalogById.mockResolvedValue({ status: "not_found" });
    const res = await GET(
      new Request(`http://localhost/api/public/catalog/${CATALOG_ID}`),
      { params: Promise.resolve({ id: CATALOG_ID }) }
    );
    expect(res.status).toBe(404);
  });

  it("mengembalikan data katalog publik tanpa cache saat ditemukan", async () => {
    mockGetPublicCatalogById.mockResolvedValue({
      status: "ok",
      catalog: {
        catalogId: CATALOG_ID,
        layoutId: "obsidian_prestige",
        title: "Koleksi Hunian",
        subtitle: null,
        salesContact: {
          salesName: "Fariz",
          whatsappNumber: "081234567890",
          salesAvatarUrl: null,
        },
        projects: [],
      },
    });

    const res = await GET(
      new Request(`http://localhost/api/public/catalog/${CATALOG_ID}`),
      { params: Promise.resolve({ id: CATALOG_ID }) }
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const data = await res.json();
    expect(data.catalog.catalogId).toBe(CATALOG_ID);
    expect(data.catalog.layoutId).toBe("obsidian_prestige");
  });
});
