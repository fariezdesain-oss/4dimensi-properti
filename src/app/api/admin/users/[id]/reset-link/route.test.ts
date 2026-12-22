import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { user, verification } from "@/db/schema";

const { mockSelect, mockInsert, mockRequireAdminApiSession } = vi.hoisted(
  () => ({
    mockSelect: vi.fn(),
    mockInsert: vi.fn(),
    mockRequireAdminApiSession: vi.fn(),
  })
);

vi.mock("@/db", () => ({
  db: {
    select: mockSelect,
    insert: mockInsert,
  },
}));

vi.mock("@/lib/session", () => ({
  requireAdminApiSession: mockRequireAdminApiSession,
}));

import { POST } from "./route";

function mockTargetUser(row: {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  approvalStatus: string;
} | null) {
  mockSelect.mockReturnValueOnce({
    from: (table: unknown) => {
      expect(table).toBe(user);
      return {
        where: () => ({
          limit: async () => (row ? [row] : []),
        }),
      };
    },
  });
}

describe("API POST /api/admin/users/[id]/reset-link", () => {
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

  it("menolak user non-admin dengan HTTP 403", async () => {
    mockRequireAdminApiSession.mockResolvedValue({
      session: null,
      errorResponse: NextResponse.json(
        { error: "Akses ditolak." },
        { status: 403 }
      ),
    });

    const res = await POST(
      new Request("https://app.contoh.id/api/admin/users/sales-1/reset-link", {
        method: "POST",
      }),
      { params: Promise.resolve({ id: "sales-1" }) }
    );
    expect(res.status).toBe(403);
  });

  it("menolak pembuatan link untuk diri sendiri atau Admin Utama (HTTP 400)", async () => {
    mockTargetUser({
      id: "admin-1",
      name: "Admin Utama",
      email: "4dimensia@gmail.com",
      phone: null,
      role: "admin",
      approvalStatus: "approved",
    });

    const res = await POST(
      new Request("https://app.contoh.id/api/admin/users/admin-1/reset-link", {
        method: "POST",
      }),
      { params: Promise.resolve({ id: "admin-1" }) }
    );
    expect(res.status).toBe(400);
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it("menolak Co-Admin membuat link reset untuk Co-Admin lain (HTTP 403)", async () => {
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

    mockTargetUser({
      id: "coadmin-2",
      name: "Co Admin Dua",
      email: "coadmin2@sales.id",
      phone: "081234567890",
      role: "admin",
      approvalStatus: "approved",
    });

    const res = await POST(
      new Request(
        "https://app.contoh.id/api/admin/users/coadmin-2/reset-link",
        { method: "POST" }
      ),
      { params: Promise.resolve({ id: "coadmin-2" }) }
    );
    expect(res.status).toBe(403);
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it("menolak pembuatan link untuk akun pending/disabled/rejected (HTTP 400)", async () => {
    for (const status of ["pending", "disabled", "rejected"] as const) {
      mockTargetUser({
        id: "sales-1",
        name: "Budi",
        email: "budi@sales.id",
        phone: null,
        role: "sales",
        approvalStatus: status,
      });

      const res = await POST(
        new Request(
          "https://app.contoh.id/api/admin/users/sales-1/reset-link",
          { method: "POST" }
        ),
        { params: Promise.resolve({ id: "sales-1" }) }
      );
      expect(res.status).toBe(400);
    }
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it("membuat token reset di tabel verification dan mengembalikan resetUrl untuk akun aktif", async () => {
    mockTargetUser({
      id: "sales-1",
      name: "Budi Sales",
      email: "budi@sales.id",
      phone: "081234567890",
      role: "sales",
      approvalStatus: "approved",
    });

    const capturedRows: Record<string, unknown>[] = [];
    mockInsert.mockReturnValueOnce({
      values: async (row: Record<string, unknown>) => {
        capturedRows.push(row);
      },
    });
    expect(verification).toBeDefined();

    const res = await POST(
      new Request("https://app.contoh.id/api/admin/users/sales-1/reset-link", {
        method: "POST",
      }),
      { params: Promise.resolve({ id: "sales-1" }) }
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store, must-revalidate");
    const json = (await res.json()) as {
      resetUrl: string;
      expiresAt: string;
      user: { id: string; name: string; email: string; phone: string | null };
    };

    expect(json.resetUrl).toMatch(/\/reset-password\?token=/);
    const parsedToken = new URL(json.resetUrl).searchParams.get("token") ?? "";
    expect(parsedToken).toMatch(/^[0-9a-f]{48}$/);
    expect(json.user.id).toBe("sales-1");
    expect(new Date(json.expiresAt).getTime()).toBeGreaterThan(Date.now());
    expect(capturedRows).toHaveLength(1);
    expect(String(capturedRows[0]?.identifier)).toMatch(/^reset-password:/);
    expect(capturedRows[0]?.value).toBe("sales-1");
  });
});
