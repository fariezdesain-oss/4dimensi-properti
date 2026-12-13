import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockRequireApiSession,
  mockSelect,
  mockTransaction,
  mockDeleteCloudinaryAsset,
} = vi.hoisted(() => ({
  mockRequireApiSession: vi.fn(),
  mockSelect: vi.fn(),
  mockTransaction: vi.fn(),
  mockDeleteCloudinaryAsset: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  requireApiSession: mockRequireApiSession,
}));

vi.mock("@/lib/cloudinary", () => ({
  deleteCloudinaryAsset: mockDeleteCloudinaryAsset,
}));

vi.mock("@/db", () => ({
  db: {
    select: mockSelect,
    transaction: mockTransaction,
  },
}));

import { DELETE } from "./route";

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";

describe("DELETE /api/projects/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("menghapus foto Cloudinary terkait setelah transaksi hapus perumahan berhasil", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-1", name: "Rina" } },
      errorResponse: null,
    });

    mockSelect.mockReturnValue({
      from: () => ({
        where: () => ({
          limit: async () => [{ id: PROJECT_ID, name: "Griya Asri" }],
        }),
      }),
    });

    mockDeleteCloudinaryAsset.mockResolvedValue(true);

    mockTransaction.mockImplementation(async (fn) => {
      const tx = {
        select: () => ({
          from: () => ({
            where: async () => [
              { cloudinaryPublicId: "data-properti/foto-1" },
              { cloudinaryPublicId: "data-properti/foto-2" },
            ],
          }),
        }),
        delete: () => ({
          where: async () => undefined,
        }),
        insert: () => ({
          values: async () => undefined,
        }),
      };
      return fn(tx);
    });

    const res = await DELETE(
      new Request(`http://localhost/api/projects/${PROJECT_ID}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: PROJECT_ID }) }
    );

    expect(res.status).toBe(200);
    expect(mockDeleteCloudinaryAsset).toHaveBeenCalledTimes(2);
    expect(mockDeleteCloudinaryAsset).toHaveBeenCalledWith(
      "data-properti/foto-1"
    );
    expect(mockDeleteCloudinaryAsset).toHaveBeenCalledWith(
      "data-properti/foto-2"
    );
  });
});
