import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { projectBrochures, projects } from "@/db/schema";
import { buildDefaultBrochureState } from "@/lib/brochure/schema";
import { hashOwnerFolderSegment } from "@/lib/cloudinary";

const {
  mockRequireApiSession,
  mockGetUserProjectBrochure,
  mockIsUserBrochureFeatureEnabled,
  mockLogActivity,
  mockDeleteCloudinaryAsset,
  mockSelect,
  mockTransaction,
} = vi.hoisted(() => ({
  mockRequireApiSession: vi.fn(),
  mockGetUserProjectBrochure: vi.fn(),
  mockIsUserBrochureFeatureEnabled: vi.fn(),
  mockLogActivity: vi.fn(),
  mockDeleteCloudinaryAsset: vi.fn(),
  mockSelect: vi.fn(),
  mockTransaction: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  requireApiSession: mockRequireApiSession,
}));

vi.mock("@/lib/brochure-feature", () => ({
  isUserBrochureFeatureEnabled: mockIsUserBrochureFeatureEnabled,
}));

vi.mock("@/lib/public-brochure", () => ({
  getUserProjectBrochure: mockGetUserProjectBrochure,
}));

vi.mock("@/lib/activity", () => ({
  logActivity: mockLogActivity,
}));

vi.mock("@/lib/cloudinary", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/cloudinary")>();
  return {
    ...actual,
    deleteCloudinaryAsset: mockDeleteCloudinaryAsset,
  };
});

vi.mock("@/db", () => ({
  db: {
    select: mockSelect,
    transaction: mockTransaction,
  },
}));

import { GET, PUT } from "./route";
import { POST as postUploadSign } from "../../../upload-sign/route";

const PROJ_ID = "22222222-2222-4222-8222-222222222222";
const BROCHURE_A_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BROCHURE_B_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

describe("Isolasi Brosur Per Akun (GET/PUT & Upload Sign)", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    mockIsUserBrochureFeatureEnabled.mockResolvedValue(true);
    process.env.CLOUDINARY_CLOUD_NAME = "demo-cloud";
    process.env.CLOUDINARY_API_KEY = "demo-api-key";
    process.env.CLOUDINARY_API_SECRET = "demo-secret";
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("GET /api/projects/[id]/brochure mengambil brosur berdasarkan ownerId sesi masing-masing", async () => {
    const baseProject = {
      id: PROJ_ID,
      name: "Griya Asri",
      developerName: "PT Asri",
      area: "Kota Magelang",
      address: "Jl. Melati",
      mapsUrl: null,
      housingType: "komersil" as const,
      status: "active" as const,
      description: null,
      coverPhotoUrl: null,
      paymentNotes: null,
      units: [],
      payments: [],
      hasSavedBrochure: true,
    };

    mockSelect.mockReturnValue({
      from: () => ({
        where: () => ({
          orderBy: async () => [],
        }),
      }),
    });

    mockRequireApiSession.mockResolvedValueOnce({
      session: { user: { id: "user-a", name: "Sales A" } },
      errorResponse: null,
    });
    mockGetUserProjectBrochure.mockResolvedValueOnce({
      status: "ok",
      project: {
        ...baseProject,
        brochureId: BROCHURE_A_ID,
        brochure: buildDefaultBrochureState({}, "Sales A"),
      },
    });

    const resA = await GET(
      new Request(`http://localhost/api/projects/${PROJ_ID}/brochure`),
      { params: Promise.resolve({ id: PROJ_ID }) }
    );
    expect(resA.status).toBe(200);
    const jsonA = (await resA.json()) as { brochureId: string; currentUserName: string };
    expect(jsonA.brochureId).toBe(BROCHURE_A_ID);
    expect(jsonA.currentUserName).toBe("Sales A");
    expect(mockGetUserProjectBrochure).toHaveBeenCalledWith(PROJ_ID, "user-a", {
      defaultSalesName: "Sales A",
    });

    mockRequireApiSession.mockResolvedValueOnce({
      session: { user: { id: "user-b", name: "Sales B" } },
      errorResponse: null,
    });
    mockGetUserProjectBrochure.mockResolvedValueOnce({
      status: "ok",
      project: {
        ...baseProject,
        brochureId: BROCHURE_B_ID,
        brochure: buildDefaultBrochureState({}, "Sales B"),
      },
    });

    const resB = await GET(
      new Request(`http://localhost/api/projects/${PROJ_ID}/brochure`),
      { params: Promise.resolve({ id: PROJ_ID }) }
    );
    expect(resB.status).toBe(200);
    const jsonB = (await resB.json()) as { brochureId: string; currentUserName: string };
    expect(jsonB.brochureId).toBe(BROCHURE_B_ID);
    expect(jsonB.currentUserName).toBe("Sales B");
    expect(mockGetUserProjectBrochure).toHaveBeenLastCalledWith(
      PROJ_ID,
      "user-b",
      { defaultSalesName: "Sales B" }
    );
  });

  it("PUT /api/projects/[id]/brochure menyimpan ownerId berbeda dengan brochureId unik dan tidak saling menimpa", async () => {
    const savedRows: Array<{ ownerId: string; templateId: string; id: string }> = [];

    mockSelect.mockReturnValue({
      from: () => ({
        where: () => ({
          limit: async () => [{ id: PROJ_ID, name: "Griya Asri" }],
        }),
      }),
    });

    mockTransaction.mockImplementation(async (callback) => {
      let insertedPayload: { ownerId: string; templateId: string } | null = null;
      const tx = {
        select: () => ({
          from: () => ({
            where: () => ({
              limit: async () => [],
            }),
          }),
        }),
        insert: () => ({
          values: (vals: { ownerId: string; templateId: string }) => {
            insertedPayload = vals;
            return {
              onConflictDoUpdate: () => ({
                returning: async () => {
                  const assignedId =
                    insertedPayload?.ownerId === "user-a"
                      ? BROCHURE_A_ID
                      : BROCHURE_B_ID;
                  if (insertedPayload) {
                    savedRows.push({
                      ownerId: insertedPayload.ownerId,
                      templateId: insertedPayload.templateId,
                      id: assignedId,
                    });
                  }
                  return [{ id: assignedId }];
                },
              }),
            };
          },
        }),
      };
      return callback(tx);
    });

    mockRequireApiSession.mockResolvedValueOnce({
      session: { user: { id: "user-a", name: "Sales A" } },
      errorResponse: null,
    });
    const payloadA = buildDefaultBrochureState({}, "Sales A");
    payloadA.templateId = "navy_chevron";

    const putA = await PUT(
      new Request(`http://localhost/api/projects/${PROJ_ID}/brochure`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payloadA),
      }),
      { params: Promise.resolve({ id: PROJ_ID }) }
    );
    expect(putA.status).toBe(200);
    const putJsonA = (await putA.json()) as { brochureId: string };
    expect(putJsonA.brochureId).toBe(BROCHURE_A_ID);

    mockRequireApiSession.mockResolvedValueOnce({
      session: { user: { id: "user-b", name: "Sales B" } },
      errorResponse: null,
    });
    const payloadB = buildDefaultBrochureState({}, "Sales B");
    payloadB.templateId = "emerald_minimal";

    const putB = await PUT(
      new Request(`http://localhost/api/projects/${PROJ_ID}/brochure`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payloadB),
      }),
      { params: Promise.resolve({ id: PROJ_ID }) }
    );
    expect(putB.status).toBe(200);
    const putJsonB = (await putB.json()) as { brochureId: string };
    expect(putJsonB.brochureId).toBe(BROCHURE_B_ID);

    expect(savedRows).toEqual([
      { ownerId: "user-a", templateId: "navy_chevron", id: BROCHURE_A_ID },
      { ownerId: "user-b", templateId: "emerald_minimal", id: BROCHURE_B_ID },
    ]);
  });

  it("POST /api/upload-sign mengisolasi subfolder data-properti/brosur per akun dan buildDefaultBrochureState mewarisi logo/WA owner", async () => {
    mockRequireApiSession.mockResolvedValueOnce({
      session: { user: { id: "user-a", name: "Sales A" } },
      errorResponse: null,
    });
    const signA = await postUploadSign(
      new Request("http://localhost/api/upload-sign", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ folder: "data-properti/brosur" }),
      })
    );
    const jsonSignA = (await signA.json()) as { folder: string };

    mockRequireApiSession.mockResolvedValueOnce({
      session: { user: { id: "user-b", name: "Sales B" } },
      errorResponse: null,
    });
    const signB = await postUploadSign(
      new Request("http://localhost/api/upload-sign", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ folder: "data-properti/brosur" }),
      })
    );
    const jsonSignB = (await signB.json()) as { folder: string };

    expect(jsonSignA.folder).toMatch(/^data-properti\/brosur\/[0-9a-f]{12}$/);
    expect(jsonSignB.folder).toMatch(/^data-properti\/brosur\/[0-9a-f]{12}$/);
    expect(jsonSignA.folder).not.toBe(jsonSignB.folder);

    const inherited = buildDefaultBrochureState(
      { coverPhotoUrl: "https://example.com/cover.jpg" },
      "Sales A",
      {
        brandName: "Agensi Prima",
        logoUrl: "https://example.com/logo-a.png",
        logoScale: 1.4,
        whatsappNumber: "081234567890",
      }
    );
    expect(inherited.config.brand.brandName).toBe("Agensi Prima");
    expect(inherited.config.brand.logoUrl).toBe("https://example.com/logo-a.png");
    expect(inherited.config.brand.logoScale).toBe(1.4);
    expect(inherited.config.contact.whatsappNumber).toBe("081234567890");
    expect(inherited.config.contact.salesName).toBe("Sales A");
  });

  it("PUT /api/projects/[id]/brochure menghapus aset brosur lama yang tidak lagi dipakai, namun menjaga logo bersama dan foto galeri proyek", async () => {
    const ownerId = "user-a";
    const ownerHash = hashOwnerFolderSegment(ownerId);
    const removedHeroId = `data-properti/brosur/${ownerHash}/old-hero`;
    const newHeroId = `data-properti/brosur/${ownerHash}/new-hero`;
    const sharedLogoId = `data-properti/brosur/${ownerHash}/shared-logo`;
    const projectGalleryUrl =
      "https://res.cloudinary.com/demo-cloud/image/upload/v1/data-properti/foto-1.webp";

    const urlFor = (publicId: string) =>
      `https://res.cloudinary.com/demo-cloud/image/upload/v1/${publicId}.webp`;

    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: ownerId, name: "Sales A" } },
      errorResponse: null,
    });
    mockDeleteCloudinaryAsset.mockResolvedValue(true);

    mockSelect.mockImplementation(() => ({
      from: (table: unknown) => ({
        where: () => {
          if (table === projects) {
            return {
              limit: async () => [{ id: PROJ_ID, name: "Griya Asri" }],
            };
          }
          if (table === projectBrochures) {
            return Promise.resolve([
              {
                ownerId,
                config: {
                  brand: { logoUrl: urlFor(sharedLogoId) },
                  assets: { heroPhotoUrl: urlFor(newHeroId), galleryItems: [] },
                },
              },
            ]);
          }
          return Promise.resolve([]);
        },
      }),
    }));

    mockTransaction.mockImplementation(async (callback) => {
      const tx = {
        select: () => ({
          from: () => ({
            where: () => ({
              limit: async () => [
                {
                  config: {
                    brand: { logoUrl: urlFor(sharedLogoId) },
                    assets: {
                      heroPhotoUrl: urlFor(removedHeroId),
                      galleryItems: [
                        { url: projectGalleryUrl, label: "Galeri" },
                      ],
                    },
                  },
                },
              ],
            }),
          }),
        }),
        insert: () => ({
          values: () => ({
            onConflictDoUpdate: () => ({
              returning: async () => [{ id: BROCHURE_A_ID }],
            }),
          }),
        }),
      };
      return callback(tx);
    });

    const nextPayload = buildDefaultBrochureState({}, "Sales A");
    nextPayload.config.brand.logoUrl = null;
    nextPayload.config.assets.heroPhotoUrl = urlFor(newHeroId);
    nextPayload.config.assets.galleryItems = [];

    const res = await PUT(
      new Request(`http://localhost/api/projects/${PROJ_ID}/brochure`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(nextPayload),
      }),
      { params: Promise.resolve({ id: PROJ_ID }) }
    );

    expect(res.status).toBe(200);
    expect(mockDeleteCloudinaryAsset).toHaveBeenCalledTimes(1);
    expect(mockDeleteCloudinaryAsset).toHaveBeenCalledWith(removedHeroId);
    expect(mockDeleteCloudinaryAsset).not.toHaveBeenCalledWith(sharedLogoId);
    expect(mockDeleteCloudinaryAsset).not.toHaveBeenCalledWith(
      "data-properti/foto-1"
    );
  });

  it("menolak GET dan PUT dengan HTTP 403 BROCHURE_DISABLED saat fitur brosur akun dinonaktifkan", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "user-a", name: "Sales A" } },
      errorResponse: null,
    });
    mockIsUserBrochureFeatureEnabled.mockResolvedValue(false);

    const getRes = await GET(
      new Request(`http://localhost/api/projects/${PROJ_ID}/brochure`),
      { params: Promise.resolve({ id: PROJ_ID }) }
    );
    expect(getRes.status).toBe(403);
    expect(await getRes.json()).toMatchObject({ code: "BROCHURE_DISABLED" });

    const payload = buildDefaultBrochureState({}, "Sales A");
    const putRes = await PUT(
      new Request(`http://localhost/api/projects/${PROJ_ID}/brochure`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      }),
      { params: Promise.resolve({ id: PROJ_ID }) }
    );
    expect(putRes.status).toBe(403);
    expect(await putRes.json()).toMatchObject({ code: "BROCHURE_DISABLED" });
    expect(mockTransaction).not.toHaveBeenCalled();
    expect(mockDeleteCloudinaryAsset).not.toHaveBeenCalled();
  });
});
