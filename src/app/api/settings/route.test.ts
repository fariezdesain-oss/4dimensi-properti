import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockRequireApiSession,
  mockSelect,
  mockInsert,
  mockLogActivity,
} = vi.hoisted(() => ({
  mockRequireApiSession: vi.fn(),
  mockSelect: vi.fn(),
  mockInsert: vi.fn(),
  mockLogActivity: vi.fn(),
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

import { GET, PATCH } from "./route";

describe("API Pengaturan Ambang Stok (T-039)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("menolak request tanpa sesi Better Auth dengan HTTP 401", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: null,
      errorResponse: NextResponse.json(
        { error: "Sesi tidak ditemukan. Silakan masuk terlebih dahulu." },
        { status: 401 }
      ),
    });

    const getRes = await GET(new Request("http://localhost/api/settings"));
    expect(getRes.status).toBe(401);

    const patchRes = await PATCH(
      new Request("http://localhost/api/settings", {
        method: "PATCH",
        body: JSON.stringify({ lowStockThreshold: 5 }),
      })
    );
    expect(patchRes.status).toBe(401);
  });

  it("memvalidasi dan menyimpan low_stock_threshold serta mencatat aktivitas", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-1", name: "Budi" } },
      errorResponse: null,
    });

    const badRes = await PATCH(
      new Request("http://localhost/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lowStockThreshold: 0 }),
      })
    );
    expect(badRes.status).toBe(400);

    mockInsert.mockReturnValueOnce({
      values: () => ({
        onConflictDoUpdate: () => ({
          returning: async () => [{ id: "setting-1" }],
        }),
      }),
    });
    mockSelect.mockReturnValueOnce({
      from: async () => [{ key: "low_stock_threshold", value: "5" }],
    });

    const okRes = await PATCH(
      new Request("http://localhost/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lowStockThreshold: 5 }),
      })
    );
    expect(okRes.status).toBe(200);
    const data = await okRes.json();
    expect(data.lowStockThreshold).toBe(5);
    expect(data.brochureFeatureEnabled).toBe(true);
    expect(okRes.headers.get("Cache-Control")).toContain("private");
    expect(okRes.headers.get("Vary")).toBe("Cookie");
    expect(mockLogActivity).toHaveBeenCalledTimes(1);
  });

  it("selalu mengembalikan brochureFeatureEnabled true untuk internal karena kontrol dipindah ke per-link", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-1", name: "Budi" } },
      errorResponse: null,
    });
    mockSelect.mockReturnValueOnce({
      from: async () => [
        { key: "brochure_feature_enabled:sales-1", value: "false" },
        { key: "brochure_feature_enabled:sales-2", value: "true" },
      ],
    });

    const res = await GET(new Request("http://localhost/api/settings"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("private");
    expect(res.headers.get("Vary")).toBe("Cookie");
    const data = await res.json();
    expect(data.brochureFeatureEnabled).toBe(true);
  });

  it("mengembalikan ringkasan watermark sesuai akun masing-masing dan mengabaikan key global lama", async () => {
    const birdLogo =
      "https://res.cloudinary.com/demo/image/upload/v1/data-properti/watermark/hash-sales-1/burung.png";
    mockRequireApiSession.mockResolvedValueOnce({
      session: { user: { id: "sales-1", name: "Budi" } },
      errorResponse: null,
    });
    mockSelect.mockReturnValueOnce({
      from: async () => [
        {
          key: "watermark_config",
          value: JSON.stringify({ enabled: true, mode: "tiling", logoUrl: birdLogo }),
        },
        {
          key: "watermark_config:sales-1",
          value: JSON.stringify({ enabled: true, mode: "tiling", logoUrl: birdLogo }),
        },
      ],
    });
    const resA = await GET(new Request("http://localhost/api/settings"));
    const dataA = await resA.json();
    expect(dataA.watermark.enabled).toBe(true);
    expect(dataA.watermark.mode).toBe("tiling");
    expect(dataA.watermark.logoUrl).toBe(birdLogo);

    mockRequireApiSession.mockResolvedValueOnce({
      session: { user: { id: "sales-2", name: "Siti" } },
      errorResponse: null,
    });
    mockSelect.mockReturnValueOnce({
      from: async () => [
        {
          key: "watermark_config",
          value: JSON.stringify({ enabled: true, mode: "tiling", logoUrl: birdLogo }),
        },
        {
          key: "watermark_config:sales-1",
          value: JSON.stringify({ enabled: true, mode: "tiling", logoUrl: birdLogo }),
        },
      ],
    });
    const resB = await GET(new Request("http://localhost/api/settings"));
    const dataB = await resB.json();
    expect(dataB.watermark.enabled).toBe(false);
    expect(dataB.watermark.mode).toBe("single");
    expect(dataB.watermark.logoUrl).toBe("/icons/logo-mark.png");
  });
});

