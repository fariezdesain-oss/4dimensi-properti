import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockRequireApiSession, mockInsert } = vi.hoisted(() => ({
  mockRequireApiSession: vi.fn(),
  mockInsert: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  requireApiSession: mockRequireApiSession,
}));

vi.mock("@/db", () => ({
  db: {
    insert: mockInsert,
    delete: vi.fn(),
  },
}));

import { isAllowedPushEndpoint, POST } from "./route";

describe("POST /api/push/subscribe endpoint validation", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.VAPID_PUBLIC_KEY = "test-public";
    process.env.VAPID_PRIVATE_KEY = "test-private";
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-1" } },
      errorResponse: null,
    });
    mockInsert.mockReturnValue({
      values: () => ({
        onConflictDoUpdate: async () => [],
      }),
    });
  });

  it("menerima endpoint Web Push resmi HTTPS", async () => {
    expect(
      isAllowedPushEndpoint("https://fcm.googleapis.com/fcm/send/abc123")
    ).toBe(true);
    expect(
      isAllowedPushEndpoint(
        "https://updates.push.services.mozilla.com/wpush/v2/abc"
      )
    ).toBe(true);
    expect(
      isAllowedPushEndpoint("https://web.push.apple.com/Q123456")
    ).toBe(true);
    expect(
      isAllowedPushEndpoint("https://wns2-sg2p.notify.windows.com/w/?token=1")
    ).toBe(true);

    const res = await POST(
      new Request("http://localhost/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: "https://fcm.googleapis.com/fcm/send/abc123",
          keys: { p256dh: "k1", auth: "a1" },
        }),
      })
    );
    expect(res.status).toBe(200);
    process.env = { ...originalEnv };
  });

  it("menolak endpoint non-HTTPS, localhost, IP internal, atau domain asing", async () => {
    expect(
      isAllowedPushEndpoint("http://fcm.googleapis.com/fcm/send/abc")
    ).toBe(false);
    expect(isAllowedPushEndpoint("https://localhost:3000/push")).toBe(false);
    expect(isAllowedPushEndpoint("https://127.0.0.1/push")).toBe(false);
    expect(isAllowedPushEndpoint("https://169.254.169.254/latest")).toBe(false);
    expect(isAllowedPushEndpoint("https://evil.example.com/push")).toBe(false);
    expect(
      isAllowedPushEndpoint("https://user:pass@fcm.googleapis.com/send")
    ).toBe(false);

    const res = await POST(
      new Request("http://localhost/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: "https://169.254.169.254/latest/meta-data",
          keys: { p256dh: "k1", auth: "a1" },
        }),
      })
    );
    expect(res.status).toBe(400);
    expect(mockInsert).not.toHaveBeenCalled();
    process.env = { ...originalEnv };
  });
});
