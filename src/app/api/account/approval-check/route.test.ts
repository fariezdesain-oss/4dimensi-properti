import { beforeEach, describe, expect, it, vi } from "vitest";
import { user } from "@/db/schema";

const {
  mockGetSession,
  mockSelect,
  mockCreateAndPushNotifications,
  mockShouldNotifyMapsRequest,
} = vi.hoisted(() => ({
  mockGetSession: vi.fn(),
  mockSelect: vi.fn(),
  mockCreateAndPushNotifications: vi.fn().mockResolvedValue(undefined),
  mockShouldNotifyMapsRequest: vi.fn(() => true),
}));

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: mockGetSession,
    },
  },
}));

vi.mock("@/db", () => ({
  db: {
    select: mockSelect,
  },
}));

vi.mock("@/lib/notifications", () => ({
  createAndPushNotifications: mockCreateAndPushNotifications,
  shouldNotifyMapsRequest: mockShouldNotifyMapsRequest,
}));

import { GET, POST } from "./route";

describe("POST /api/account/approval-check", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockShouldNotifyMapsRequest.mockReturnValue(true);
    mockGetSession.mockResolvedValue({
      user: { id: "sales-1", email: "maladewa153@gmail.com" },
    });
  });

  it("mengembalikan 401 jika tidak ada sesi", async () => {
    mockGetSession.mockResolvedValue(null);
    const res = await POST(
      new Request("http://localhost/api/account/approval-check", {
        method: "POST",
      })
    );
    expect(res.status).toBe(401);
  });

  it("mengembalikan approved: true tanpa mengirim notif bila akun sudah aktif", async () => {
    mockSelect.mockReturnValueOnce({
      from: (table: unknown) => {
        expect(table).toBe(user);
        return {
          where: () => ({
            limit: async () => [
              {
                id: "sales-1",
                name: "Maladewa",
                email: "maladewa153@gmail.com",
                role: "sales",
                approvalStatus: "approved",
              },
            ],
          }),
        };
      },
    });

    const res = await POST(
      new Request("http://localhost/api/account/approval-check", {
        method: "POST",
      })
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      approved: true,
      status: "approved",
      notified: false,
      throttled: false,
    });
    expect(mockCreateAndPushNotifications).not.toHaveBeenCalled();
  });

  it("mengirim notifikasi account_pending ke admin saat akun disabled menekan Periksa Status", async () => {
    mockSelect
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: async () => [
              {
                id: "sales-1",
                name: "Maladewa",
                email: "maladewa153@gmail.com",
                role: "sales",
                approvalStatus: "disabled",
              },
            ],
          }),
        }),
      })
      .mockReturnValueOnce({
        from: () => ({
          where: async () => [{ id: "admin-4d" }],
        }),
      });

    const res = await POST(
      new Request("http://localhost/api/account/approval-check", {
        method: "POST",
      })
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      approved: false,
      status: "disabled",
      notified: true,
      throttled: false,
    });
    expect(mockShouldNotifyMapsRequest).toHaveBeenCalledWith(
      "account_check:sales-1"
    );
    expect(mockCreateAndPushNotifications).toHaveBeenCalledWith([
      expect.objectContaining({
        type: "account_pending",
        targetUserId: "admin-4d",
      }),
    ]);
  });

  it("menerapkan cooldown 60 detik agar tidak spam notif ke admin", async () => {
    mockShouldNotifyMapsRequest.mockReturnValue(false);
    mockSelect.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: async () => [
            {
              id: "sales-1",
              name: "Maladewa",
              email: "maladewa153@gmail.com",
              role: "sales",
              approvalStatus: "disabled",
            },
          ],
        }),
      }),
    });

    const res = await POST(
      new Request("http://localhost/api/account/approval-check", {
        method: "POST",
      })
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      approved: false,
      status: "disabled",
      notified: false,
      throttled: true,
    });
    expect(mockCreateAndPushNotifications).not.toHaveBeenCalled();
  });

  it("GET mengembalikan status persetujuan terbaru tanpa mengirim notifikasi", async () => {
    mockSelect.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: async () => [
            {
              id: "sales-1",
              email: "maladewa153@gmail.com",
              approvalStatus: "approved",
            },
          ],
        }),
      }),
    });

    const res = await GET(
      new Request("http://localhost/api/account/approval-check", {
        method: "GET",
      })
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ approved: true, status: "approved" });
    expect(mockCreateAndPushNotifications).not.toHaveBeenCalled();
  });
});
