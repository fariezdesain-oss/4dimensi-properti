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
  isSafeProjectAssetPublicId: () => true,
}));

vi.mock("@/db", () => ({
  db: {
    select: () => ({
      from: () => ({
        where: async () => [],
      }),
    }),
    insert: () => ({
      values: () => ({ returning: async () => [{ id: "notif-mock-1" }] }),
    }),
    transaction: mockTransaction,
  },
}));

import { DELETE, PATCH } from "./route";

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
          where: () => ({
            returning: async () => [{ id: UNIT_ID }],
          }),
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

describe("PATCH /api/units/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-1", name: "Rina", email: "rina@sales.id" } },
      errorResponse: null,
    });
  });

  it("menolak edit stok bila unitsAvailable + unitsBooked melebihi unitsTotal tanpa update DB", async () => {
    const mockUpdate = vi.fn();
    mockTransaction.mockImplementation(async (fn) => {
      const tx = {
        select: () => ({
          from: () => ({
            where: () => ({
              limit: () => ({
                for: async () => [
                  {
                    id: UNIT_ID,
                    projectId: PROJECT_ID,
                    blockName: "Blok A",
                    unitCode: "A1",
                    typeName: "36/72",
                    buildingStatus: "siap_huni",
                    unitsTotal: 5,
                    unitsAvailable: 3,
                    unitsBooked: 2,
                    price: "300000000",
                    notes: null,
                  },
                ],
              }),
            }),
          }),
        }),
        update: mockUpdate,
      };
      return fn(tx);
    });

    const res = await PATCH(
      new Request(`http://localhost/api/units/${UNIT_ID}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ unitsAvailable: 4 }),
      }),
      { params: Promise.resolve({ id: UNIT_ID }) }
    );

    expect(res.status).toBe(400);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("menolak photoAssetIds lintas proyek sebelum menjalankan update unit_listings (0 partial commit)", async () => {
    const mockUpdate = vi.fn();
    const ASSET_OTHER_PROJECT = "33333333-3333-4333-8333-333333333333";
    const OTHER_PROJECT_ID = "99999999-9999-4999-8999-999999999999";

    mockTransaction.mockImplementation(async (fn) => {
      let selectCall = 0;
      const tx = {
        select: () => {
          selectCall += 1;
          if (selectCall === 1) {
            return {
              from: () => ({
                where: () => ({
                  limit: () => ({
                    for: async () => [
                      {
                        id: UNIT_ID,
                        projectId: PROJECT_ID,
                        blockName: "Blok A",
                        unitCode: "A1",
                        typeName: "36/72",
                        buildingStatus: "siap_huni",
                        unitsTotal: 5,
                        unitsAvailable: 5,
                        unitsBooked: 0,
                        price: "300000000",
                        notes: null,
                      },
                    ],
                  }),
                }),
              }),
            };
          }
          if (selectCall === 2) {
            return {
              from: () => ({
                innerJoin: () => ({
                  where: () => ({
                    orderBy: async () => [],
                  }),
                }),
              }),
            };
          }
          return {
            from: () => ({
              where: async () => [
                {
                  id: ASSET_OTHER_PROJECT,
                  projectId: OTHER_PROJECT_ID,
                  kind: "unit_photo",
                  label: "Foto Proyek Lain",
                  url: "https://res.cloudinary.com/demo/image/upload/v1/other.webp",
                },
              ],
            }),
          };
        },
        update: mockUpdate,
      };
      return fn(tx);
    });

    const res = await PATCH(
      new Request(`http://localhost/api/units/${UNIT_ID}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          price: 350000000,
          photoAssetIds: [ASSET_OTHER_PROJECT],
        }),
      }),
      { params: Promise.resolve({ id: UNIT_ID }) }
    );

    expect(res.status).toBe(400);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("tidak menimpa unitsTotal atau unitsAvailable saat PATCH hanya mengubah notes", async () => {
    let capturedSet: Record<string, unknown> | null = null;
    mockTransaction.mockImplementation(async (fn) => {
      let selectCall = 0;
      const tx = {
        select: () => {
          selectCall += 1;
          if (selectCall === 1) {
            return {
              from: () => ({
                where: () => ({
                  limit: () => ({
                    for: async () => [
                      {
                        id: UNIT_ID,
                        projectId: PROJECT_ID,
                        blockName: "Blok A",
                        unitCode: "A1",
                        typeName: "36/72",
                        buildingStatus: "siap_huni",
                        unitsTotal: 5,
                        unitsAvailable: 3,
                        unitsBooked: 1,
                        price: "300000000",
                        notes: "lama",
                      },
                    ],
                  }),
                }),
              }),
            };
          }
          if (selectCall === 2) {
            return {
              from: () => ({
                where: () => ({
                  limit: async () => [
                    { name: "Griya Asri", propertyType: "perumahan" },
                  ],
                }),
              }),
            };
          }
          if (selectCall === 3) {
            return {
              from: () => ({
                innerJoin: () => ({
                  where: () => ({
                    orderBy: async () => [],
                  }),
                }),
              }),
            };
          }
          if (selectCall === 4) {
            return {
              from: () => ({
                where: () => ({
                  orderBy: () => ({
                    limit: async () => [],
                  }),
                }),
              }),
            };
          }
          return {
            from: () => ({
              where: async () => [{ totalAvailable: 3, totalUnits: 5 }],
            }),
          };
        },
        update: () => ({
          set: (values: Record<string, unknown>) => {
            if (!capturedSet) capturedSet = values;
            return {
              where: () => ({
                returning: async () => [
                  {
                    id: UNIT_ID,
                    projectId: PROJECT_ID,
                    blockName: "Blok A",
                    unitCode: "A1",
                    typeName: "36/72",
                    buildingStatus: "siap_huni",
                    unitsTotal: 5,
                    unitsAvailable: 3,
                    unitsBooked: 1,
                    price: "300000000",
                    notes: "baru",
                  },
                ],
              }),
            };
          },
        }),
        insert: () => ({
          values: async () => undefined,
        }),
      };
      return fn(tx);
    });

    const res = await PATCH(
      new Request(`http://localhost/api/units/${UNIT_ID}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ notes: "baru" }),
      }),
      { params: Promise.resolve({ id: UNIT_ID }) }
    );

    expect(res.status).toBe(200);
    expect(capturedSet).not.toBeNull();
    expect(capturedSet!).not.toHaveProperty("unitsTotal");
    expect(capturedSet!).not.toHaveProperty("unitsAvailable");
    expect(capturedSet!).toHaveProperty("notes", "baru");
  });
});
