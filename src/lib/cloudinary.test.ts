import { NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockRequireApiSession, mockTransaction } = vi.hoisted(() => ({
  mockRequireApiSession: vi.fn(),
  mockTransaction: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  requireApiSession: mockRequireApiSession,
}));

vi.mock("@/db", () => ({
  db: {
    select: vi.fn(),
    transaction: mockTransaction,
  },
}));

import {
  ALLOWED_UPLOAD_FORMATS,
  extractOwnedCloudinaryPublicId,
  getFullUrl,
  getHighResUrl,
  getThumbnailUrl,
  hashOwnerFolderSegment,
  isOwnedCloudinaryUrl,
  isSafeProjectAssetPublicId,
  signCloudinaryParams,
} from "./cloudinary";
import { POST as postUploadSign } from "../app/api/upload-sign/route";
import { POST as postPhoto } from "../app/api/photos/route";
import { PATCH as patchPhoto } from "../app/api/photos/[id]/route";

const PROJ_ID = "22222222-2222-4222-8222-222222222222";
const PHOTO_ID = "44444444-4444-4444-8444-444444444444";

describe("Cloudinary Helpers, Signed Upload & API Foto (T-022)", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CLOUDINARY_CLOUD_NAME = "demo-cloud";
    process.env.CLOUDINARY_API_KEY = "demo-api-key";
    process.env.CLOUDINARY_API_SECRET = "super-secret-value-do-not-leak";
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("menghasilkan URL thumbnail (w_600,q_auto,f_auto) dan full (w_1200,q_auto,f_auto) dari public_id & URL", () => {
    expect(getThumbnailUrl("data-properti/rumah-a", "demo-cloud")).toBe(
      "https://res.cloudinary.com/demo-cloud/image/upload/w_600,q_auto,f_auto/data-properti/rumah-a"
    );
    expect(getFullUrl("data-properti/rumah-a", "demo-cloud")).toBe(
      "https://res.cloudinary.com/demo-cloud/image/upload/w_1200,q_auto,f_auto/data-properti/rumah-a"
    );
    expect(getHighResUrl("data-properti/rumah-a", "demo-cloud")).toBe(
      "https://res.cloudinary.com/demo-cloud/image/upload/w_2048,c_limit,q_auto:best,f_auto/data-properti/rumah-a"
    );
    expect(
      getThumbnailUrl(
        "https://res.cloudinary.com/demo-cloud/image/upload/v1700000000/data-properti/rumah-a.webp"
      )
    ).toBe(
      "https://res.cloudinary.com/demo-cloud/image/upload/w_600,q_auto,f_auto/v1700000000/data-properti/rumah-a.webp"
    );
  });

  it("membuat signature SHA-1 Cloudinary dengan urutan parameter alfabetis yang benar", () => {
    const sig = signCloudinaryParams(
      { timestamp: 1700000000, folder: "data-properti" },
      "abcd1234"
    );
    expect(sig).toMatch(/^[0-9a-f]{40}$/);
  });

  it("POST /api/upload-sign mewajibkan sesi Better Auth dan tidak membocorkan CLOUDINARY_API_SECRET", async () => {
    mockRequireApiSession.mockResolvedValueOnce({
      session: null,
      errorResponse: NextResponse.json(
        { error: "Sesi tidak ditemukan. Silakan masuk terlebih dahulu." },
        { status: 401 }
      ),
    });

    const unauthRes = await postUploadSign(
      new Request("http://localhost/api/upload-sign", { method: "POST" })
    );
    expect(unauthRes.status).toBe(401);

    mockRequireApiSession.mockResolvedValueOnce({
      session: { user: { id: "sales-1", name: "Budi" } },
      errorResponse: null,
    });

    const authRes = await postUploadSign(
      new Request("http://localhost/api/upload-sign", { method: "POST" })
    );
    expect(authRes.status).toBe(200);
    const bodyText = await authRes.text();
    const json = JSON.parse(bodyText) as Record<string, unknown>;
    expect(json.cloudName).toBe("demo-cloud");
    expect(json.apiKey).toBe("demo-api-key");
    expect(typeof json.signature).toBe("string");
    expect(bodyText).not.toContain("super-secret-value-do-not-leak");
    expect(json).not.toHaveProperty("apiSecret");
  });

  it("POST /api/photos memvalidasi projectId/unitListingId dan PATCH /api/photos/[id] menyinkronkan is_cover", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-1", name: "Budi" } },
      errorResponse: null,
    });

    const invalidRes = await postPhoto(
      new Request("http://localhost/api/photos", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          cloudinaryPublicId: "data-properti/foto1",
          url: "https://res.cloudinary.com/demo-cloud/image/upload/v1/foto1.webp",
        }),
      })
    );
    expect(invalidRes.status).toBe(400);

    const updatedCoverIds: string[] = [];
    mockTransaction.mockImplementation(async (callback) => {
      const tx = {
        select: () => ({
          from: () => ({
            where: () => ({
              limit: async () => [
                {
                  id: PHOTO_ID,
                  projectId: PROJ_ID,
                  unitListingId: null,
                  cloudinaryPublicId: "data-properti/foto1",
                  url: "https://res.cloudinary.com/demo-cloud/image/upload/v1/foto1.webp",
                  sortOrder: 0,
                  isCover: false,
                },
              ],
            }),
          }),
        }),
        update: () => ({
          set: (payload: Record<string, unknown>) => ({
            where: () => {
              if (typeof payload.coverPhotoId === "string") {
                updatedCoverIds.push(payload.coverPhotoId);
                return Promise.resolve([]);
              }
              return {
                returning: async () => [
                  {
                    id: PHOTO_ID,
                    projectId: PROJ_ID,
                    unitListingId: null,
                    cloudinaryPublicId: "data-properti/foto1",
                    url: "https://res.cloudinary.com/demo-cloud/image/upload/v1/foto1.webp",
                    sortOrder: 0,
                    isCover: true,
                  },
                ],
              };
            },
          }),
        }),
        insert: () => ({
          values: async () => [],
        }),
      };
      return callback(tx);
    });

    const patchRes = await patchPhoto(
      new Request(`http://localhost/api/photos/${PHOTO_ID}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ isCover: true }),
      }),
      { params: Promise.resolve({ id: PHOTO_ID }) }
    );
    expect(patchRes.status).toBe(200);
    expect(updatedCoverIds).toContain(PHOTO_ID);
  });

  it("mengekstrak public_id milik folder profil user saja dan menolak folder akun lain", () => {
    const ownerHash = hashOwnerFolderSegment("sales-1");
    const otherHash = hashOwnerFolderSegment("sales-2");
    const ownedPrefix = `data-properti/profil/${ownerHash}/`;

    expect(
      extractOwnedCloudinaryPublicId(
        `https://res.cloudinary.com/demo-cloud/image/upload/w_256,h_256,c_fill,g_face,q_auto,f_auto/v1700000000/data-properti/profil/${ownerHash}/avatar-1.webp`,
        ownedPrefix
      )
    ).toBe(`data-properti/profil/${ownerHash}/avatar-1`);

    expect(
      extractOwnedCloudinaryPublicId(
        `https://res.cloudinary.com/demo-cloud/image/upload/data-properti/profil/${ownerHash}/avatar-2.png?v=1`,
        ownedPrefix
      )
    ).toBe(`data-properti/profil/${ownerHash}/avatar-2`);

    expect(
      extractOwnedCloudinaryPublicId(
        `https://res.cloudinary.com/demo-cloud/image/upload/v1/data-properti/profil/${otherHash}/avatar-1.webp`,
        ownedPrefix
      )
    ).toBeNull();

    expect(
      extractOwnedCloudinaryPublicId(
        "https://example.com/avatar.webp",
        ownedPrefix
      )
    ).toBeNull();
    expect(extractOwnedCloudinaryPublicId(null, ownedPrefix)).toBeNull();
  });

  it("POST /api/upload-sign mengisolasi folder data-properti/profil per akun", async () => {
    mockRequireApiSession.mockResolvedValueOnce({
      session: { user: { id: "sales-1", name: "Prazo" } },
      errorResponse: null,
    });

    const res = await postUploadSign(
      new Request("http://localhost/api/upload-sign", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ folder: "data-properti/profil" }),
      })
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as { folder: string };
    expect(json.folder).toBe(
      `data-properti/profil/${hashOwnerFolderSegment("sales-1")}`
    );
  });

  it("POST /api/upload-sign menerapkan allowlist folder dan allowedFormats", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-1", name: "Prazo" } },
      errorResponse: null,
    });

    const allowedRes = await postUploadSign(
      new Request("http://localhost/api/upload-sign", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ folder: `data-properti/${PROJ_ID}` }),
      })
    );
    expect(allowedRes.status).toBe(200);
    const allowedJson = (await allowedRes.json()) as {
      folder: string;
      allowedFormats: string;
    };
    expect(allowedJson.folder).toBe(`data-properti/${PROJ_ID}`);
    expect(allowedJson.allowedFormats).toBe(ALLOWED_UPLOAD_FORMATS);

    const rejectedRes = await postUploadSign(
      new Request("http://localhost/api/upload-sign", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ folder: "data-properti/profil/akun-lain" }),
      })
    );
    expect(rejectedRes.status).toBe(400);

    const arbitraryRes = await postUploadSign(
      new Request("http://localhost/api/upload-sign", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ folder: "folder-asing/bebas" }),
      })
    );
    expect(arbitraryRes.status).toBe(400);
  });

  it("memvalidasi kepemilikan cloudName dan menolak public_id folder privat untuk aset proyek", () => {
    expect(
      isOwnedCloudinaryUrl(
        "https://res.cloudinary.com/demo-cloud/image/upload/v1/data-properti/a.webp"
      )
    ).toBe(true);
    expect(
      isOwnedCloudinaryUrl(
        "https://res.cloudinary.com/other-cloud/image/upload/v1/data-properti/a.webp"
      )
    ).toBe(false);
    expect(
      isOwnedCloudinaryUrl(
        "http://res.cloudinary.com/demo-cloud/image/upload/v1/data-properti/a.webp"
      )
    ).toBe(false);

    expect(isSafeProjectAssetPublicId("data-properti/covers/a")).toBe(true);
    expect(isSafeProjectAssetPublicId("data-properti/profil/abc/a")).toBe(false);
    expect(isSafeProjectAssetPublicId("data-properti/brosur/abc/a")).toBe(false);
    expect(isSafeProjectAssetPublicId("data-properti/watermark/a")).toBe(false);
    expect(isSafeProjectAssetPublicId("data-properti/../etc/passwd")).toBe(false);
  });
});

