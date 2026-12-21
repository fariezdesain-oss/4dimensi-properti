import { beforeEach, describe, expect, it, vi } from "vitest";
import { createProjectSchema, updateProjectSchema } from "@/lib/validators";

const {
  mockRequireApiSession,
  mockListUserProjectShares,
  mockGetPublicProjectById,
  mockLogActivity,
  mockSelect,
  mockInsert,
} = vi.hoisted(() => ({
  mockRequireApiSession: vi.fn(),
  mockListUserProjectShares: vi.fn(),
  mockGetPublicProjectById: vi.fn(),
  mockLogActivity: vi.fn(),
  mockSelect: vi.fn(),
  mockInsert: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  requireApiSession: mockRequireApiSession,
}));

vi.mock("@/lib/activity", () => ({
  logActivity: mockLogActivity,
}));

vi.mock("@/lib/public-project", () => ({
  listUserProjectShares: mockListUserProjectShares,
  getPublicProjectById: mockGetPublicProjectById,
}));

vi.mock("@/db", () => ({
  db: {
    select: mockSelect,
    insert: mockInsert,
  },
}));

import { GET, POST, PUT } from "./route";
import { GET as getPublicProject } from "../../../public/project/[id]/route";

const PROJ_ID = "22222222-2222-4222-8222-222222222222";
const SHARE_A_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const SHARE_B_ID = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb";

describe("Manajemen Multi-Link Publik Detail Perumahan", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("GET mengembalikan daftar semua link milik akun beserta header private, no-store", async () => {
    mockRequireApiSession.mockResolvedValueOnce({
      session: { user: { id: "user-a", name: "Sales A" } },
      errorResponse: null,
    });
    mockListUserProjectShares.mockResolvedValueOnce({
      status: "ok",
      shares: [
        {
          shareId: SHARE_A_ID,
          label: "Promo IG",
          layoutId: "portal_modern",
          salesName: "Sales A",
          whatsappNumber: "081111111111",
          hideMaps: true,
          isActive: true,
          createdAt: "2026-12-21T01:00:00.000Z",
          updatedAt: "2026-12-21T01:00:00.000Z",
        },
        {
          shareId: SHARE_B_ID,
          label: "Survei Pak Budi",
          layoutId: "editorial_luxury",
          salesName: "Sales A",
          whatsappNumber: "081111111111",
          hideMaps: false,
          isActive: true,
          createdAt: "2026-12-21T01:10:00.000Z",
          updatedAt: "2026-12-21T01:10:00.000Z",
        },
      ],
      defaults: {
        layoutId: "zillow_premier",
        salesName: "Sales A",
        whatsappNumber: "081111111111",
        projectHideMaps: false,
        brochureId: null,
      },
    });

    const getA = await GET(
      new Request(`http://localhost/api/projects/${PROJ_ID}/public-share`),
      { params: Promise.resolve({ id: PROJ_ID }) }
    );
    expect(getA.status).toBe(200);
    expect(getA.headers.get("Cache-Control")).toBe(
      "private, no-store, must-revalidate"
    );
    expect(getA.headers.get("Vary")).toBe("Cookie");
    const body = await getA.json();
    expect(body.shares).toHaveLength(2);
    expect(body.shares[0].layoutId).toBe("portal_modern");
    expect(body.shares[1].layoutId).toBe("editorial_luxury");
    expect(body.defaults.layoutId).toBe("zillow_premier");
  });

  it("POST membuat link baru dengan UUID unik, default hideMaps true, tanpa mengubah link lain", async () => {
    mockRequireApiSession.mockResolvedValueOnce({
      session: { user: { id: "user-a", name: "Sales A" } },
      errorResponse: null,
    });
    mockListUserProjectShares.mockResolvedValueOnce({
      status: "ok",
      shares: [],
      defaults: {
        layoutId: "portal_modern",
        salesName: "Sales A",
        whatsappNumber: "083110396009",
        projectHideMaps: false,
        brochureId: null,
      },
    });

    let inserted: Record<string, unknown> | null = null;
    const now = new Date("2026-12-21T04:00:00.000Z");
    mockInsert.mockImplementationOnce(() => ({
      values: (vals: Record<string, unknown>) => {
        inserted = vals;
        return {
          returning: async () => [
            {
              id: SHARE_A_ID,
              label: vals.label,
              isActive: vals.isActive,
              layoutId: vals.layoutId,
              salesName: vals.salesName,
              whatsappNumber: vals.whatsappNumber,
              hideMaps: vals.hideMaps,
              createdAt: now,
              updatedAt: now,
            },
          ],
        };
      },
    }));

    const res = await POST(
      new Request(`http://localhost/api/projects/${PROJ_ID}/public-share`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          label: "Link Promo Umum",
          layoutId: "zillow_premier",
        }),
      }),
      { params: Promise.resolve({ id: PROJ_ID }) }
    );

    expect(res.status).toBe(201);
    expect(inserted).toMatchObject({
      projectId: PROJ_ID,
      ownerId: "user-a",
      label: "Link Promo Umum",
      layoutId: "zillow_premier",
      salesName: "Sales A",
      whatsappNumber: "083110396009",
      hideMaps: true,
      isActive: true,
    });
    const json = await res.json();
    expect(json.share.shareId).toBe(SHARE_A_ID);
    expect(json.share.hideMaps).toBe(true);
    expect(mockLogActivity).toHaveBeenCalledTimes(1);
  });

  it("PUT menyimpan preferensi gaya internal di userProjectLayoutPreferences tanpa memengaruhi link publik", async () => {
    mockRequireApiSession.mockResolvedValueOnce({
      session: { user: { id: "user-a", name: "Sales A" } },
      errorResponse: null,
    });
    mockSelect.mockImplementationOnce(() => ({
      from: () => ({
        where: () => ({
          limit: async () => [{ id: PROJ_ID, hideMaps: false }],
        }),
      }),
    }));

    let upsertValues: Record<string, unknown> | null = null;
    mockInsert.mockImplementationOnce(() => ({
      values: (vals: Record<string, unknown>) => {
        upsertValues = vals;
        return {
          onConflictDoUpdate: async () => [],
        };
      },
    }));

    const res = await PUT(
      new Request(`http://localhost/api/projects/${PROJ_ID}/public-share`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ layoutId: "warm_tropical" }),
      }),
      { params: Promise.resolve({ id: PROJ_ID }) }
    );
    expect(res.status).toBe(200);
    expect(upsertValues).toEqual({
      projectId: PROJ_ID,
      ownerId: "user-a",
      layoutId: "warm_tropical",
    });
    const json = await res.json();
    expect(json.preference.layoutId).toBe("warm_tropical");
  });

  it("GET /api/public/project/[id] mengembalikan 404 saat tautan sedang dinonaktifkan", async () => {
    mockGetPublicProjectById.mockResolvedValueOnce({ status: "inactive" });

    const res = await getPublicProject(
      new Request(`http://localhost/api/public/project/${SHARE_A_ID}`),
      { params: Promise.resolve({ id: SHARE_A_ID }) }
    );
    expect(res.status).toBe(404);
    const json = await res.json();
    expect(json.error).toContain("dinonaktifkan");
  });

  it("GET /api/public/project/[id] menyertakan layoutId, siteplanUrl, Cache-Control no-store, dan menyembunyikan data sensitif", async () => {
    mockGetPublicProjectById.mockResolvedValueOnce({
      status: "ok",
      project: {
        id: PROJ_ID,
        shareId: SHARE_A_ID,
        layoutId: "architectural_bento",
        brochureId: null,
        name: "Griya Asri",
        developerName: "PT Asri",
        area: "Magelang",
        address: "Jl. Melati",
        mapsUrl: null,
        housingType: "komersil",
        status: "active",
        description: "Hunian nyaman",
        coverUrl: null,
        coverFullUrl: null,
        siteplanUrl: "https://res.cloudinary.com/demo/image/upload/v1/siteplan.webp",
        siteplanThumbnailUrl:
          "https://res.cloudinary.com/demo/image/upload/w_600/siteplan.webp",
        photos: [],
        units: [],
        payments: [],
        salesContact: {
          salesName: "Sales A",
          whatsappNumber: "081111111111",
        },
      },
    });

    const res = await getPublicProject(
      new Request(`http://localhost/api/public/project/${SHARE_A_ID}`),
      { params: Promise.resolve({ id: SHARE_A_ID }) }
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store, must-revalidate");
    const json = (await res.json()) as { project: Record<string, unknown> };
    expect(json.project.shareId).toBe(SHARE_A_ID);
    expect(json.project.layoutId).toBe("architectural_bento");
    expect(json.project.siteplanUrl).toContain("siteplan.webp");
    expect(json.project).not.toHaveProperty("updatedByName");
    expect(json.project).not.toHaveProperty("developerPhone");

    const parsedCreate = createProjectSchema.safeParse({
      name: "Perum Harmoni",
      area: "Sleman",
      housingType: "komersil",
      siteplan: {
        cloudinaryPublicId: "data-properti/siteplans/sp-1",
        url: "https://res.cloudinary.com/demo/image/upload/v1/sp-1.webp",
      },
    });
    expect(parsedCreate.success).toBe(true);

    const parsedRemove = updateProjectSchema.safeParse({
      removeSiteplan: true,
    });
    expect(parsedRemove.success).toBe(true);
  });
});
