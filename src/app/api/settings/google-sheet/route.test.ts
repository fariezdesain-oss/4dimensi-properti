import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockRequireApiSession,
  mockInsert,
  mockDelete,
  mockLogActivity,
} = vi.hoisted(() => ({
  mockRequireApiSession: vi.fn(),
  mockInsert: vi.fn(),
  mockDelete: vi.fn(),
  mockLogActivity: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  requireApiSession: mockRequireApiSession,
}));

vi.mock("@/db", () => ({
  db: {
    insert: mockInsert,
    delete: mockDelete,
  },
}));

vi.mock("@/lib/activity", () => ({
  logActivity: mockLogActivity,
}));

import { PATCH } from "./route";

const VALID_SHEET_ID = "1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms";

describe("PATCH /api/settings/google-sheet", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-1", role: "sales" } },
      errorResponse: null,
    });
    mockInsert.mockReturnValue({
      values: () => ({
        onConflictDoUpdate: () => ({
          returning: async () => [{ id: "setting-sheet-1" }],
        }),
      }),
    });
    mockDelete.mockReturnValue({
      where: async () => [],
    });
  });

  it("menyimpan Sheet ID yang diekstrak dari URL Google Sheets untuk akun sales", async () => {
    const res = await PATCH(
      new Request("http://localhost/api/settings/google-sheet", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sheetUrlOrId: `https://docs.google.com/spreadsheets/d/${VALID_SHEET_ID}/edit`,
        }),
      })
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toEqual({ ok: true, googleSheetId: VALID_SHEET_ID });
    expect(mockInsert).toHaveBeenCalledTimes(1);
    expect(mockLogActivity).toHaveBeenCalledTimes(1);
  });

  it("menolak URL atau ID Google Sheet yang tidak valid dengan HTTP 400", async () => {
    const res = await PATCH(
      new Request("http://localhost/api/settings/google-sheet", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sheetUrlOrId: "https://example.com/bukan-sheet" }),
      })
    );
    expect(res.status).toBe(400);
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it("menghapus tautan Google Sheet pribadi saat input dikosongkan", async () => {
    const res = await PATCH(
      new Request("http://localhost/api/settings/google-sheet", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sheetUrlOrId: "" }),
      })
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toEqual({ ok: true, googleSheetId: null });
    expect(mockDelete).toHaveBeenCalledTimes(1);
  });
});
