import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockRequireApiSession, mockTransaction, mockSelect } = vi.hoisted(
  () => ({
    mockRequireApiSession: vi.fn(),
    mockTransaction: vi.fn(),
    mockSelect: vi.fn(),
  })
);

vi.mock("@/lib/session", () => ({
  requireApiSession: mockRequireApiSession,
}));

vi.mock("@/db", () => ({
  db: {
    select: mockSelect,
    insert: () => ({
      values: () => ({ returning: async () => [{ id: "notif-mock-1" }] }),
    }),
    transaction: mockTransaction,
  },
}));

import { POST as postSold } from "./route";
import { POST as postUndoSold } from "../undo-sold/route";
import { GET as getHistory } from "../../../history/route";

const PROJ_ID = "22222222-2222-4222-8222-222222222222";
const UNIT_ID = "33333333-3333-4333-8333-333333333333";

describe("API Atomik Sold, Undo-Sold & Riwayat (T-019)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("menolak request tanpa sesi Better Auth dengan HTTP 401", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: null,
      errorResponse: NextResponse.json(
        { error: "Sesi tidak ditemukan. Silakan masuk terlebih dahulu." },
        { status: 401 }
      ),
    });

    const soldRes = await postSold(
      new Request(`http://localhost/api/units/${UNIT_ID}/sold`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: UNIT_ID }) }
    );
    expect(soldRes.status).toBe(401);

    const undoRes = await postUndoSold(
      new Request(`http://localhost/api/units/${UNIT_ID}/undo-sold`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: UNIT_ID }) }
    );
    expect(undoRes.status).toBe(401);

    const histRes = await getHistory(
      new Request("http://localhost/api/history")
    );
    expect(histRes.status).toBe(401);
  });

  it("mengembalikan 409 jika update kondisional units_available > 0 tidak menemukan baris (konkurensi / stok 0)", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-1", name: "Budi" } },
      errorResponse: null,
    });

    mockTransaction.mockImplementation(async (callback) => {
      const tx = {
        update: () => ({
          set: () => ({
            where: () => ({
              // Kondisi SQL WHERE id = $1 AND units_available > 0 gagal -> returning kosong
              returning: async () => [],
            }),
          }),
        }),
        select: () => ({
          from: () => ({
            where: () => ({
              limit: async () => [{ id: UNIT_ID }],
            }),
          }),
        }),
      };
      return callback(tx);
    });

    const res = await postSold(
      new Request(`http://localhost/api/units/${UNIT_ID}/sold`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: UNIT_ID }) }
    );
    expect(res.status).toBe(409);
    const json = (await res.json()) as { error: string };
    expect(json.error).toContain("habis");
  });

  it("mengurangi stok, memicu notifikasi unit_sold & low_stock, dan mengubah status perumahan menjadi sold_out saat stok 0", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-1", name: "Budi Santoso" } },
      errorResponse: null,
    });

    const insertedNotifs: Array<Record<string, unknown>> = [];
    const updatedProjectStatuses: string[] = [];

    mockTransaction.mockImplementation(async (callback) => {
      let selectCall = 0;
      const tx = {
        update: () => ({
          set: (payload: Record<string, unknown>) => ({
            where: () => {
              if ("status" in payload && typeof payload.status === "string") {
                updatedProjectStatuses.push(payload.status);
                return Promise.resolve([]);
              }
              return {
                returning: async () => [
                  {
                    id: UNIT_ID,
                    projectId: PROJ_ID,
                    blockName: "Blok A",
                    typeName: "36/72",
                    buildingStatus: "siap_huni",
                    unitsTotal: 5,
                    unitsAvailable: 0,
                    price: "185000000",
                    notes: null,
                  },
                ],
              };
            },
          }),
        }),
        select: () => ({
          from: () => ({
            where: () => {
              selectCall += 1;
              if (selectCall === 1) {
                return {
                  limit: async () => [{ id: PROJ_ID, name: "Griya Asri" }],
                };
              }
              if (selectCall === 2) {
                // app_settings low_stock_threshold
                return {
                  limit: async () => [{ value: "3" }],
                };
              }
              // syncProjectStatus aggregation (totalAvailable = 0)
              return Promise.resolve([{ totalAvailable: 0, totalUnits: 5 }]);
            },
          }),
        }),
        insert: () => ({
          values: async (vals: unknown) => {
            if (Array.isArray(vals)) {
              for (const row of vals) {
                if (typeof row === "object" && row !== null && "type" in row) {
                  insertedNotifs.push(row as Record<string, unknown>);
                }
              }
            }
            return [];
          },
        }),
      };
      return callback(tx);
    });

    const res = await postSold(
      new Request(`http://localhost/api/units/${UNIT_ID}/sold`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: UNIT_ID }) }
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      unit: { unitsAvailable: number };
      projectStatus: string;
      lowStockTriggered: boolean;
    };
    expect(json.unit.unitsAvailable).toBe(0);
    expect(json.projectStatus).toBe("sold_out");
    expect(json.lowStockTriggered).toBe(true);
    expect(updatedProjectStatuses).toContain("sold_out");
    expect(insertedNotifs.map((n) => n.type)).toEqual([
      "unit_sold",
      "low_stock",
    ]);
  });

  it("menambah stok saat undo-sold dan mengembalikan status perumahan menjadi active", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-2", name: "Rina Kusuma" } },
      errorResponse: null,
    });

    const updatedProjectStatuses: string[] = [];

    mockTransaction.mockImplementation(async (callback) => {
      let selectCall = 0;
      const tx = {
        update: () => ({
          set: (payload: Record<string, unknown>) => ({
            where: () => {
              if ("status" in payload && typeof payload.status === "string") {
                updatedProjectStatuses.push(payload.status);
                return Promise.resolve([]);
              }
              return {
                returning: async () => [
                  {
                    id: UNIT_ID,
                    projectId: PROJ_ID,
                    blockName: "Blok A",
                    typeName: "36/72",
                    buildingStatus: "siap_huni",
                    unitsTotal: 5,
                    unitsAvailable: 1,
                    price: "185000000",
                    notes: null,
                  },
                ],
              };
            },
          }),
        }),
        select: () => ({
          from: () => ({
            where: () => {
              selectCall += 1;
              if (selectCall === 1) {
                return {
                  limit: async () => [{ id: PROJ_ID, name: "Griya Asri" }],
                };
              }
              return Promise.resolve([{ totalAvailable: 1, totalUnits: 5 }]);
            },
          }),
        }),
        insert: () => ({
          values: async () => [],
        }),
      };
      return callback(tx);
    });

    const res = await postUndoSold(
      new Request(`http://localhost/api/units/${UNIT_ID}/undo-sold`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: UNIT_ID }) }
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      unit: { unitsAvailable: number };
      projectStatus: string;
    };
    expect(json.unit.unitsAvailable).toBe(1);
    expect(json.projectStatus).toBe("active");
    expect(updatedProjectStatuses).toContain("active");
  });

  it("GET /api/history mengembalikan feed pelaku & ringkasan terjual 4 minggu", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-1", name: "Budi" } },
      errorResponse: null,
    });

    let callNum = 0;
    mockSelect.mockImplementation(() => {
      callNum += 1;
      if (callNum === 1) {
        return {
          from: () => ({
            leftJoin: () => ({
              where: () => ({
                orderBy: () => ({
                  limit: async () => [
                    {
                      id: "log-1",
                      entityType: "unit",
                      entityId: UNIT_ID,
                      action: "sold",
                      summary: "Menandai 1 unit terjual pada Griya Asri",
                      createdAt: new Date().toISOString(),
                      actorName: "Budi Santoso",
                    },
                  ],
                }),
              }),
            }),
          }),
        };
      }
      if (callNum === 2) {
        return {
          from: () => ({
            innerJoin: () => ({
              where: async () => [
                {
                  unitId: UNIT_ID,
                  action: "sold",
                  occurredAt: new Date(),
                  summary: "Menandai 1 unit terjual pada Griya Asri",
                  currentUnitsBooked: 0,
                },
              ],
            }),
          }),
        };
      }
      return {
        from: () => ({
          where: async () => [{ id: UNIT_ID, projectId: PROJ_ID }],
        }),
      };
    });

    const res = await getHistory(
      new Request("http://localhost/api/history?type=sold")
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      items: Array<{ actorName: string; href: string | null }>;
      weeklySales: Array<{ label: string; total: number }>;
    };
    expect(json.items).toHaveLength(1);
    expect(json.items[0].actorName).toBe("Budi Santoso");
    expect(json.items[0].href).toBe(`/perumahan/${PROJ_ID}/unit`);
    expect(json.weeklySales).toHaveLength(4);
    expect(json.weeklySales[3].total).toBe(1);
  });

  it("menandai unit sebagai Dibooking saat body mengirim status: 'booked' tanpa memicu low_stock bila total perumahan di atas ambang", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-1", name: "Budi Santoso" } },
      errorResponse: null,
    });

    const loggedActions: string[] = [];
    const insertedNotifTypes: string[] = [];

    mockTransaction.mockImplementation(async (callback) => {
      let selectCall = 0;
      const tx = {
        update: () => ({
          set: () => ({
            where: () => ({
              returning: async () => [
                {
                  id: UNIT_ID,
                  projectId: PROJ_ID,
                  blockName: "Blok A",
                  unitCode: "A3",
                  typeName: "40/100",
                  unitsTotal: 1,
                  unitsAvailable: 0,
                  unitsBooked: 1,
                  price: "275000000",
                },
              ],
            }),
          }),
        }),
        select: () => ({
          from: () => ({
            where: () => {
              selectCall += 1;
              if (selectCall === 1) {
                return {
                  limit: async () => [{ id: PROJ_ID, name: "Griya Asri" }],
                };
              }
              if (selectCall === 2) {
                return {
                  limit: async () => [{ value: "3" }],
                };
              }
              // Total seluruh unit perumahan masih 7/10 (> ambang 3)
              return Promise.resolve([{ totalAvailable: 7, totalUnits: 10 }]);
            },
          }),
        }),
        insert: () => ({
          values: async (val: unknown) => {
            if (Array.isArray(val)) {
              for (const row of val) {
                if (typeof row === "object" && row !== null && "type" in row) {
                  insertedNotifTypes.push(String((row as { type: unknown }).type));
                }
              }
            } else if (
              typeof val === "object" &&
              val !== null &&
              "action" in val &&
              typeof (val as { action: unknown }).action === "string"
            ) {
              loggedActions.push((val as { action: string }).action);
            }
          },
        }),
      };
      return callback(tx);
    });

    const res = await postSold(
      new Request(`http://localhost/api/units/${UNIT_ID}/sold`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "booked" }),
      }),
      { params: Promise.resolve({ id: UNIT_ID }) }
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      unit: { unitsAvailable: number; unitsBooked: number };
      lowStockTriggered: boolean;
    };
    expect(json.unit.unitsAvailable).toBe(0);
    expect(json.unit.unitsBooked).toBe(1);
    expect(json.lowStockTriggered).toBe(false);
    expect(loggedActions).toContain("booked");
    expect(insertedNotifTypes).toEqual(["unit_booked"]);
  });
});

