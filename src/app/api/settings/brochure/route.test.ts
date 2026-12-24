import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockRequireApiSession,
  mockIsUserBrochureFeatureEnabled,
  mockInsert,
  mockLogActivity,
} = vi.hoisted(() => ({
  mockRequireApiSession: vi.fn(),
  mockIsUserBrochureFeatureEnabled: vi.fn(),
  mockInsert: vi.fn(),
  mockLogActivity: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  requireApiSession: mockRequireApiSession,
}));

vi.mock("@/lib/brochure-feature", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/brochure-feature")>();
  return {
    ...actual,
    isUserBrochureFeatureEnabled: mockIsUserBrochureFeatureEnabled,
  };
});

vi.mock("@/db", () => ({
  db: {
    insert: mockInsert,
  },
}));

vi.mock("@/lib/activity", () => ({
  logActivity: mockLogActivity,
}));

import { GET, PATCH } from "./route";

describe("API Pengaturan Fitur Brosur Per Akun (/api/settings/brochure)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("menolak request tanpa sesi dengan HTTP 401", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: null,
      errorResponse: NextResponse.json(
        { error: "Sesi tidak ditemukan. Silakan masuk terlebih dahulu." },
        { status: 401 }
      ),
    });

    const getRes = await GET(new Request("http://localhost/api/settings/brochure"));
    expect(getRes.status).toBe(401);

    const patchRes = await PATCH(
      new Request("http://localhost/api/settings/brochure", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: false }),
      })
    );
    expect(patchRes.status).toBe(401);
  });

  it("mengizinkan sales non-admin membaca dan menonaktifkan fitur brosur miliknya sendiri", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-1", name: "Siti", role: "user" } },
      errorResponse: null,
    });
    mockIsUserBrochureFeatureEnabled.mockResolvedValueOnce(true);

    const getRes = await GET(new Request("http://localhost/api/settings/brochure"));
    expect(getRes.status).toBe(200);
    expect(getRes.headers.get("Cache-Control")).toContain("private");
    expect(getRes.headers.get("Cache-Control")).toContain("no-store");
    expect(getRes.headers.get("Vary")).toBe("Cookie");
    expect(await getRes.json()).toEqual({ enabled: true });
    expect(mockIsUserBrochureFeatureEnabled).toHaveBeenCalledWith("sales-1");

    const capturedValues: Array<{ key: string; value: string }> = [];
    mockInsert.mockReturnValueOnce({
      values: (vals: { key: string; value: string }) => {
        capturedValues.push(vals);
        return {
          onConflictDoUpdate: () => ({
            returning: async () => [{ id: "setting-brochure-1" }],
          }),
        };
      },
    });

    const patchRes = await PATCH(
      new Request("http://localhost/api/settings/brochure", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: false }),
      })
    );
    expect(patchRes.status).toBe(200);
    expect(patchRes.headers.get("Cache-Control")).toContain("private");
    expect(patchRes.headers.get("Vary")).toBe("Cookie");
    expect(await patchRes.json()).toEqual({ enabled: false });
    expect(capturedValues).toEqual([
      { key: "brochure_feature_enabled:sales-1", value: "false" },
    ]);
    expect(mockLogActivity).toHaveBeenCalledTimes(1);
    expect(mockLogActivity).toHaveBeenCalledWith(
      expect.objectContaining({ entityType: "brochure_feature" })
    );
  });

  it("mengizinkan admin mengaktifkan kembali fitur brosur miliknya sendiri dan menolak payload invalid", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "admin-1", name: "Admin", role: "admin" } },
      errorResponse: null,
    });

    const badRes = await PATCH(
      new Request("http://localhost/api/settings/brochure", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: "ya" }),
      })
    );
    expect(badRes.status).toBe(400);

    const capturedValues: Array<{ key: string; value: string }> = [];
    mockInsert.mockReturnValueOnce({
      values: (vals: { key: string; value: string }) => {
        capturedValues.push(vals);
        return {
          onConflictDoUpdate: () => ({
            returning: async () => [{ id: "setting-brochure-2" }],
          }),
        };
      },
    });

    const okRes = await PATCH(
      new Request("http://localhost/api/settings/brochure", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: true }),
      })
    );
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({ enabled: true });
    expect(capturedValues).toEqual([
      { key: "brochure_feature_enabled:admin-1", value: "true" },
    ]);
  });
});

