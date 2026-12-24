import { describe, expect, it, vi } from "vitest";

vi.mock("@/db", () => ({
  db: {},
}));

import {
  isNotificationVisibleToUser,
  publishRealtimeDataChange,
  publishRealtimeNotification,
  subscribeRealtimeEvents,
  type RealtimeEvent,
} from "./realtime-bus";

describe("realtime-bus", () => {
  it("menerima event data_changed saat publishRealtimeDataChange dipanggil dan berhenti setelah unsubscribe", () => {
    const received: RealtimeEvent[] = [];
    const unsubscribe = subscribeRealtimeEvents((event) => {
      received.push(event);
    });

    publishRealtimeDataChange({
      entityType: "unit",
      entityId: "unit-1",
      action: "sold",
      actorId: "user-a",
    });

    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({
      kind: "data_changed",
      entityType: "unit",
      entityId: "unit-1",
      action: "sold",
      actorId: "user-a",
    });

    unsubscribe();

    publishRealtimeDataChange({
      entityType: "unit",
      entityId: "unit-2",
      action: "booked",
      actorId: "user-a",
    });

    expect(received).toHaveLength(1);
  });

  it("menerima event notification dan menjaga isolasi targetUserId", () => {
    const received: RealtimeEvent[] = [];
    const unsubscribe = subscribeRealtimeEvents((event) => {
      received.push(event);
    });

    publishRealtimeNotification({
      notificationId: "notif-1",
      type: "maps_request",
      projectId: "proj-1",
      projectName: "Griya Asri",
      message: "Klien meminta lokasi.",
      actorId: null,
      targetUserId: "user-owner",
    });

    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({
      kind: "notification",
      notificationId: "notif-1",
      type: "maps_request",
      targetUserId: "user-owner",
    });

    unsubscribe();

    expect(isNotificationVisibleToUser(null, "user-a")).toBe(true);
    expect(isNotificationVisibleToUser(undefined, "user-a")).toBe(true);
    expect(isNotificationVisibleToUser("", "user-a")).toBe(true);
    expect(isNotificationVisibleToUser("user-owner", "user-owner")).toBe(true);
    expect(isNotificationVisibleToUser("user-owner", "user-other")).toBe(false);
  });
});
