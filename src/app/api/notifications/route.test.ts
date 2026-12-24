import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockRequireApiSession,
  mockSelect,
  mockInsert,
  mockExecute,
} = vi.hoisted(() => ({
  mockRequireApiSession: vi.fn(),
  mockSelect: vi.fn(),
  mockInsert: vi.fn(),
  mockExecute: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  requireApiSession: mockRequireApiSession,
}));

vi.mock("@/db", () => ({
  db: {
    select: mockSelect,
    insert: mockInsert,
    execute: mockExecute,
  },
}));

import { GET as getNotifications } from "./route";
import { POST as postReadNotifications } from "./read/route";

const NOTIF_ID = "11111111-1111-4111-8111-111111111111";

describe("API Notifikasi & Status Baca per Sales (T-039)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("menolak request tanpa sesi Better Auth dengan HTTP 401", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: null,
      errorResponse: NextResponse.json(
        { error: "Sesi tidak ditemukan. Silakan masuk terlebih dahulu." },
        { status: 401 }
      ),
    });

    const getRes = await getNotifications(
      new Request("http://localhost/api/notifications")
    );
    expect(getRes.status).toBe(401);

    const postRes = await postReadNotifications(
      new Request("http://localhost/api/notifications/read", {
        method: "POST",
        body: "{}",
      })
    );
    expect(postRes.status).toBe(401);
  });

  it("mengembalikan notifikasi dengan status baca per user & hitungan unreadCount", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-1", name: "Budi" } },
      errorResponse: null,
    });

    const now = new Date("2026-04-01T10:00:00.000Z");
    mockSelect
      .mockReturnValueOnce({
        from: () => ({
          leftJoin: () => ({
            leftJoin: () => ({
              leftJoin: () => ({
                where: () => ({
                  orderBy: () => ({
                    limit: async () => [
                      {
                        id: NOTIF_ID,
                        type: "unit_sold",
                        projectId: "22222222-2222-4222-8222-222222222222",
                        projectName: "Griya Asri",
                        unitListingId: null,
                        actorId: "sales-2",
                        actorName: "Rina",
                        message: "Rina menandai 1 unit terjual",
                        createdAt: now,
                        readAt: null,
                      },
                      {
                        id: "33333333-3333-4333-8333-333333333333",
                        type: "low_stock",
                        projectId: "22222222-2222-4222-8222-222222222222",
                        projectName: "Griya Asri",
                        unitListingId: null,
                        actorId: "sales-1",
                        actorName: "Budi",
                        message: "Stok tersisa 2 unit",
                        createdAt: now,
                        readAt: now,
                      },
                    ],
                  }),
                }),
              }),
            }),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: () => ({
          leftJoin: () => ({
            where: async () => [{ totalCount: 2, unreadCount: 1 }],
          }),
        }),
      })
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: async () => [{ value: "4" }],
          }),
        }),
      });

    const res = await getNotifications(
      new Request("http://localhost/api/notifications")
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe(
      "private, no-store, must-revalidate"
    );
    expect(res.headers.get("Vary")).toBe("Cookie");
    const json = await res.json();
    expect(json.unreadCount).toBe(1);
    expect(json.totalCount).toBe(2);
    expect(json.lowStockThreshold).toBe(4);
    expect(json.items[0].isRead).toBe(false);
    expect(json.items[1].isRead).toBe(true);
  });

  it("menandai satu atau semua notifikasi dibaca dengan onConflictDoNothing untuk user login", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-1", name: "Budi" } },
      errorResponse: null,
    });

    const onConflictSpy = vi.fn().mockResolvedValue(undefined);
    mockSelect.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: async () => [{ id: NOTIF_ID }],
        }),
      }),
    });
    mockInsert.mockReturnValueOnce({
      values: () => ({
        onConflictDoNothing: onConflictSpy,
      }),
    });

    const singleRes = await postReadNotifications(
      new Request("http://localhost/api/notifications/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationId: NOTIF_ID }),
      })
    );
    expect(singleRes.status).toBe(200);
    expect(onConflictSpy).toHaveBeenCalledTimes(1);

    mockExecute.mockResolvedValueOnce({
      rows: [{ notification_id: NOTIF_ID }],
    });

    const allRes = await postReadNotifications(
      new Request("http://localhost/api/notifications/read", {
        method: "POST",
        body: "{}",
      })
    );
    expect(allRes.status).toBe(200);
    const allJson = (await allRes.json()) as { markedCount: number };
    expect(allJson.markedCount).toBe(1);
    expect(mockExecute).toHaveBeenCalledTimes(1);
  });

  it("mengembalikan HTTP 404 saat mencoba menandai baca notifikasi privat milik akun lain", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-2", name: "Rina" } },
      errorResponse: null,
    });

    mockSelect.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: async () => [],
        }),
      }),
    });

    const res = await postReadNotifications(
      new Request("http://localhost/api/notifications/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationId: NOTIF_ID }),
      })
    );
    expect(res.status).toBe(404);
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it("mendukung filter rentang tanggal from/to tanpa mengubah hitungan global unreadCount/totalCount", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-1", name: "Budi" } },
      errorResponse: null,
    });

    const todayItemDate = new Date("2026-12-25T02:00:00.000+07:00");
    mockSelect
      .mockReturnValueOnce({
        from: () => ({
          leftJoin: () => ({
            leftJoin: () => ({
              leftJoin: () => ({
                where: () => ({
                  orderBy: () => ({
                    limit: async () => [
                      {
                        id: NOTIF_ID,
                        type: "project_update",
                        projectId: "22222222-2222-4222-8222-222222222222",
                        projectName: "Griya Asri",
                        unitListingId: null,
                        actorId: "sales-1",
                        actorName: "Budi",
                        message: "Budi memperbarui Griya Asri",
                        createdAt: todayItemDate,
                        readAt: null,
                      },
                    ],
                  }),
                }),
              }),
            }),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: () => ({
          leftJoin: () => ({
            where: async () => [{ totalCount: 70, unreadCount: 5 }],
          }),
        }),
      })
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: async () => [{ value: "3" }],
          }),
        }),
      });

    const res = await getNotifications(
      new Request(
        "http://localhost/api/notifications?from=2026-12-25&to=2026-12-25"
      )
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.items).toHaveLength(1);
    expect(json.totalCount).toBe(70);
    expect(json.unreadCount).toBe(5);
  });
});

