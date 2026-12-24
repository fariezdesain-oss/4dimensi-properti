import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockInsertValues,
  mockInsertReturning,
  mockInsert,
  mockSendWebPushToUser,
  mockSendWebPushToAllSubscribers,
} = vi.hoisted(() => {
  const mockInsertReturning = vi
    .fn()
    .mockResolvedValue([{ id: "notif-inserted-1" }]);
  const mockInsertValues = vi.fn(() => ({
    returning: mockInsertReturning,
  }));
  return {
    mockInsertValues,
    mockInsertReturning,
    mockInsert: vi.fn(() => ({ values: mockInsertValues })),
    mockSendWebPushToUser: vi
      .fn()
      .mockResolvedValue({ sent: 1, failed: 0, cleaned: 0 }),
    mockSendWebPushToAllSubscribers: vi
      .fn()
      .mockResolvedValue({ sent: 2, failed: 0, cleaned: 0 }),
  };
});

vi.mock("@/db", () => ({
  db: {
    insert: mockInsert,
  },
}));

vi.mock("@/lib/web-push", () => ({
  sendWebPushToUser: mockSendWebPushToUser,
  sendWebPushToAllSubscribers: mockSendWebPushToAllSubscribers,
}));

import {
  createAndPushNotifications,
  dispatchWebPushNotifications,
} from "./notifications";

const PROJECT_ID = "22222222-2222-4222-8222-222222222222";

describe("Routing Notifikasi Tim vs Privat Pemilik Link", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("dispatchWebPushNotifications hanya mengirim ke pemilik saat targetUserId terisi", () => {
    dispatchWebPushNotifications([
      {
        notificationId: "notif-abc-123",
        type: "maps_request",
        projectId: PROJECT_ID,
        actorId: null,
        targetUserId: "user-a",
        projectName: "Griya Asri",
        message: "Klien membuka tombol lokasi Google Maps.",
      },
    ]);

    expect(mockSendWebPushToUser).toHaveBeenCalledTimes(1);
    expect(mockSendWebPushToUser).toHaveBeenCalledWith(
      "user-a",
      expect.objectContaining({
        type: "maps_request",
        url: "/notifikasi?focus=notif-abc-123",
      })
    );
    expect(mockSendWebPushToAllSubscribers).not.toHaveBeenCalled();
  });

  it("dispatchWebPushNotifications mengirim ke semua subscriber selain actorId saat targetUserId null", () => {
    dispatchWebPushNotifications([
      {
        type: "unit_sold",
        projectId: PROJECT_ID,
        actorId: "user-a",
        targetUserId: null,
        projectName: "Griya Asri",
        message: "1 unit terjual.",
      },
    ]);

    expect(mockSendWebPushToAllSubscribers).toHaveBeenCalledTimes(1);
    expect(mockSendWebPushToAllSubscribers).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "unit_sold",
        url: "/notifikasi",
      }),
      { excludeUserId: "user-a" }
    );
    expect(mockSendWebPushToUser).not.toHaveBeenCalled();
  });

  it("dispatchWebPushNotifications mengirim ke semua subscriber tanpa excludeUserId saat actorId null", () => {
    dispatchWebPushNotifications([
      {
        type: "account_pending",
        projectId: null,
        actorId: null,
        targetUserId: null,
        projectName: "Sistem",
        message: "Pendaftar akun baru menunggu persetujuan.",
      },
    ]);

    expect(mockSendWebPushToAllSubscribers).toHaveBeenCalledTimes(1);
    expect(mockSendWebPushToAllSubscribers).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "account_pending",
        url: "/notifikasi",
      })
    );
    expect(mockSendWebPushToUser).not.toHaveBeenCalled();
  });

  it("createAndPushNotifications menyimpan targetUserId ke DB dan meneruskan URL focus ke sendWebPushToUser", async () => {
    await createAndPushNotifications([
      {
        type: "maps_request",
        projectId: PROJECT_ID,
        unitListingId: null,
        actorId: null,
        targetUserId: "user-a",
        projectName: "Griya Asri",
        message: "Klien meminta lokasi.",
      },
    ]);

    expect(mockInsert).toHaveBeenCalledTimes(1);
    expect(mockInsertValues).toHaveBeenCalledWith([
      expect.objectContaining({
        type: "maps_request",
        projectId: PROJECT_ID,
        targetUserId: "user-a",
      }),
    ]);
    expect(mockInsertReturning).toHaveBeenCalledTimes(1);
    expect(mockSendWebPushToUser).toHaveBeenCalledTimes(1);
    expect(mockSendWebPushToUser).toHaveBeenCalledWith(
      "user-a",
      expect.objectContaining({
        type: "maps_request",
        url: "/notifikasi?focus=notif-inserted-1",
      })
    );
    expect(mockSendWebPushToAllSubscribers).not.toHaveBeenCalled();
  });
});
