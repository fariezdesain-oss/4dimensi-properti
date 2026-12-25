import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockRequireApiSession,
  mockSelect,
  mockInsert,
  mockLogActivity,
  mockDeleteCloudinaryAsset,
} = vi.hoisted(() => ({
  mockRequireApiSession: vi.fn(),
  mockSelect: vi.fn(),
  mockInsert: vi.fn(),
  mockLogActivity: vi.fn(),
  mockDeleteCloudinaryAsset: vi.fn(),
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

vi.mock("@/lib/cloudinary", () => ({
  deleteCloudinaryAsset: mockDeleteCloudinaryAsset,
  getUserWatermarkCloudinaryFolder: (userId: string) =>
    `data-properti/watermark/hash-${userId}`,
  extractOwnedCloudinaryPublicId: (url: string | null | undefined, prefix: string) => {
    if (!url || !url.includes(prefix)) return null;
    const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = url.match(new RegExp(`(${escaped}/[^.]+)`));
    return match ? match[1] : null;
  },
}));

import { GET, PATCH } from "./route";

const OLD_LOGO_URL =
  "https://res.cloudinary.com/demo/image/upload/v1/data-properti/watermark/hash-sales-1/old-logo.png";
const NEW_LOGO_URL =
  "https://res.cloudinary.com/demo/image/upload/v2/data-properti/watermark/hash-sales-1/new-logo.png";
const OTHER_USER_LOGO_URL =
  "https://res.cloudinary.com/demo/image/upload/v2/data-properti/watermark/hash-sales-b/burung.png";

describe("API Pengaturan Watermark", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("menolak request tanpa sesi dengan HTTP 401", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: null,
      errorResponse: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    });

    const getRes = await GET(new Request("http://localhost/api/settings/watermark"));
    expect(getRes.status).toBe(401);

    const patchRes = await PATCH(
      new Request("http://localhost/api/settings/watermark", {
        method: "PATCH",
        body: JSON.stringify({ enabled: false }),
      })
    );
    expect(patchRes.status).toBe(401);
  });

  it("mengizinkan aktivasi watermark dengan logoUrl null menggunakan logo emas default", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-1", name: "Budi" } },
      errorResponse: null,
    });

    mockSelect.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: async () => [],
        }),
      }),
    });

    mockInsert.mockReturnValueOnce({
      values: () => ({
        onConflictDoUpdate: () => ({
          returning: async () => [{ id: "setting-wm-default" }],
        }),
      }),
    });

    const res = await PATCH(
      new Request("http://localhost/api/settings/watermark", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: true,
          logoUrl: null,
          mode: "single",
        }),
      })
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.watermark.enabled).toBe(true);
    expect(data.watermark.logoUrl).toBeNull();
    expect(mockLogActivity).toHaveBeenCalledTimes(1);
  });

  it("menyimpan konfigurasi baru, menghapus logo lama Cloudinary, dan mencatat aktivitas", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-1", name: "Budi" } },
      errorResponse: null,
    });

    mockSelect.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: async () => [
            {
              value: JSON.stringify({
                enabled: true,
                logoUrl: OLD_LOGO_URL,
                logoPublicId: "data-properti/watermark/hash-sales-1/old-logo",
                mode: "single",
              }),
            },
          ],
        }),
      }),
    });

    const capturedKeys: string[] = [];
    mockInsert.mockReturnValueOnce({
      values: (vals: { key: string; value: string }) => {
        capturedKeys.push(vals.key);
        return {
          onConflictDoUpdate: () => ({
            returning: async () => [{ id: "setting-wm-1" }],
          }),
        };
      },
    });

    mockDeleteCloudinaryAsset.mockResolvedValueOnce(true);

    const res = await PATCH(
      new Request("http://localhost/api/settings/watermark", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: true,
          logoUrl: NEW_LOGO_URL,
          logoPublicId: "data-properti/watermark/hash-sales-1/new-logo",
          mode: "tiling",
          opacity: 0.42,
          scale: 0.22,
          tileAngle: -30,
          tileSpacing: 1.6,
          antiTamperBlend: true,
          securityWeave: false,
        }),
      })
    );

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.watermark.mode).toBe("tiling");
    expect(data.watermark.logoPublicId).toBe(
      "data-properti/watermark/hash-sales-1/new-logo"
    );
    expect(capturedKeys).toEqual(["watermark_config:sales-1"]);
    expect(mockDeleteCloudinaryAsset).toHaveBeenCalledWith(
      "data-properti/watermark/hash-sales-1/old-logo"
    );
    expect(mockLogActivity).toHaveBeenCalledTimes(1);
  });

  it("mengabaikan logoPublicId palsu dari klien dan menolak logoUrl di luar folder watermark", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-1", name: "Budi" } },
      errorResponse: null,
    });

    mockSelect.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: async () => [],
        }),
      }),
    });

    mockInsert.mockReturnValueOnce({
      values: () => ({
        onConflictDoUpdate: () => ({
          returning: async () => [{ id: "setting-wm-safe" }],
        }),
      }),
    });

    const spoofRes = await PATCH(
      new Request("http://localhost/api/settings/watermark", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: true,
          logoUrl: NEW_LOGO_URL,
          logoPublicId: "data-properti/profil/korban/avatar",
          mode: "single",
        }),
      })
    );
    expect(spoofRes.status).toBe(200);
    const spoofData = await spoofRes.json();
    expect(spoofData.watermark.logoPublicId).toBe(
      "data-properti/watermark/hash-sales-1/new-logo"
    );

    mockSelect.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: async () => [],
        }),
      }),
    });

    const otherUserRes = await PATCH(
      new Request("http://localhost/api/settings/watermark", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: true,
          logoUrl: OTHER_USER_LOGO_URL,
          mode: "single",
        }),
      })
    );
    expect(otherUserRes.status).toBe(400);

    mockSelect.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: async () => [],
        }),
      }),
    });

    const badUrlRes = await PATCH(
      new Request("http://localhost/api/settings/watermark", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: true,
          logoUrl:
            "https://res.cloudinary.com/demo/image/upload/v1/data-properti/covers/not-watermark.png",
          mode: "single",
        }),
      })
    );
    expect(badUrlRes.status).toBe(400);
  });

  it("mengisolasi konfigurasi watermark per akun (Akun A simpan logo burung tidak mengubah Akun B)", async () => {
    const store = new Map<string, string>();
    const birdLogoUrl =
      "https://res.cloudinary.com/demo/image/upload/v3/data-properti/watermark/hash-sales-a/burung.png";

    mockInsert.mockImplementation(() => ({
      values: (vals: { key: string; value: string }) => {
        store.set(vals.key, vals.value);
        return {
          onConflictDoUpdate: () => ({
            returning: async () => [{ id: `row-${vals.key}` }],
          }),
        };
      },
    }));

    // Akun A menyimpan logo burung
    mockRequireApiSession.mockResolvedValueOnce({
      session: { user: { id: "sales-a", name: "Andi" } },
      errorResponse: null,
    });
    mockSelect.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: async () => [],
        }),
      }),
    });
    const saveResA = await PATCH(
      new Request("http://localhost/api/settings/watermark", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: true,
          logoUrl: birdLogoUrl,
          mode: "tiling",
        }),
      })
    );
    expect(saveResA.status).toBe(200);
    expect(store.has("watermark_config:sales-a")).toBe(true);
    expect(store.has("watermark_config:sales-b")).toBe(false);

    // Akun B membaca watermark miliknya -> tetap default bersih (Nonaktif + logoUrl null)
    mockRequireApiSession.mockResolvedValueOnce({
      session: { user: { id: "sales-b", name: "Bela" } },
      errorResponse: null,
    });
    mockSelect.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: async () =>
            store.has("watermark_config:sales-b")
              ? [{ value: store.get("watermark_config:sales-b") }]
              : [],
        }),
      }),
    });
    const getResB = await GET(
      new Request("http://localhost/api/settings/watermark")
    );
    expect(getResB.status).toBe(200);
    const dataB = await getResB.json();
    expect(dataB.watermark.enabled).toBe(false);
    expect(dataB.watermark.logoUrl).toBeNull();
  });
});
