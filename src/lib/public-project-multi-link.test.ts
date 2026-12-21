import { beforeEach, describe, expect, it, vi } from "vitest";
import { projects, publicProjectShares } from "@/db/schema";

const {
  mockSelect,
  mockUpdate,
  mockDelete,
  mockRequireApiSession,
  mockLogActivity,
} = vi.hoisted(() => ({
  mockSelect: vi.fn(),
  mockUpdate: vi.fn(),
  mockDelete: vi.fn(),
  mockRequireApiSession: vi.fn(),
  mockLogActivity: vi.fn(),
}));

vi.mock("@/db", () => ({
  db: {
    select: mockSelect,
    update: mockUpdate,
    delete: mockDelete,
  },
}));

vi.mock("@/lib/session", () => ({
  requireApiSession: mockRequireApiSession,
}));

vi.mock("@/lib/activity", () => ({
  logActivity: mockLogActivity,
}));

vi.mock("@/lib/unit-assets-db", () => ({
  loadUnitAssetsMapForProject: vi.fn(async () => new Map()),
}));

import { getPublicProjectById } from "@/lib/public-project";
import {
  DELETE as deleteProjectShare,
  PATCH as patchProjectShare,
} from "@/app/api/projects/[id]/public-share/[shareId]/route";
import { GET as getMapsAccess } from "@/app/api/public/project/[id]/maps-access/route";

const PROJ_ID = "22222222-2222-4222-8222-222222222222";
const SHARE_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";

describe("Multi-Link Publik Detail Perumahan (isActive, Maps, Rename, Delete)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "user-1", name: "Fariz" } },
      errorResponse: null,
    });
  });

  it("getPublicProjectById mengembalikan inactive saat shareRow.isActive === false tanpa fallback ke proyek", async () => {
    mockSelect.mockImplementationOnce(() => ({
      from: (table: unknown) => {
        if (table === publicProjectShares) {
          return {
            where: () => ({
              limit: async () => [
                {
                  id: SHARE_ID,
                  projectId: PROJ_ID,
                  ownerId: "user-1",
                  isActive: false,
                  layoutId: "editorial_luxury",
                  salesName: "Fariz",
                  whatsappNumber: "083110396009",
                  hideMaps: false,
                },
              ],
            }),
          };
        }
        return {
          where: () => ({
            limit: async () => [],
          }),
        };
      },
    }));

    const result = await getPublicProjectById(SHARE_ID);
    expect(result).toEqual({ status: "inactive" });
  });

  it("getPublicProjectById menolak raw projectId (tanpa shareRow) dengan status not_found", async () => {
    mockSelect.mockImplementationOnce(() => ({
      from: () => ({
        where: () => ({
          limit: async () => [],
        }),
      }),
    }));

    const result = await getPublicProjectById(PROJ_ID);
    expect(result).toEqual({ status: "not_found" });
  });

  it("PATCH menonaktifkan sementara 1 link (isActive: false) dan mencatat activity log", async () => {
    const now = new Date("2026-12-21T04:15:00.000Z");
    let capturedSet: Record<string, unknown> | null = null;
    mockUpdate.mockReturnValueOnce({
      set: (values: Record<string, unknown>) => {
        capturedSet = values;
        return {
          where: () => ({
            returning: async () => [
              {
                id: SHARE_ID,
                label: "Survei Pak Budi",
                isActive: false,
                layoutId: "warm_tropical",
                salesName: "Fariz",
                whatsappNumber: "083110396009",
                hideMaps: false,
                createdAt: now,
                updatedAt: now,
              },
            ],
          }),
        };
      },
    });

    const res = await patchProjectShare(
      new Request(
        `http://localhost/api/projects/${PROJ_ID}/public-share/${SHARE_ID}`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ isActive: false }),
        }
      ),
      { params: Promise.resolve({ id: PROJ_ID, shareId: SHARE_ID }) }
    );
    expect(res.status).toBe(200);
    expect(capturedSet).toMatchObject({ isActive: false });
    const body = await res.json();
    expect(body.share.isActive).toBe(false);
    expect(body.share.hideMaps).toBe(false);
    expect(mockLogActivity).toHaveBeenCalledTimes(1);
  });

  it("PATCH & DELETE mengembalikan 404 jika link bukan milik akun aktif", async () => {
    mockUpdate.mockReturnValueOnce({
      set: () => ({
        where: () => ({
          returning: async () => [],
        }),
      }),
    });
    const patchRes = await patchProjectShare(
      new Request(
        `http://localhost/api/projects/${PROJ_ID}/public-share/${SHARE_ID}`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ label: "Coba Ubah" }),
        }
      ),
      { params: Promise.resolve({ id: PROJ_ID, shareId: SHARE_ID }) }
    );
    expect(patchRes.status).toBe(404);

    mockDelete.mockReturnValueOnce({
      where: () => ({
        returning: async () => [],
      }),
    });
    const delRes = await deleteProjectShare(
      new Request(
        `http://localhost/api/projects/${PROJ_ID}/public-share/${SHARE_ID}`,
        { method: "DELETE" }
      ),
      { params: Promise.resolve({ id: PROJ_ID, shareId: SHARE_ID }) }
    );
    expect(delRes.status).toBe(404);
    expect(mockLogActivity).not.toHaveBeenCalled();
  });

  it("DELETE menghapus link milik pemilik akun dan mengembalikan ok: true", async () => {
    mockDelete.mockReturnValueOnce({
      where: () => ({
        returning: async () => [{ id: SHARE_ID, label: "Survei Pak Budi" }],
      }),
    });
    const delRes = await deleteProjectShare(
      new Request(
        `http://localhost/api/projects/${PROJ_ID}/public-share/${SHARE_ID}`,
        { method: "DELETE" }
      ),
      { params: Promise.resolve({ id: PROJ_ID, shareId: SHARE_ID }) }
    );
    expect(delRes.status).toBe(200);
    const body = await delRes.json();
    expect(body).toEqual({ ok: true, deletedId: SHARE_ID });
    expect(mockLogActivity).toHaveBeenCalledTimes(1);
  });
});

describe("GET /api/public/project/[id]/maps-access (live check tanpa refresh)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function mockMapsAccessQueries(params: {
    shareHideMaps: boolean | null;
    projectHideMaps: boolean;
    mapsUrl?: string | null;
  }) {
    mockSelect.mockImplementation(() => ({
      from: (table: unknown) => {
        if (table === publicProjectShares) {
          return {
            where: () => ({
              limit: async () => [
                {
                  projectId: PROJ_ID,
                  hideMaps: params.shareHideMaps,
                  isActive: true,
                },
              ],
            }),
          };
        }
        if (table === projects) {
          return {
            where: () => ({
              limit: async () => [
                {
                  id: PROJ_ID,
                  mapsUrl:
                    params.mapsUrl === undefined
                      ? "https://maps.app.goo.gl/live-test"
                      : params.mapsUrl,
                  hideMaps: params.projectHideMaps,
                },
              ],
            }),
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

  it("mengizinkan akses Maps secara langsung saat hideMaps bernilai false", async () => {
    mockMapsAccessQueries({ shareHideMaps: false, projectHideMaps: true });
    const res = await getMapsAccess(
      new Request(`http://localhost/api/public/project/${SHARE_ID}/maps-access`),
      { params: Promise.resolve({ id: SHARE_ID }) }
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const body = await res.json();
    expect(body).toEqual({
      allowed: true,
      mapsUrl: "https://maps.app.goo.gl/live-test",
      mapsHidden: false,
    });
  });

  it("langsung memblokir akses Maps saat sales menekan Tutup Maps (hideMaps: true) tanpa refresh klien", async () => {
    mockMapsAccessQueries({ shareHideMaps: true, projectHideMaps: false });
    const res = await getMapsAccess(
      new Request(`http://localhost/api/public/project/${SHARE_ID}/maps-access`),
      { params: Promise.resolve({ id: SHARE_ID }) }
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const body = await res.json();
    expect(body).toEqual({
      allowed: false,
      mapsUrl: null,
      mapsHidden: true,
    });
  });

  it("selalu memblokir akses Maps jika berasal dari katalog publik (?fromCatalog)", async () => {
    mockMapsAccessQueries({ shareHideMaps: false, projectHideMaps: false });
    const res = await getMapsAccess(
      new Request(
        `http://localhost/api/public/project/${SHARE_ID}/maps-access?fromCatalog=11111111-1111-4111-8111-111111111111`
      ),
      { params: Promise.resolve({ id: SHARE_ID }) }
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      allowed: false,
      mapsUrl: null,
      mapsHidden: true,
    });
  });

  it("menolak raw projectId (tanpa shareRow) dengan HTTP 404", async () => {
    mockSelect.mockImplementationOnce(() => ({
      from: () => ({
        where: () => ({
          limit: async () => [],
        }),
      }),
    }));

    const res = await getMapsAccess(
      new Request(`http://localhost/api/public/project/${PROJ_ID}/maps-access`),
      { params: Promise.resolve({ id: PROJ_ID }) }
    );
    expect(res.status).toBe(404);
  });
});
