import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  appSettings,
  mcpConnections,
  pushSubscriptions,
  session as sessionTable,
  user,
} from "@/db/schema";

const {
  mockSelect,
  mockUpdate,
  mockDelete,
  mockRequireAdminApiSession,
  mockDeleteCloudinaryAsset,
} = vi.hoisted(() => ({
  mockSelect: vi.fn(),
  mockUpdate: vi.fn(),
  mockDelete: vi.fn(),
  mockRequireAdminApiSession: vi.fn(),
  mockDeleteCloudinaryAsset: vi.fn(),
}));

vi.mock("@/db", () => ({
  db: {
    select: mockSelect,
    update: mockUpdate,
    delete: mockDelete,
  },
}));

vi.mock("@/lib/session", () => ({
  requireAdminApiSession: mockRequireAdminApiSession,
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

import { GET } from "./route";
import { DELETE, PATCH } from "./[id]/route";

describe("API /api/admin/users", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAdminApiSession.mockResolvedValue({
      session: {
        user: {
          id: "admin-1",
          email: "4dimensia@gmail.com",
          role: "admin",
        },
      },
      errorResponse: null,
    });
  });

  it("menolak user non-admin dengan HTTP 403 pada GET dan PATCH", async () => {
    mockRequireAdminApiSession.mockResolvedValue({
      session: null,
      errorResponse: NextResponse.json(
        { error: "Akses ditolak." },
        { status: 403 }
      ),
    });

    const getRes = await GET(new Request("http://localhost/api/admin/users"));
    expect(getRes.status).toBe(403);

    const patchRes = await PATCH(
      new Request("http://localhost/api/admin/users/u-2", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ approvalStatus: "approved" }),
      }),
      { params: Promise.resolve({ id: "u-2" }) }
    );
    expect(patchRes.status).toBe(403);
  });

  it("mengurutkan akun pending paling atas saat GET oleh admin", async () => {
    const t1 = new Date("2026-12-20T10:00:00.000Z");
    const t2 = new Date("2026-12-21T10:00:00.000Z");
    mockSelect.mockReturnValueOnce({
      from: (table: unknown) => {
        expect(table).toBe(user);
        return {
          orderBy: async () => [
            {
              id: "admin-1",
              name: "Admin",
              email: "4dimensia@gmail.com",
              phone: null,
              role: "admin",
              approvalStatus: "approved",
              createdAt: t2,
            },
            {
              id: "sales-pending",
              name: "Budi Pending",
              email: "budi@sales.id",
              phone: "08123",
              role: "sales",
              approvalStatus: "pending",
              createdAt: t1,
            },
          ],
        };
      },
    });

    const res = await GET(new Request("http://localhost/api/admin/users"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.users[0].id).toBe("sales-pending");
    expect(body.users[0].approvalStatus).toBe("pending");
    expect(body.users[1].isPrimaryAdmin).toBe(true);
    expect(body.currentUserIsPrimaryAdmin).toBe(true);
  });

  it("menyetujui akun pending menjadi approved", async () => {
    mockSelect.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: async () => [
            {
              id: "sales-1",
              name: "Rina",
              email: "rina@sales.id",
              role: "sales",
              approvalStatus: "pending",
            },
          ],
        }),
      }),
    });

    mockUpdate.mockReturnValueOnce({
      set: () => ({
        where: () => ({
          returning: async () => [
            {
              id: "sales-1",
              name: "Rina",
              email: "rina@sales.id",
              role: "sales",
              approvalStatus: "approved",
            },
          ],
        }),
      }),
    });

    const res = await PATCH(
      new Request("http://localhost/api/admin/users/sales-1", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ approvalStatus: "approved" }),
      }),
      { params: Promise.resolve({ id: "sales-1" }) }
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.user.approvalStatus).toBe("approved");
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it("menonaktifkan akun sales dan langsung mencabut sesi aktifnya di DB", async () => {
    mockSelect.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: async () => [
            {
              id: "sales-1",
              name: "Rina",
              email: "rina@sales.id",
              role: "sales",
              approvalStatus: "approved",
            },
          ],
        }),
      }),
    });

    mockUpdate.mockReturnValueOnce({
      set: () => ({
        where: () => ({
          returning: async () => [
            {
              id: "sales-1",
              name: "Rina",
              email: "rina@sales.id",
              role: "sales",
              approvalStatus: "disabled",
            },
          ],
        }),
      }),
    });

    const deletedTables: unknown[] = [];
    mockDelete.mockImplementation((table: unknown) => {
      deletedTables.push(table);
      return {
        where: async () => undefined,
      };
    });

    let revokedTable: unknown = null;
    mockUpdate.mockImplementationOnce((table: unknown) => {
      revokedTable = table;
      return {
        set: () => ({
          where: async () => undefined,
        }),
      };
    });

    const res = await PATCH(
      new Request("http://localhost/api/admin/users/sales-1", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ approvalStatus: "disabled" }),
      }),
      { params: Promise.resolve({ id: "sales-1" }) }
    );
    expect(res.status).toBe(200);
    expect(deletedTables).toContain(sessionTable);
    expect(deletedTables).toContain(pushSubscriptions);
    expect(revokedTable).toBe(mcpConnections);
  });

  it("menolak co-admin mengubah status co-admin lain menjadi pending", async () => {
    mockRequireAdminApiSession.mockResolvedValue({
      session: {
        user: {
          id: "coadmin-1",
          email: "coadmin1@sales.id",
          role: "admin",
        },
      },
      errorResponse: null,
    });
    mockSelect.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: async () => [
            {
              id: "coadmin-2",
              name: "Co Admin 2",
              email: "coadmin2@sales.id",
              role: "admin",
              approvalStatus: "approved",
            },
          ],
        }),
      }),
    });

    const res = await PATCH(
      new Request("http://localhost/api/admin/users/coadmin-2", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ approvalStatus: "pending" }),
      }),
      { params: Promise.resolve({ id: "coadmin-2" }) }
    );
    expect(res.status).toBe(403);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("menolak perubahan status terhadap akun admin utama atau akun sendiri", async () => {
    mockSelect.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: async () => [
            {
              id: "admin-1",
              name: "Admin",
              email: "4dimensia@gmail.com",
              role: "admin",
              approvalStatus: "approved",
            },
          ],
        }),
      }),
    });

    const res = await PATCH(
      new Request("http://localhost/api/admin/users/admin-1", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ approvalStatus: "disabled" }),
      }),
      { params: Promise.resolve({ id: "admin-1" }) }
    );
    expect(res.status).toBe(400);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("Admin Utama dapat mempromosikan sales aktif menjadi admin dan mencabutnya kembali", async () => {
    mockSelect.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: async () => [
            {
              id: "sales-1",
              name: "Rina",
              email: "rina@sales.id",
              role: "sales",
              approvalStatus: "approved",
            },
          ],
        }),
      }),
    });
    mockUpdate.mockReturnValueOnce({
      set: () => ({
        where: () => ({
          returning: async () => [
            {
              id: "sales-1",
              name: "Rina",
              email: "rina@sales.id",
              role: "admin",
              approvalStatus: "approved",
            },
          ],
        }),
      }),
    });

    const promoteRes = await PATCH(
      new Request("http://localhost/api/admin/users/sales-1", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ role: "admin" }),
      }),
      { params: Promise.resolve({ id: "sales-1" }) }
    );
    expect(promoteRes.status).toBe(200);
    expect((await promoteRes.json()).user.role).toBe("admin");

    mockSelect.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: async () => [
            {
              id: "sales-1",
              name: "Rina",
              email: "rina@sales.id",
              role: "admin",
              approvalStatus: "approved",
            },
          ],
        }),
      }),
    });
    mockUpdate.mockReturnValueOnce({
      set: () => ({
        where: () => ({
          returning: async () => [
            {
              id: "sales-1",
              name: "Rina",
              email: "rina@sales.id",
              role: "sales",
              approvalStatus: "approved",
            },
          ],
        }),
      }),
    });

    const demoteRes = await PATCH(
      new Request("http://localhost/api/admin/users/sales-1", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ role: "sales" }),
      }),
      { params: Promise.resolve({ id: "sales-1" }) }
    );
    expect(demoteRes.status).toBe(200);
    expect((await demoteRes.json()).user.role).toBe("sales");
  });

  it("menolak perubahan role admin dengan 403 bila dilakukan oleh co-admin (bukan Admin Utama)", async () => {
    mockRequireAdminApiSession.mockResolvedValue({
      session: {
        user: {
          id: "co-admin-1",
          email: "coadmin@sales.id",
          role: "admin",
        },
      },
      errorResponse: null,
    });
    mockSelect.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: async () => [
            {
              id: "sales-2",
              name: "Budi",
              email: "budi@sales.id",
              role: "sales",
              approvalStatus: "approved",
            },
          ],
        }),
      }),
    });

    const res = await PATCH(
      new Request("http://localhost/api/admin/users/sales-2", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ role: "admin" }),
      }),
      { params: Promise.resolve({ id: "sales-2" }) }
    );
    expect(res.status).toBe(403);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("DELETE menghapus permanen akun disabled/rejected dan menolak akun aktif atau Admin Utama", async () => {
    // 1. Akun disabled -> 200 (beserta pembersihan watermark pribadi & logo Cloudinary)
    mockSelect
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: async () => [
              {
                id: "sales-disabled",
                name: "Lama",
                email: "lama@sales.id",
                role: "sales",
                approvalStatus: "disabled",
              },
            ],
          }),
        }),
      })
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: async () => [
              {
                value: JSON.stringify({
                  enabled: true,
                  logoUrl:
                    "https://res.cloudinary.com/demo/image/upload/v1/data-properti/watermark/hash-sales-disabled/old-wm.png",
                  logoPublicId:
                    "data-properti/watermark/hash-sales-disabled/old-wm",
                }),
              },
            ],
          }),
        }),
      });
    const deletedTablesDisabled: unknown[] = [];
    mockDelete.mockImplementation((table: unknown) => {
      deletedTablesDisabled.push(table);
      return { where: async () => undefined };
    });
    mockDeleteCloudinaryAsset.mockResolvedValueOnce(true);
    const delDisabled = await DELETE(
      new Request("http://localhost/api/admin/users/sales-disabled", {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: "sales-disabled" }) }
    );
    expect(delDisabled.status).toBe(200);
    expect(await delDisabled.json()).toEqual({
      ok: true,
      deletedId: "sales-disabled",
    });
    expect(deletedTablesDisabled).toContain(appSettings);
    expect(deletedTablesDisabled).toContain(user);
    expect(mockDeleteCloudinaryAsset).toHaveBeenCalledWith(
      "data-properti/watermark/hash-sales-disabled/old-wm"
    );

    // 2. Akun rejected -> 200
    mockSelect
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: async () => [
              {
                id: "sales-rejected",
                name: "Ditolak",
                email: "ditolak@sales.id",
                role: "sales",
                approvalStatus: "rejected",
              },
            ],
          }),
        }),
      })
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: async () => [],
          }),
        }),
      });
    mockDelete.mockReturnValueOnce({ where: async () => undefined });
    mockDelete.mockReturnValueOnce({ where: async () => undefined });
    const delRejected = await DELETE(
      new Request("http://localhost/api/admin/users/sales-rejected", {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: "sales-rejected" }) }
    );
    expect(delRejected.status).toBe(200);

    // 3. Akun aktif (approved) -> 400
    mockSelect.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: async () => [
            {
              id: "sales-active",
              name: "Aktif",
              email: "aktif@sales.id",
              role: "sales",
              approvalStatus: "approved",
            },
          ],
        }),
      }),
    });
    const delActive = await DELETE(
      new Request("http://localhost/api/admin/users/sales-active", {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: "sales-active" }) }
    );
    expect(delActive.status).toBe(400);

    // 4. Admin Utama -> 400
    mockSelect.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: async () => [
            {
              id: "admin-1",
              name: "Admin",
              email: "4dimensia@gmail.com",
              role: "admin",
              approvalStatus: "approved",
            },
          ],
        }),
      }),
    });
    const delPrimary = await DELETE(
      new Request("http://localhost/api/admin/users/admin-1", {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: "admin-1" }) }
    );
    expect(delPrimary.status).toBe(400);
  });
});
