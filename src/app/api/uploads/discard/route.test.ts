import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockRequireApiSession, mockDiscardUnreferenced } = vi.hoisted(() => ({
  mockRequireApiSession: vi.fn(),
  mockDiscardUnreferenced: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  requireApiSession: mockRequireApiSession,
}));

vi.mock("@/lib/cloudinary-discard", () => ({
  discardUnreferencedCloudinaryAssets: mockDiscardUnreferenced,
}));

import { POST } from "./route";

describe("POST /api/uploads/discard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "user-1", name: "Sales 1" } },
      errorResponse: null,
    });
    mockDiscardUnreferenced.mockResolvedValue({
      deleted: ["data-properti/covers/c1"],
      skipped: [],
    });
  });

  it("mengembalikan 401 jika tidak memiliki sesi", async () => {
    mockRequireApiSession.mockResolvedValueOnce({
      session: null,
      errorResponse: NextResponse.json(
        { error: "Sesi tidak ditemukan." },
        { status: 401 }
      ),
    });

    const res = await POST(
      new Request("http://localhost/api/uploads/discard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ publicIds: ["data-properti/covers/c1"] }),
      })
    );

    expect(res.status).toBe(401);
    expect(mockDiscardUnreferenced).not.toHaveBeenCalled();
  });

  it("menerima payload application/json dan text/plain (sendBeacon)", async () => {
    const jsonRes = await POST(
      new Request("http://localhost/api/uploads/discard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ publicIds: ["data-properti/covers/c1"] }),
      })
    );
    expect(jsonRes.status).toBe(200);
    expect(await jsonRes.json()).toEqual({
      ok: true,
      deleted: ["data-properti/covers/c1"],
      skipped: [],
    });

    const beaconRes = await POST(
      new Request("http://localhost/api/uploads/discard", {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=UTF-8" },
        body: JSON.stringify({ publicIds: ["data-properti/covers/c1"] }),
      })
    );
    expect(beaconRes.status).toBe(200);
    expect(mockDiscardUnreferenced).toHaveBeenCalledTimes(2);
    expect(mockDiscardUnreferenced).toHaveBeenLastCalledWith(
      ["data-properti/covers/c1"],
      "user-1"
    );
  });

  it("mengembalikan 400 untuk JSON rusak atau array kosong/melebihi 20 item", async () => {
    const badJson = await POST(
      new Request("http://localhost/api/uploads/discard", {
        method: "POST",
        body: "{broken",
      })
    );
    expect(badJson.status).toBe(400);

    const emptyArr = await POST(
      new Request("http://localhost/api/uploads/discard", {
        method: "POST",
        body: JSON.stringify({ publicIds: [] }),
      })
    );
    expect(emptyArr.status).toBe(400);

    const tooMany = await POST(
      new Request("http://localhost/api/uploads/discard", {
        method: "POST",
        body: JSON.stringify({
          publicIds: Array.from(
            { length: 21 },
            (_, i) => `data-properti/covers/c-${i}`
          ),
        }),
      })
    );
    expect(tooMany.status).toBe(400);
    expect(mockDiscardUnreferenced).not.toHaveBeenCalled();
  });
});

