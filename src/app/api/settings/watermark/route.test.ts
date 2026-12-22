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
  extractOwnedCloudinaryPublicId: (url: string | null | undefined, prefix: string) => {
    if (!url || !url.includes(prefix)) return null;
    const match = url.match(/(data-properti\/watermark\/[^.]+)/);
    return match ? match[1] : null;
  },
}));

import { GET, PATCH } from "./route";

const OLD_LOGO_URL =
  "https://res.cloudinary.com/demo/image/upload/v1/data-properti/watermark/old-logo.png";
const NEW_LOGO_URL =
  "https://res.cloudinary.com/demo/image/upload/v2/data-properti/watermark/new-logo.png";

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
                logoPublicId: "data-properti/watermark/old-logo",
                mode: "single",
              }),
            },
          ],
        }),
      }),
    });

    mockInsert.mockReturnValueOnce({
      values: () => ({
        onConflictDoUpdate: () => ({
          returning: async () => [{ id: "setting-wm-1" }],
        }),
      }),
    });

    mockDeleteCloudinaryAsset.mockResolvedValueOnce(true);

    const res = await PATCH(
      new Request("http://localhost/api/settings/watermark", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: true,
          logoUrl: NEW_LOGO_URL,
          logoPublicId: "data-properti/watermark/new-logo",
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
    expect(data.watermark.logoPublicId).toBe("data-properti/watermark/new-logo");
    expect(mockDeleteCloudinaryAsset).toHaveBeenCalledWith(
      "data-properti/watermark/old-logo"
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
      "data-properti/watermark/new-logo"
    );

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
});
