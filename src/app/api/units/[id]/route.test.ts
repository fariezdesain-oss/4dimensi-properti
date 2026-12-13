import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockRequireApiSession,
  mockTransaction,
  mockDeleteCloudinaryAsset,
} = vi.hoisted(() => ({
  mockRequireApiSession: vi.fn(),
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
    transaction: mockTransaction,
  },
}));

import { DELETE } from "./route";

const UNIT_ID = "22222222-2222-4222-8222-222222222222";
const PROJECT_ID = "11111111-1111-4111-8111-111111111111";

describe("DELETE /api/units/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("menghapus unit dan membersihkan foto unit di Cloudinary setelah transaksi berhasil", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-1", name: "Rina" } },
      errorResponse: null,
    });
    mockDeleteCloudinaryAsset.mockResolvedValue(true);

    mockTransaction.mockImplementation(async (fn) => {
      let selectCall = 0;
      const tx = {
        select: () => {
          selectCall += 1;
          if (selectCall === 1) {
            return {
              from: () => ({
                where: () => ({
                  limit: async () => [
                    {
                      id: UNIT_ID,
                      projectId: PROJECT_ID,
                      blockName: "Blok B",
                      typeName: "36/72",
                    },
                  ],
                }),
              }),
            };
          }
          if (selectCall === 2) {
            return {
              from: () => ({
                where: () => ({
                  limit: async () => [{ name: "Griya Asri" }],
                }),
              }),
            };
          }
          if (selectCall === 3) {
            return {
              from: () => ({
                where: async () => [
                  { cloudinaryPublicId: "data-properti/units/unit-1" },
                ],
              }),
            };
          }
          return {
            from: () => ({
              where: async () => [{ totalAvailable: 0, totalUnits: 0 }],
            }),
          };
        },
        delete: () => ({
          where: async () => undefined,
        }),
        update: () => ({
          set: () => ({
            where: async () => undefined,
          }),
        }),
        insert: () => ({
          values: async () => undefined,
        }),
      };
      return fn(tx);
    });

    const res = await DELETE(
      new Request(`http://localhost/api/units/${UNIT_ID}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: UNIT_ID }) }
    );

    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      ok: boolean;
      projectStatus: string;
      totalAvailable: number;
    };
    expect(json.ok).toBe(true);
    expect(json.projectStatus).toBe("active");
    expect(mockDeleteCloudinaryAsset).toHaveBeenCalledTimes(1);
    expect(mockDeleteCloudinaryAsset).toHaveBeenCalledWith(
      "data-properti/units/unit-1"
    );
  });
});
