import { describe, expect, it, vi } from "vitest";

vi.mock("@/db", () => ({
  db: {},
}));

import {
  isActivityVisibleToUser,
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

  it("isActivityVisibleToUser menyembunyikan entitas privat dari user lain", () => {
    expect(isActivityVisibleToUser("public_catalog", "user-a", "user-a")).toBe(
      true
    );
    expect(isActivityVisibleToUser("public_catalog", "user-a", "user-b")).toBe(
      false
    );
    expect(isActivityVisibleToUser("public_project", "user-a", "user-b")).toBe(
      false
    );
    expect(isActivityVisibleToUser("mcp", "user-a", "user-b")).toBe(false);
    expect(isActivityVisibleToUser("settings", "user-a", "user-b")).toBe(false);
    expect(isActivityVisibleToUser("brochure_feature", "user-a", "user-a")).toBe(
      true
    );
    expect(isActivityVisibleToUser("brochure_feature", "user-a", "user-b")).toBe(
      false
    );
    expect(isActivityVisibleToUser("sales_profile", "user-a", "user-a")).toBe(
      true
    );
    expect(isActivityVisibleToUser("sales_profile", "user-a", "user-b")).toBe(
      false
    );
    expect(isActivityVisibleToUser("public_catalog", null, "user-b")).toBe(
      false
    );
    expect(isActivityVisibleToUser("project", "user-a", "user-b")).toBe(true);
    expect(isActivityVisibleToUser("unit", "user-a", "user-b")).toBe(true);
  });
});
