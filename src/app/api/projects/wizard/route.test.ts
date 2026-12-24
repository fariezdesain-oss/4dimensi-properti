import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockRequireApiSession, mockTransaction } = vi.hoisted(() => ({
  mockRequireApiSession: vi.fn(),
  mockTransaction: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  requireApiSession: mockRequireApiSession,
}));

vi.mock("@/db", () => ({
  db: {
    select: vi.fn(),
    insert: () => ({
      values: () => ({ returning: async () => [{ id: "notif-mock-1" }] }),
    }),
    transaction: mockTransaction,
  },
}));

import { POST as postWizard } from "./route";
import { POST as postUnit } from "../[id]/units/route";
import { PATCH as patchUnit } from "../../units/[id]/route";
import { PUT as putPayments } from "../[id]/payments/route";

const DEV_ID = "11111111-1111-4111-8111-111111111111";
const PROJ_ID = "22222222-2222-4222-8222-222222222222";
const UNIT_ID = "33333333-3333-4333-8333-333333333333";

describe("API Unit, Pembayaran & Wizard 3 Langkah (T-018)", () => {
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

    const wizardRes = await postWizard(
      new Request("http://localhost/api/projects/wizard", {
        method: "POST",
        body: JSON.stringify({}),
      })
    );
    expect(wizardRes.status).toBe(401);

    const unitRes = await postUnit(
      new Request(`http://localhost/api/projects/${PROJ_ID}/units`, {
        method: "POST",
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ id: PROJ_ID }) }
    );
    expect(unitRes.status).toBe(401);

    const patchRes = await patchUnit(
      new Request(`http://localhost/api/units/${UNIT_ID}`, {
        method: "PATCH",
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ id: UNIT_ID }) }
    );
    expect(patchRes.status).toBe(401);

    const payRes = await putPayments(
      new Request(`http://localhost/api/projects/${PROJ_ID}/payments`, {
        method: "PUT",
        body: JSON.stringify({ payments: [] }),
      }),
      { params: Promise.resolve({ id: PROJ_ID }) }
    );
    expect(payRes.status).toBe(401);
  });

  it("menolak stok melebihi total unit dan mengizinkan blockName & price bernilai null", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-1", name: "Budi" } },
      errorResponse: null,
    });

    const invalidUnitRes = await postWizard(
      new Request("http://localhost/api/projects/wizard", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          project: {
            name: "Griya Asri",
            developerId: DEV_ID,
            area: "Cibinong",
            housingType: "subsidi",
          },
          units: [
            {
              blockName: null,
              typeName: "36/72",
              buildingStatus: "siap_huni",
              unitsTotal: 5,
              unitsAvailable: 8,
              price: null,
            },
          ],
          payments: [{ method: "kpr" }],
        }),
      })
    );
    expect(invalidUnitRes.status).toBe(400);
    const errJson = (await invalidUnitRes.json()) as { error: string };
    expect(errJson.error).toContain("melebihi jumlah total");
  });

  it("menyimpan wizard 3 langkah secara atomik dalam 1 transaksi DB dan mencatat activity_log", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-1", name: "Budi" } },
      errorResponse: null,
    });

    const insertedTables: string[] = [];

    mockTransaction.mockImplementation(async (callback) => {
      const tx = {
        select: () => ({
          from: () => ({
            where: () => ({
              limit: async () => [{ id: DEV_ID, name: "PT Graha" }],
            }),
          }),
        }),
        insert: (table: { [key: symbol]: string }) => {
          const tableKeys = Object.getOwnPropertySymbols(table);
          const nameSym = tableKeys.find((s) => s.toString().includes("Name"));
          if (nameSym) {
            insertedTables.push(String(table[nameSym]));
          }
          return {
            values: (vals: unknown) => ({
              returning: async () => {
                if (Array.isArray(vals)) {
                  return vals.map((v, idx) => ({
                    id: idx === 0 ? UNIT_ID : `row-${idx}`,
                    ...(v as Record<string, unknown>),
                  }));
                }
                return [
                  {
                    id: PROJ_ID,
                    ...(vals as Record<string, unknown>),
                  },
                ];
              },
            }),
          };
        },
        update: () => ({
          set: () => ({
            where: async () => [],
          }),
        }),
      };
      return callback(tx);
    });

    const res = await postWizard(
      new Request("http://localhost/api/projects/wizard", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          project: {
            name: "Griya Asri",
            developerId: DEV_ID,
            area: "Cibinong",
            housingType: "subsidi",
          },
          units: [
            {
              blockName: null,
              typeName: "36/72",
              buildingStatus: "siap_huni",
              unitsTotal: 10,
              unitsAvailable: 6,
              price: null,
            },
          ],
          payments: [
            {
              method: "kpr",
              unitIndex: 0,
              downPayment: 2000000,
              tenorMonths: 240,
            },
          ],
        }),
      })
    );

    expect(res.status).toBe(201);
    const json = (await res.json()) as {
      project: { status: string };
      units: Array<{ blockName: string | null; price: number | null }>;
      payments: Array<{ unitListingId: string | null }>;
    };
    expect(json.project.status).toBe("active");
    expect(json.units[0].blockName).toBeNull();
    expect(json.units[0].price).toBeNull();
    expect(json.payments[0].unitListingId).toBe(UNIT_ID);
    expect(mockTransaction).toHaveBeenCalledTimes(1);
    expect(insertedTables.length).toBeGreaterThanOrEqual(4);
  });

  it("menolak PATCH /api/units/[id] jika stok baru melebihi unitsTotal unit tersimpan", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-1", name: "Budi" } },
      errorResponse: null,
    });

    mockTransaction.mockImplementation(async (callback) => {
      const tx = {
        select: () => ({
          from: () => ({
            where: () => ({
              limit: () => ({
                for: async () => [
                  {
                    id: UNIT_ID,
                    projectId: PROJ_ID,
                    blockName: "Blok A",
                    typeName: "36/72",
                    buildingStatus: "siap_huni",
                    unitsTotal: 5,
                    unitsAvailable: 3,
                    unitsBooked: 0,
                    price: "185000000",
                    notes: null,
                  },
                ],
              }),
            }),
          }),
        }),
      };
      return callback(tx);
    });

    const res = await patchUnit(
      new Request(`http://localhost/api/units/${UNIT_ID}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ unitsAvailable: 9 }),
      }),
      { params: Promise.resolve({ id: UNIT_ID }) }
    );
    expect(res.status).toBe(400);
    const json = (await res.json()) as { error: string };
    expect(json.error).toContain("melebihi jumlah total");
  });
});

