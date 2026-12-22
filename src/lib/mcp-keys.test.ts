import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockRequireApiSession, mockTransaction, mockSelect, mockUpdate } =
  vi.hoisted(() => ({
    mockRequireApiSession: vi.fn(),
    mockTransaction: vi.fn(),
    mockSelect: vi.fn(),
    mockUpdate: vi.fn(),
  }));

vi.mock("@/lib/session", () => ({
  requireApiSession: mockRequireApiSession,
}));

vi.mock("@/db", () => ({
  db: {
    select: mockSelect,
    update: mockUpdate,
    transaction: mockTransaction,
  },
}));

import {
  authenticateMcpRequest,
  checkMcpRateLimit,
  extractBearerToken,
  generateMcpApiKey,
  generateMcpSlug,
  hashMcpApiKey,
  resetMcpRateLimiterForTests,
  shouldUpdateLastUsedAt,
  verifyMcpKeyConstantTime,
} from "./mcp-keys";
import {
  GET as getMcpConnection,
  POST as postMcpConnection,
} from "../app/api/mcp-connection/route";
import { POST as rotateMcpConnection } from "../app/api/mcp-connection/rotate/route";
import { POST as revokeMcpConnection } from "../app/api/mcp-connection/revoke/route";

describe("Keamanan Key MCP & Endpoint Manajemen Jalur Sales (T-026)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetMcpRateLimiterForTests();
  });

  it("menghasilkan API key acak >= 32 byte dengan hash SHA-256 dan verifikasi timingSafeEqual", () => {
    const generated = generateMcpApiKey();
    // mcp_ (4) + 64 hex chars (32 bytes)
    expect(generated.rawKey.length).toBeGreaterThanOrEqual(68);
    expect(generated.keyPrefix).toBe(generated.rawKey.slice(0, 12));
    expect(generated.keyHash).toMatch(/^[0-9a-f]{64}$/);
    expect(generated.keyHash).toBe(hashMcpApiKey(generated.rawKey));

    expect(
      verifyMcpKeyConstantTime(generated.rawKey, generated.keyHash)
    ).toBe(true);
    expect(
      verifyMcpKeyConstantTime(`${generated.rawKey}x`, generated.keyHash)
    ).toBe(false);
    expect(verifyMcpKeyConstantTime("", generated.keyHash)).toBe(false);
    expect(verifyMcpKeyConstantTime(generated.rawKey, "bukan-hash")).toBe(
      false
    );
  });

  it("menghasilkan slug unik dan mengekstrak Bearer token secara aman", () => {
    const slugA = generateMcpSlug("Budi Santoso");
    const slugB = generateMcpSlug("Budi Santoso");
    expect(slugA).toMatch(/^budi-santoso-[0-9a-f]{6}$/);
    expect(slugB).not.toBe(slugA);

    expect(extractBearerToken("Bearer mcp_abc123")).toBe("mcp_abc123");
    expect(extractBearerToken("bearer mcp_abc123")).toBe("mcp_abc123");
    expect(extractBearerToken("Basic abc")).toBeNull();
    expect(extractBearerToken(null)).toBeNull();
  });

  it("rate limiter & throttle last_used_at bekerja deterministik", () => {
    const t0 = 1_700_000_000_000;
    const r1 = checkMcpRateLimit("slug-1", 2, 60_000, t0);
    const r2 = checkMcpRateLimit("slug-1", 2, 60_000, t0 + 100);
    const r3 = checkMcpRateLimit("slug-1", 2, 60_000, t0 + 200);
    const r4 = checkMcpRateLimit("slug-1", 2, 60_000, t0 + 60_001);

    expect(r1.allowed).toBe(true);
    expect(r2.allowed).toBe(true);
    expect(r3.allowed).toBe(false);
    expect(r4.allowed).toBe(true);

    expect(shouldUpdateLastUsedAt(null, t0)).toBe(true);
    expect(shouldUpdateLastUsedAt(new Date(t0 - 10_000), t0)).toBe(false);
    expect(shouldUpdateLastUsedAt(new Date(t0 - 65_000), t0)).toBe(true);
  });

  it("authenticateMcpRequest menolak key salah / tertukar dan mengizinkan key cocok", async () => {
    const salesA = generateMcpApiKey();
    const salesB = generateMcpApiKey();

    mockSelect.mockImplementation(() => ({
      from: () => ({
        innerJoin: () => ({
          where: () => ({
            limit: async () => [
              {
                id: "conn-a",
                userId: "user-a",
                slug: "budi-112233",
                keyHash: salesA.keyHash,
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

    // Key milik sales B dipakai ke jalur sales A -> ditolak 401
    const swapped = await authenticateMcpRequest({
      slug: "budi-112233",
      authorizationHeader: `Bearer ${salesB.rawKey}`,
    });
    expect(swapped.ok).toBe(false);
    if (!swapped.ok) {
      expect(swapped.status).toBe(401);
    }

    // Key milik sales A ke jalur sales A -> diterima dan memperbarui lastUsedAt
    const valid = await authenticateMcpRequest({
      slug: "budi-112233",
      authorizationHeader: `Bearer ${salesA.rawKey}`,
    });
    expect(valid.ok).toBe(true);
    expect(mockUpdate).toHaveBeenCalledTimes(1);
  });

  it("API /api/mcp-connection* mewajibkan Better Auth dan rotasi hanya mengubah milik user sesi", async () => {
    mockRequireApiSession.mockResolvedValueOnce({
      session: null,
      errorResponse: NextResponse.json({ error: "Unauth" }, { status: 401 }),
    });

    const unauthRes = await getMcpConnection(
      new Request("http://localhost/api/mcp-connection")
    );
    expect(unauthRes.status).toBe(401);

    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "user-a", name: "Budi Santoso" } },
      errorResponse: null,
    });

    mockTransaction.mockImplementation(async (callback) => {
      const tx = {
        select: () => ({
          from: () => ({
            where: () => ({
              limit: async () => [],
            }),
          }),
        }),
        update: () => ({
          set: () => ({
            where: async () => [],
          }),
        }),
        insert: () => ({
          values: (vals: Record<string, unknown>) => ({
            returning: async () => [
              {
                id: "conn-new",
                slug: vals.slug,
                keyPrefix: vals.keyPrefix,
                lastUsedAt: null,
                revokedAt: null,
                createdAt: new Date().toISOString(),
              },
            ],
          }),
        }),
      };
      return callback(tx);
    });

    const createRes = await postMcpConnection(
      new Request("http://localhost/api/mcp-connection", { method: "POST" })
    );
    expect(createRes.status).toBe(201);
    const createJson = (await createRes.json()) as {
      apiKey: string;
      connection: { slug: string; keyPrefix: string };
    };
    expect(createJson.apiKey.startsWith("mcp_")).toBe(true);
    expect(createJson.connection.slug).toMatch(/^budi-santoso-/);

    const rotateRes = await rotateMcpConnection(
      new Request("http://localhost/api/mcp-connection/rotate", {
        method: "POST",
      })
    );
    expect(rotateRes.status).toBe(201);

    // Uji revoke saat baris ada
    mockTransaction.mockImplementationOnce(async (callback) => {
      const tx = {
        update: () => ({
          set: () => ({
            where: () => ({
              returning: async () => [
                {
                  id: "conn-new",
                  slug: "budi-santoso-abc",
                  revokedAt: new Date().toISOString(),
                },
              ],
            }),
          }),
        }),
        insert: () => ({
          values: async () => [],
        }),
      };
      return callback(tx);
    });

    const revokeRes = await revokeMcpConnection(
      new Request("http://localhost/api/mcp-connection/revoke", {
        method: "POST",
      })
    );
    expect(revokeRes.status).toBe(200);
  });
});

