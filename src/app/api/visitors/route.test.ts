import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockRequireApiSession, mockGetOwnerVisitorReport } = vi.hoisted(() => ({
  mockRequireApiSession: vi.fn(),
  mockGetOwnerVisitorReport: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  requireApiSession: mockRequireApiSession,
}));

vi.mock("@/lib/public-visits", () => ({
  getOwnerVisitorReport: mockGetOwnerVisitorReport,
}));

import { GET } from "./route";

describe("GET /api/visitors", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("menolak request tanpa sesi dengan HTTP 401", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: null,
      errorResponse: NextResponse.json(
        { error: "Sesi tidak ditemukan." },
        { status: 401 }
      ),
    });

    const res = await GET(new Request("http://localhost/api/visitors"));
    expect(res.status).toBe(401);
    expect(mockGetOwnerVisitorReport).not.toHaveBeenCalled();
  });

  it("mengisolasi laporan pengunjung sesuai session.user.id dengan header private no-store", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-owner-a", name: "Sales A" } },
      errorResponse: null,
    });
    mockGetOwnerVisitorReport.mockResolvedValue({
      todayWib: "2026-12-23",
      range: { from: "2026-12-17", to: "2026-12-23" },
      summary: {
        todayCount: 2,
        rangeTotal: 5,
        catalogCount: 3,
        projectCount: 2,
        mobileCount: 4,
        desktopCount: 1,
        otherDeviceCount: 0,
      },
      links: [],
      items: [],
    });

    const res = await GET(
      new Request(
        "http://localhost/api/visitors?type=catalog&from=2026-12-17&to=2026-12-23&limit=50"
      )
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe(
      "private, no-store, must-revalidate"
    );
    expect(res.headers.get("Vary")).toBe("Cookie");
    expect(mockGetOwnerVisitorReport).toHaveBeenCalledWith({
      ownerId: "sales-owner-a",
      type: "catalog",
      from: "2026-12-17",
      to: "2026-12-23",
      targetKey: null,
      limit: 50,
    });
  });
});
