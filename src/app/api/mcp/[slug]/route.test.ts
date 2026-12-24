import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockSelect, mockUpdate } = vi.hoisted(() => ({
  mockSelect: vi.fn(),
  mockUpdate: vi.fn(),
}));

vi.mock("@/db", () => ({
  db: {
    select: mockSelect,
    update: mockUpdate,
  },
}));

import { generateMcpApiKey, resetMcpRateLimiterForTests } from "@/lib/mcp-keys";
import {
  clearMcpReadCache,
  executeCariPerumahan,
  executeCekStok,
  executeDaftarUnit,
  executeDetailPerumahan,
  executeFotoPerumahan,
  executeInfoPembayaran,
} from "@/lib/mcp-tools";
import { POST as mcpPost } from "./route";

describe("Endpoint MCP /api/mcp/[slug] & Tool Awal (T-027)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetMcpRateLimiterForTests();
    clearMcpReadCache();
  });

  it("menolak request ke /api/mcp/[slug] tanpa Bearer token atau dengan key salah", async () => {
    const resNoAuth = await mcpPost(
      new Request("http://localhost/api/mcp/budi-123", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      }),
      { params: Promise.resolve({ slug: "budi-123" }) }
    );
    expect(resNoAuth.status).toBe(401);

    const realKey = generateMcpApiKey();
    mockSelect.mockImplementationOnce(() => ({
      from: () => ({
        innerJoin: () => ({
          where: () => ({
            limit: async () => [
              {
                id: "conn-1",
                userId: "user-1",
                slug: "budi-123",
                keyHash: realKey.keyHash,
                lastUsedAt: null,
                userEmail: "budi@sales.id",
                userApprovalStatus: "approved",
              },
            ],
          }),
        }),
      }),
    }));

    const resWrongKey = await mcpPost(
      new Request("http://localhost/api/mcp/budi-123", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          authorization: "Bearer mcp_salah_total",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      }),
      { params: Promise.resolve({ slug: "budi-123" }) }
    );
    expect(resWrongKey.status).toBe(401);
  });

  it("melayani tools/list via Streamable HTTP stateless untuk Bearer key valid dan tidak memiliki tool tulis", async () => {
    const keyA = generateMcpApiKey();

    mockSelect.mockImplementation(() => ({
      from: () => ({
        innerJoin: () => ({
          where: () => ({
            limit: async () => [
              {
                id: "conn-a",
                userId: "user-a",
                slug: "budi-valid",
                keyHash: keyA.keyHash,
                lastUsedAt: null,
                userEmail: "budi@sales.id",
                userApprovalStatus: "approved",
              },
            ],
          }),
        }),
      }),
    }));
    mockUpdate.mockImplementation(() => ({
      set: () => ({
        where: async () => [],
      }),
    }));

    const res = await mcpPost(
      new Request("http://localhost/api/mcp/budi-valid", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          authorization: `Bearer ${keyA.rawKey}`,
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/list",
        }),
      }),
      { params: Promise.resolve({ slug: "budi-valid" }) }
    );

    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      result?: { tools: Array<{ name: string }> };
    };
    const names = (json.result?.tools ?? []).map((t) => t.name);
    expect(names).toContain("cari_perumahan");
    expect(names).toContain("detail_perumahan");
    expect(names).toContain("daftar_unit");
    expect(names).toContain("cek_stok");
    expect(names).toContain("info_pembayaran");
    expect(names).toContain("foto_perumahan");
    expect(names).toHaveLength(6);
  });

  it("menolak request MCP dengan HTTP 403 bila akun pemilik berstatus disabled atau pending", async () => {
    const keyDisabled = generateMcpApiKey();
    mockSelect.mockImplementationOnce(() => ({
      from: () => ({
        innerJoin: () => ({
          where: () => ({
            limit: async () => [
              {
                id: "conn-disabled",
                userId: "user-disabled",
                slug: "budi-nonaktif",
                keyHash: keyDisabled.keyHash,
                lastUsedAt: null,
                userEmail: "budi@sales.id",
                userApprovalStatus: "disabled",
              },
            ],
          }),
        }),
      }),
    }));

    const res = await mcpPost(
      new Request("http://localhost/api/mcp/budi-nonaktif", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          authorization: `Bearer ${keyDisabled.rawKey}`,
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      }),
      { params: Promise.resolve({ slug: "budi-nonaktif" }) }
    );
    expect(res.status).toBe(403);
  });

  it("info_pembayaran & foto_perumahan default thumbnail (w_600) dan hanya sertakan w_1200 bila ukuran='full'", async () => {
    let callIdx = 0;
    mockSelect.mockImplementation(() => {
      callIdx += 1;
      if (callIdx === 1) {
        return {
          from: () => ({
            where: () => ({
              limit: async () => [
                {
                  id: "22222222-2222-4222-8222-222222222222",
                  name: "Griya Asri",
                },
              ],
            }),
          }),
        };
      }
      if (callIdx === 2) {
        return {
          from: () => ({
            where: async () => [
              {
                id: "pay-1",
                unitListingId: null,
                method: "kpr",
                downPayment: "2000000",
                tenorMonths: 240,
                installmentEstimate: "1180000",
                notes: "Bebas BPHTB",
              },
            ],
          }),
        };
      }
      return {
        from: () => ({
          where: () => ({
            orderBy: async () => [
              {
                id: "p1",
                url: "https://res.cloudinary.com/demo/image/upload/v1/foto-1.webp",
                width: 1200,
                height: 750,
                sortOrder: 0,
                isCover: true,
              },
              {
                id: "p2",
                url: "https://res.cloudinary.com/demo/image/upload/v1/foto-2.webp",
                width: 1200,
                height: 750,
                sortOrder: 1,
                isCover: false,
              },
            ],
          }),
        }),
      };
    });

    const payRes = await executeInfoPembayaran({
      project_id: "22222222-2222-4222-8222-222222222222",
    });
    expect(payRes.ditemukan).toBe(true);
    expect(payRes.pembayaran[0]?.cakupan).toBe("seluruh_perumahan");

    const thumbRes = await executeFotoPerumahan({
      project_id: "22222222-2222-4222-8222-222222222222",
      jumlah: 1,
      ukuran: "thumbnail",
    });
    expect(thumbRes.ditemukan).toBe(true);
    expect(thumbRes.foto).toHaveLength(1);
    expect(thumbRes.foto[0]?.url).toContain("w_600,q_auto,f_auto");
    expect(thumbRes.foto[0]?.url).not.toContain("w_1200");

    const fullRes = await executeFotoPerumahan({
      project_id: "22222222-2222-4222-8222-222222222222",
      jumlah: 5,
      ukuran: "full",
    });
    expect(fullRes.foto).toHaveLength(2);
    expect(fullRes.foto[0]?.url).toContain("w_1200,q_auto,f_auto");
  });

  it("uji keamanan multi-jalur: 2 sales berbeda membaca data sama, key tertukar ditolak, pencabutan A tidak memutus B", async () => {
    const keyA = generateMcpApiKey();
    const keyB = generateMcpApiKey();

    let revokedA = false;

    const connectionsBySlug: Record<
      string,
      {
        id: string;
        userId: string;
        slug: string;
        keyHash: string;
        lastUsedAt: null;
        userEmail: string;
        userApprovalStatus: string;
      }
    > = {
      "sales-a": {
        id: "conn-a",
        userId: "user-a",
        slug: "sales-a",
        keyHash: keyA.keyHash,
        lastUsedAt: null,
        userEmail: "a@sales.id",
        userApprovalStatus: "approved",
      },
      "sales-b": {
        id: "conn-b",
        userId: "user-b",
        slug: "sales-b",
        keyHash: keyB.keyHash,
        lastUsedAt: null,
        userEmail: "b@sales.id",
        userApprovalStatus: "approved",
      },
    };

    let currentLookupSlug = "sales-a";
    mockSelect.mockImplementation(() => ({
      from: () => ({
        innerJoin: () => ({
          where: () => ({
            limit: async () => {
              if (currentLookupSlug === "sales-a" && revokedA) return [];
              const row = connectionsBySlug[currentLookupSlug];
              return row ? [row] : [];
            },
          }),
        }),
      }),
    }));
    mockUpdate.mockImplementation(() => ({
      set: () => ({
        where: async () => [],
      }),
    }));

    // 1. Key sales A ditolak di slug sales B (401)
    currentLookupSlug = "sales-b";
    const swappedAB = await mcpPost(
      new Request("http://localhost/api/mcp/sales-b", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          authorization: `Bearer ${keyA.rawKey}`,
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      }),
      { params: Promise.resolve({ slug: "sales-b" }) }
    );
    expect(swappedAB.status).toBe(401);

    // 2. Jalur A dan Jalur B masing-masing valid dan membaca 6 tool yang sama
    currentLookupSlug = "sales-a";
    const validA = await mcpPost(
      new Request("http://localhost/api/mcp/sales-a", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          authorization: `Bearer ${keyA.rawKey}`,
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }),
      }),
      { params: Promise.resolve({ slug: "sales-a" }) }
    );
    expect(validA.status).toBe(200);

    currentLookupSlug = "sales-b";
    const validB = await mcpPost(
      new Request("http://localhost/api/mcp/sales-b", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          authorization: `Bearer ${keyB.rawKey}`,
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 3, method: "tools/list" }),
      }),
      { params: Promise.resolve({ slug: "sales-b" }) }
    );
    expect(validB.status).toBe(200);

    // 3. Jalur A dicabut -> A ditolak 401, tetapi Jalur B tetap aktif 200
    revokedA = true;
    currentLookupSlug = "sales-a";
    const afterRevokeA = await mcpPost(
      new Request("http://localhost/api/mcp/sales-a", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          authorization: `Bearer ${keyA.rawKey}`,
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 4, method: "tools/list" }),
      }),
      { params: Promise.resolve({ slug: "sales-a" }) }
    );
    expect(afterRevokeA.status).toBe(401);

    currentLookupSlug = "sales-b";
    const stillActiveB = await mcpPost(
      new Request("http://localhost/api/mcp/sales-b", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          authorization: `Bearer ${keyB.rawKey}`,
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 5, method: "tools/list" }),
      }),
      { params: Promise.resolve({ slug: "sales-b" }) }
    );
    expect(stillActiveB.status).toBe(200);
    const jsonB = (await stillActiveB.json()) as {
      result?: { tools: Array<{ name: string; annotations?: { readOnlyHint?: boolean } }> };
    };
    const toolsB = jsonB.result?.tools ?? [];
    expect(toolsB).toHaveLength(6);
    expect(toolsB.every((t) => t.annotations?.readOnlyHint === true)).toBe(true);
  });

  it("daftar_unit dan cek_stok membaca stok terkini tanpa catatan internal dan memberi pesan tidak ditemukan", async () => {
    let callIdx = 0;
    mockSelect.mockImplementation(() => {
      callIdx += 1;
      if (callIdx === 1) {
        return {
          from: () => ({
            where: () => ({
              limit: async () => [
                {
                  id: "22222222-2222-4222-8222-222222222222",
                  name: "Griya Asri",
                  status: "active",
                },
              ],
            }),
          }),
        };
      }
      if (callIdx === 2) {
        return {
          from: () => ({
            where: () => ({
              orderBy: async () => [
                {
                  id: "33333333-3333-4333-8333-333333333333",
                  blockName: "Blok A",
                  typeName: "36/72",
                  buildingStatus: "siap_huni",
                  unitsTotal: 10,
                  unitsAvailable: 0,
                  price: "185000000",
                },
              ],
            }),
          }),
        };
      }
      return {
        from: () => ({
          innerJoin: () => ({
            where: () => ({
              limit: async () => [],
            }),
          }),
        }),
      };
    });

    const listRes = await executeDaftarUnit({
      project_id: "22222222-2222-4222-8222-222222222222",
      tipe: "36/72",
    });
    expect(listRes.ditemukan).toBe(true);
    expect(listRes.daftarUnit[0]?.status).toBe("terjual");
    expect(JSON.stringify(listRes)).not.toContain("notes");

    const missingStockRes = await executeCekStok({
      unit_listing_id: "99999999-9999-4999-8999-999999999999",
    });
    expect(missingStockRes.ditemukan).toBe(false);
    expect(missingStockRes.pesan).toContain("tidak ditemukan");
  });

  it("cari_perumahan mengembalikan pesan jelas bila kosong dan menyembunyikan kontak pribadi pada detail_perumahan", async () => {
    let callIdx = 0;
    mockSelect.mockImplementation(() => {
      callIdx += 1;
      if (callIdx === 1) {
        return {
          from: () => ({
            leftJoin: () => ({
              where: () => ({
                orderBy: async () => [],
              }),
            }),
          }),
        };
      }
      if (callIdx === 2) {
        return {
          from: () => ({
            leftJoin: () => ({
              where: () => ({
                limit: async () => [
                  {
                    id: "22222222-2222-4222-8222-222222222222",
                    name: "Griya Asri",
                    developerName: "PT Griya Nusantara",
                    area: "Cibinong",
                    address: "Jl. Raya",
                    mapsUrl: "https://maps.app.goo.gl/xyz",
                    housingType: "subsidi",
                    status: "active",
                    description: "Dekat stasiun",
                    coverPhotoId: null,
                  },
                ],
              }),
            }),
          }),
        };
      }
      if (callIdx === 3) {
        return {
          from: () => ({
            where: () => ({
              orderBy: async () => [
                {
                  id: "u1",
                  blockName: "Blok A",
                  typeName: "36/72",
                  buildingStatus: "siap_huni",
                  unitsTotal: 10,
                  unitsAvailable: 4,
                  price: "185000000",
                },
              ],
            }),
          }),
        };
      }
      if (callIdx === 4) {
        return {
          from: () => ({
            where: async () => [
              {
                unitListingId: null,
                method: "kpr",
                downPayment: "2000000",
                tenorMonths: 240,
                installmentEstimate: "1180000",
              },
            ],
          }),
        };
      }
      return {
        from: () => ({
          where: () => ({
            orderBy: async () => [
              {
                id: "p1",
                url: "https://res.cloudinary.com/demo/image/upload/v1/rumah.webp",
                isCover: true,
              },
            ],
          }),
        }),
      };
    });

    const emptySearch = await executeCariPerumahan({
      daerah: "TidakAda",
      status: "active",
      limit: 5,
    });
    expect(emptySearch.ditemukan).toBe(0);
    expect(emptySearch.pesan).toContain("tidak ditemukan");

    const detailRes = await executeDetailPerumahan({
      project_id: "22222222-2222-4222-8222-222222222222",
    });
    expect(detailRes.ditemukan).toBe(true);
    const serialized = JSON.stringify(detailRes);
    expect(serialized).not.toContain("contactName");
    expect(serialized).not.toContain("phone");
    expect(serialized).toContain("w_600,q_auto,f_auto");
  });
});

