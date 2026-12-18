import { beforeEach, describe, expect, it, vi } from "vitest";
import { createProjectSchema, updateProjectSchema } from "@/lib/validators";

const {
  mockRequireApiSession,
  mockGetUserProjectShareDraft,
  mockGetPublicProjectById,
  mockSelect,
  mockInsert,
} = vi.hoisted(() => ({
  mockRequireApiSession: vi.fn(),
  mockGetUserProjectShareDraft: vi.fn(),
  mockGetPublicProjectById: vi.fn(),
  mockSelect: vi.fn(),
  mockInsert: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  requireApiSession: mockRequireApiSession,
}));

vi.mock("@/lib/public-project", () => ({
  getUserProjectShareDraft: mockGetUserProjectShareDraft,
  getPublicProjectById: mockGetPublicProjectById,
}));

vi.mock("@/db", () => ({
  db: {
    select: mockSelect,
    insert: mockInsert,
  },
}));

import { GET, PUT } from "./route";
import { GET as getPublicProject } from "../../../public/project/[id]/route";

const PROJ_ID = "22222222-2222-4222-8222-222222222222";
const SHARE_A_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const SHARE_B_ID = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb";

describe("Tampilan Publik Detail Perumahan Per Akun (6 Gaya + Siteplan)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("GET & PUT /api/projects/[id]/public-share mengisolasi shareId, layoutId (6 gaya), dan kontak WA antar akun", async () => {
    mockRequireApiSession.mockResolvedValueOnce({
      session: { user: { id: "user-a", name: "Sales A" } },
      errorResponse: null,
    });
    mockGetUserProjectShareDraft.mockResolvedValueOnce({
      status: "ok",
      share: {
        shareId: SHARE_A_ID,
        layoutId: "zillow_premier",
        salesName: "Sales A",
        whatsappNumber: "081111111111",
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
    expect(mockGetUserProjectShareDraft).toHaveBeenCalledWith(
      PROJ_ID,
      "user-a",
      "Sales A"
    );

    const savedByOwner: Array<{
      ownerId: string;
      shareId: string;
      layoutId: string;
      wa: string | null;
    }> = [];

    mockSelect.mockImplementation((fields?: Record<string, unknown>) => ({
      from: () => ({
        where: () => ({
          limit: async () => {
            if (fields && "layoutId" in fields) {
              return [];
            }
            if (fields && Object.keys(fields).length === 1 && "id" in fields) {
              return [{ id: PROJ_ID }];
            }
            return [{ id: PROJ_ID }];
          },
        }),
      }),
    }));

    mockInsert.mockImplementation(() => ({
      values: (vals: {
        ownerId: string;
        layoutId: string;
        salesName: string | null;
        whatsappNumber: string | null;
      }) => ({
        onConflictDoUpdate: () => ({
          returning: async () => {
            const id = vals.ownerId === "user-a" ? SHARE_A_ID : SHARE_B_ID;
            savedByOwner.push({
              ownerId: vals.ownerId,
              shareId: id,
              layoutId: vals.layoutId,
              wa: vals.whatsappNumber,
            });
            return [
              {
                id,
                layoutId: vals.layoutId,
                salesName: vals.salesName,
                whatsappNumber: vals.whatsappNumber,
              },
            ];
          },
        }),
      }),
    }));

    mockRequireApiSession.mockResolvedValueOnce({
      session: { user: { id: "user-a", name: "Sales A" } },
      errorResponse: null,
    });
    const putA = await PUT(
      new Request(`http://localhost/api/projects/${PROJ_ID}/public-share`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          layoutId: "zillow_premier",
          salesName: "Sales A",
          whatsappNumber: "081111111111",
        }),
      }),
      { params: Promise.resolve({ id: PROJ_ID }) }
    );
    expect(putA.status).toBe(200);
    expect(putA.headers.get("Cache-Control")).toBe(
      "private, no-store, must-revalidate"
    );
    expect(putA.headers.get("Vary")).toBe("Cookie");
    const jsonPutA = (await putA.json()) as {
      share: { shareId: string; layoutId: string; whatsappNumber: string };
      currentUserName: string | null;
    };
    expect(jsonPutA.share.shareId).toBe(SHARE_A_ID);
    expect(jsonPutA.share.layoutId).toBe("zillow_premier");
    expect(jsonPutA.currentUserName).toBe("Sales A");

    mockRequireApiSession.mockResolvedValueOnce({
      session: { user: { id: "user-b", name: "Sales B" } },
      errorResponse: null,
    });
    const putB = await PUT(
      new Request(`http://localhost/api/projects/${PROJ_ID}/public-share`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          layoutId: "warm_tropical",
          salesName: "Sales B",
          whatsappNumber: "082222222222",
        }),
      }),
      { params: Promise.resolve({ id: PROJ_ID }) }
    );
    expect(putB.status).toBe(200);
    const jsonPutB = (await putB.json()) as {
      share: { shareId: string; layoutId: string; whatsappNumber: string };
    };
    expect(jsonPutB.share.shareId).toBe(SHARE_B_ID);
    expect(jsonPutB.share.layoutId).toBe("warm_tropical");

    expect(savedByOwner).toEqual([
      {
        ownerId: "user-a",
        shareId: SHARE_A_ID,
        layoutId: "zillow_premier",
        wa: "081111111111",
      },
      {
        ownerId: "user-b",
        shareId: SHARE_B_ID,
        layoutId: "warm_tropical",
        wa: "082222222222",
      },
    ]);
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

  it("PUT hanya dengan layoutId saat share baru mewarisi kontak WA dan nama sales terakhir milik akun", async () => {
    mockRequireApiSession.mockResolvedValueOnce({
      session: { user: { id: "user-c", name: "Sales C" } },
      errorResponse: null,
    });

    mockSelect.mockImplementation((fields?: Record<string, unknown>) => ({
      from: () => ({
        where: () => ({
          limit: async () => {
            if (fields && "layoutId" in fields) {
              return [];
            }
            return [{ id: PROJ_ID }];
          },
        }),
      }),
    }));

    mockGetUserProjectShareDraft.mockResolvedValueOnce({
      status: "ok",
      share: {
        shareId: null,
        layoutId: "portal_modern",
        salesName: "Sales C Verified",
        whatsappNumber: "085612345678",
        brochureId: null,
      },
    });

    let insertedValues: Record<string, unknown> | null = null;
    mockInsert.mockImplementation(() => ({
      values: (vals: Record<string, unknown>) => {
        insertedValues = vals;
        return {
          onConflictDoUpdate: () => ({
            returning: async () => [
              {
                id: SHARE_A_ID,
                layoutId: vals.layoutId,
                salesName: vals.salesName,
                whatsappNumber: vals.whatsappNumber,
              },
            ],
          }),
        };
      },
    }));

    const res = await PUT(
      new Request(`http://localhost/api/projects/${PROJ_ID}/public-share`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ layoutId: "editorial_luxury" }),
      }),
      { params: Promise.resolve({ id: PROJ_ID }) }
    );

    expect(res.status).toBe(200);
    expect(mockGetUserProjectShareDraft).toHaveBeenCalledWith(
      PROJ_ID,
      "user-c",
      "Sales C"
    );
    expect(insertedValues).toMatchObject({
      ownerId: "user-c",
      layoutId: "editorial_luxury",
      salesName: "Sales C Verified",
      whatsappNumber: "085612345678",
    });
  });

  it("Akun A bebas berganti gaya (Gaya A -> Gaya E) dengan mengabaikan ownerId palsu tanpa memengaruhi Gaya C milik Akun B", async () => {
    const store = new Map<
      string,
      {
        id: string;
        projectId: string;
        ownerId: string;
        layoutId: string;
        salesName: string | null;
        whatsappNumber: string | null;
      }
    >([
      [
        "user-a",
        {
          id: SHARE_A_ID,
          projectId: PROJ_ID,
          ownerId: "user-a",
          layoutId: "portal_modern",
          salesName: "Sales A",
          whatsappNumber: "081111111111",
        },
      ],
      [
        "user-b",
        {
          id: SHARE_B_ID,
          projectId: PROJ_ID,
          ownerId: "user-b",
          layoutId: "compact_split",
          salesName: "Sales B",
          whatsappNumber: "082222222222",
        },
      ],
    ]);

    let activeOwner = "user-a";
    mockSelect.mockImplementation((fields?: Record<string, unknown>) => ({
      from: () => ({
        where: () => ({
          limit: async () => {
            if (fields && "layoutId" in fields) {
              const row = store.get(activeOwner);
              return row ? [row] : [];
            }
            if (fields && "id" in fields && Object.keys(fields).length === 1) {
              return [{ id: PROJ_ID }];
            }
            return [{ id: PROJ_ID }];
          },
        }),
      }),
    }));

    mockInsert.mockImplementation(() => ({
      values: (vals: {
        projectId: string;
        ownerId: string;
        layoutId: string;
        salesName: string | null;
        whatsappNumber: string | null;
      }) => ({
        onConflictDoUpdate: () => ({
          returning: async () => {
            const shareId = vals.ownerId === "user-a" ? SHARE_A_ID : SHARE_B_ID;
            const nextRow = {
              id: shareId,
              projectId: vals.projectId,
              ownerId: vals.ownerId,
              layoutId: vals.layoutId,
              salesName: vals.salesName,
              whatsappNumber: vals.whatsappNumber,
            };
            store.set(vals.ownerId, nextRow);
            return [nextRow];
          },
        }),
      }),
    }));

    activeOwner = "user-a";
    mockRequireApiSession.mockResolvedValueOnce({
      session: { user: { id: "user-a", name: "Sales A" } },
      errorResponse: null,
    });
    const resChangeA = await PUT(
      new Request(`http://localhost/api/projects/${PROJ_ID}/public-share`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ownerId: "user-b",
          layoutId: "zillow_premier",
        }),
      }),
      { params: Promise.resolve({ id: PROJ_ID }) }
    );
    expect(resChangeA.status).toBe(200);

    expect(store.get("user-a")?.layoutId).toBe("zillow_premier");
    expect(store.get("user-b")?.layoutId).toBe("compact_split");
    expect(store.get("user-b")?.id).toBe(SHARE_B_ID);
  });
});
