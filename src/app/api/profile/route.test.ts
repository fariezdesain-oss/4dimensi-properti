import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  projectBrochures,
  publicCatalogShares,
  publicProjectShares,
  user,
} from "@/db/schema";
import { hashOwnerFolderSegment } from "@/lib/cloudinary";

const mocks = vi.hoisted(() => ({
  requireApiSession: vi.fn(),
  selectLimit: vi.fn(),
  selectBrochures: vi.fn(),
  updateReturning: vi.fn(),
  updateCalls: [] as Array<{ table: unknown; values: unknown; whereClause: unknown }>,
  deleteCloudinaryAsset: vi.fn(),
  logActivity: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  requireApiSession: mocks.requireApiSession,
}));

vi.mock("@/lib/activity", () => ({
  logActivity: mocks.logActivity,
}));

vi.mock("@/lib/cloudinary", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/cloudinary")>();
  return {
    ...actual,
    deleteCloudinaryAsset: mocks.deleteCloudinaryAsset,
  };
});

vi.mock("@/db", () => ({
  db: {
    select: () => ({
      from: (table: unknown) => ({
        where: () => {
          if (table === projectBrochures) {
            return mocks.selectBrochures();
          }
          return {
            limit: mocks.selectLimit,
          };
        },
      }),
    }),
    update: (table: unknown) => ({
      set: (values: unknown) => ({
        where: (whereClause: unknown) => {
          mocks.updateCalls.push({ table, values, whereClause });
          return Object.assign(Promise.resolve([]), {
            returning: mocks.updateReturning,
          });
        },
      }),
    }),
  },
}));

import { GET, PATCH } from "./route";

describe("PATCH /api/profile", () => {
  const ownerId = "sales-owner-1";
  const ownerHash = hashOwnerFolderSegment(ownerId);
  const otherHash = hashOwnerFolderSegment("sales-other-2");
  const ownedOldUrl = `https://res.cloudinary.com/demo/image/upload/v1700000000/data-properti/profil/${ownerHash}/old-avatar.webp`;
  const ownedNewUrl = `https://res.cloudinary.com/demo/image/upload/v1700000001/data-properti/profil/${ownerHash}/new-avatar.webp`;
  const otherUserUrl = `https://res.cloudinary.com/demo/image/upload/v1700000000/data-properti/profil/${otherHash}/other.webp`;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.updateCalls.length = 0;
    mocks.requireApiSession.mockResolvedValue({
      session: {
        user: {
          id: ownerId,
          name: "Prazo",
          email: "prazo@example.com",
        },
      },
      errorResponse: null,
    });
    mocks.deleteCloudinaryAsset.mockResolvedValue(true);
    mocks.logActivity.mockResolvedValue(undefined);
    mocks.selectBrochures.mockResolvedValue([]);
  });

  it("GET returns authenticated user profile including phone", async () => {
    mocks.selectLimit.mockResolvedValueOnce([
      {
        id: ownerId,
        name: "Prazo",
        email: "prazo@example.com",
        image: null,
        phone: "083110396009",
      },
    ]);

    const res = await GET(new Request("http://localhost/api/profile"));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.user.phone).toBe("083110396009");
    expect(res.headers.get("Cache-Control")).toContain("no-store");
  });

  it("returns 401 when unauthenticated", async () => {
    mocks.requireApiSession.mockResolvedValueOnce({
      session: null,
      errorResponse: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    });

    const res = await PATCH(
      new Request("http://localhost/api/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Prazo Baru" }),
      })
    );
    expect(res.status).toBe(401);
  });

  it("returns 400 on invalid name or non-HTTPS image URL", async () => {
    const badName = await PATCH(
      new Request("http://localhost/api/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "A" }),
      })
    );
    expect(badName.status).toBe(400);

    const badUrl = await PATCH(
      new Request("http://localhost/api/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Prazo",
          image: "javascript:alert(1)",
        }),
      })
    );
    expect(badUrl.status).toBe(400);
  });

  it("updates name and image and deletes old owned Cloudinary avatar", async () => {
    mocks.selectLimit.mockResolvedValueOnce([
      {
        id: ownerId,
        name: "Prazo",
        email: "prazo@example.com",
        image: ownedOldUrl,
      },
    ]);
    mocks.updateReturning.mockResolvedValueOnce([
      {
        id: ownerId,
        name: "Prazo Pratama",
        email: "prazo@example.com",
        image: ownedNewUrl,
      },
    ]);

    const res = await PATCH(
      new Request("http://localhost/api/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "  Prazo Pratama ",
          image: ownedNewUrl,
        }),
      })
    );
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      user: { id: string; name: string; email: string; image: string | null };
    };
    expect(data.user).toEqual({
      id: ownerId,
      name: "Prazo Pratama",
      email: "prazo@example.com",
      image: ownedNewUrl,
    });
    expect(mocks.deleteCloudinaryAsset).toHaveBeenCalledWith(
      `data-properti/profil/${ownerHash}/old-avatar`
    );
    expect(mocks.logActivity).toHaveBeenCalledTimes(1);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
  });

  it("does not delete old image when it belongs to another user or is unchanged", async () => {
    mocks.selectLimit.mockResolvedValueOnce([
      {
        id: ownerId,
        name: "Prazo",
        email: "prazo@example.com",
        image: otherUserUrl,
      },
    ]);
    mocks.updateReturning.mockResolvedValueOnce([
      {
        id: ownerId,
        name: "Prazo Baru",
        email: "prazo@example.com",
        image: null,
      },
    ]);

    const resOther = await PATCH(
      new Request("http://localhost/api/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Prazo Baru", image: null }),
      })
    );
    expect(resOther.status).toBe(200);
    expect(mocks.deleteCloudinaryAsset).not.toHaveBeenCalled();

    mocks.selectLimit.mockResolvedValueOnce([
      {
        id: ownerId,
        name: "Prazo",
        email: "prazo@example.com",
        image: ownedOldUrl,
      },
    ]);
    mocks.updateReturning.mockResolvedValueOnce([
      {
        id: ownerId,
        name: "Prazo Ganti Nama",
        email: "prazo@example.com",
        image: ownedOldUrl,
      },
    ]);

    const resSame = await PATCH(
      new Request("http://localhost/api/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Prazo Ganti Nama", image: ownedOldUrl }),
      })
    );
    expect(resSame.status).toBe(200);
    expect(mocks.deleteCloudinaryAsset).not.toHaveBeenCalled();
  });

  it("syncs updated name and phone to publicProjectShares, publicCatalogShares, and projectBrochures", async () => {
    mocks.selectLimit.mockResolvedValueOnce([
      {
        id: ownerId,
        name: "Prazo",
        email: "prazo@example.com",
        image: null,
        phone: "081200001111",
      },
    ]);
    mocks.updateReturning.mockResolvedValueOnce([
      {
        id: ownerId,
        name: "Prazo Pratama",
        email: "prazo@example.com",
        image: null,
        phone: "083110396009",
      },
    ]);
    mocks.selectBrochures.mockResolvedValueOnce([
      {
        id: "brochure-1",
        config: {
          brand: { brandName: "4Dimensi Properti" },
          contact: {
            salesName: "Prazo",
            whatsappNumber: "081200001111",
          },
        },
      },
    ]);

    const res = await PATCH(
      new Request("http://localhost/api/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Prazo Pratama",
          phone: "083110396009",
          image: null,
        }),
      })
    );
    expect(res.status).toBe(200);

    const shareUpdate = mocks.updateCalls.find(
      (call) => call.table === publicProjectShares
    );
    expect(shareUpdate).toBeDefined();
    expect(shareUpdate?.values).toEqual({
      salesName: "Prazo Pratama",
      whatsappNumber: "083110396009",
      updatedAt: expect.any(Date),
    });
    expect(shareUpdate?.whereClause).toEqual(
      eq(publicProjectShares.ownerId, ownerId)
    );

    const catalogUpdate = mocks.updateCalls.find(
      (call) => call.table === publicCatalogShares
    );
    expect(catalogUpdate).toBeDefined();
    expect(catalogUpdate?.values).toEqual({
      salesName: "Prazo Pratama",
      whatsappNumber: "083110396009",
      updatedAt: expect.any(Date),
    });

    const brochureUpdate = mocks.updateCalls.find(
      (call) => call.table === projectBrochures
    );
    expect(brochureUpdate).toBeDefined();
    expect(brochureUpdate?.values).toEqual({
      config: {
        brand: { brandName: "4Dimensi Properti" },
        contact: {
          salesName: "Prazo Pratama",
          whatsappNumber: "083110396009",
        },
      },
      updatedAt: expect.any(Date),
    });

    const userUpdate = mocks.updateCalls.find((call) => call.table === user);
    expect(userUpdate).toBeDefined();
  });
});
