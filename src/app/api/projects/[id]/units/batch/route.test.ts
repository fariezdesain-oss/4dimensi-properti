import { beforeEach, describe, expect, it, vi } from "vitest";

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_PROJECT_ID = "22222222-2222-4222-8222-222222222222";
const PHOTO_ID = "33333333-3333-4333-8333-333333333333";
const FP_ID = "44444444-4444-4444-8444-444444444444";

const mocks = vi.hoisted(() => ({
  requireApiSession: vi.fn(),
  transaction: vi.fn(),
  logActivity: vi.fn(),
  syncProjectStatus: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  requireApiSession: mocks.requireApiSession,
}));
vi.mock("@/lib/activity", () => ({
  logActivity: mocks.logActivity,
}));
vi.mock("@/lib/project-status", () => ({
  serializeUnitListing: (row: Record<string, unknown>) => ({
    ...row,
    price: row.price !== null && row.price !== undefined ? Number(row.price) : null,
  }),
  syncProjectStatus: mocks.syncProjectStatus,
}));
vi.mock("@/db", () => ({
  db: {
    insert: () => ({
      values: () => ({ returning: async () => [{ id: "notif-mock-1" }] }),
    }),
    transaction: mocks.transaction,
  },
}));

import { POST } from "./route";

function makeTxMock(opts: {
  existingBlocks?: Array<string | null>;
  existingUnits?: Array<{ blockName: string | null; unitCode?: string | null }>;
  assets?: Array<{
    id: string;
    projectId: string;
    kind: "unit_photo" | "floor_plan";
    label: string | null;
    url: string;
  }>;
}) {
  let selectCall = 0;
  const insertValues = vi.fn();
  const existingRows =
    opts.existingUnits !== undefined
      ? opts.existingUnits.map((u) => ({
          blockName: u.blockName,
          unitCode: u.unitCode ?? null,
        }))
      : (opts.existingBlocks ?? []).map((blockName) => ({
          blockName,
          unitCode: null,
        }));

  const tx = {
    select: () => ({
      from: () => ({
        where: () => {
          selectCall += 1;
          if (selectCall === 1) {
            return {
              limit: async () => [{ id: PROJECT_ID, name: "Griya Asri" }],
            };
          }
          if (selectCall === 2) {
            return Promise.resolve(existingRows);
          }
          return Promise.resolve(opts.assets ?? []);
        },
      }),
    }),
    insert: () => ({
      values: (vals: unknown) => {
        insertValues(vals);
        return {
          returning: async () =>
            Array.isArray(vals)
              ? vals.map((v, idx) => ({
                  id: `00000000-0000-4000-8000-00000000000${idx + 1}`,
                  ...(v as Record<string, unknown>),
                }))
              : [],
        };
      },
    }),
  };

  return { tx, insertValues };
}

describe("POST /api/projects/[id]/units/batch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireApiSession.mockResolvedValue({
      session: { user: { id: "user-1", name: "Sales A" } },
      errorResponse: null,
    });
    mocks.syncProjectStatus.mockResolvedValue({
      status: "active",
      totalAvailable: 2,
      totalUnits: 2,
    });
    mocks.logActivity.mockResolvedValue(undefined);
  });

  it("creates individual 1-per-1 units with shared photo & floor plan assets", async () => {
    const { tx, insertValues } = makeTxMock({
      existingBlocks: ["Blok A"],
      assets: [
        {
          id: PHOTO_ID,
          projectId: PROJECT_ID,
          kind: "unit_photo",
          label: "Tampak",
          url: "https://res.cloudinary.com/demo/image/upload/v1/foto.webp",
        },
        {
          id: FP_ID,
          projectId: PROJECT_ID,
          kind: "floor_plan",
          label: "Denah 1",
          url: "https://res.cloudinary.com/demo/image/upload/v1/denah.webp",
        },
      ],
    });
    mocks.transaction.mockImplementation(async (cb: (t: unknown) => unknown) =>
      cb(tx)
    );

    const req = new Request(`http://localhost/api/projects/${PROJECT_ID}/units/batch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        units: [
          {
            blockName: "Blok B",
            unitCode: "B1",
            typeName: "40/100",
            buildingStatus: "siap_bangun",
            price: "260.000.000",
            photoAssetIds: [PHOTO_ID],
            floorPlanAssetIds: [FP_ID],
          },
          {
            blockName: "Blok B",
            unitCode: "B2",
            typeName: "40/100",
            buildingStatus: "siap_bangun",
            price: "265.000.000",
            photoAssetIds: [PHOTO_ID],
            floorPlanAssetIds: [FP_ID],
          },
        ],
      }),
    });

    const res = await POST(req, { params: Promise.resolve({ id: PROJECT_ID }) });
    const data = (await res.json()) as { count: number; units: Array<{ unitsTotal: number; floorPlans: unknown[] }> };

    expect(res.status).toBe(201);
    expect(data.count).toBe(2);
    expect(data.units[0].unitsTotal).toBe(1);
    expect(data.units[0].floorPlans).toHaveLength(1);
    expect(insertValues).toHaveBeenCalledTimes(2);
  });

  it("rejects duplicate block name against existing project blocks with 409", async () => {
    const { tx } = makeTxMock({ existingBlocks: ["Blok A"] });
    mocks.transaction.mockImplementation(async (cb: (t: unknown) => unknown) =>
      cb(tx)
    );

    const req = new Request(`http://localhost/api/projects/${PROJECT_ID}/units/batch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        units: [
          {
            blockName: "blok a",
            typeName: "36/72",
            buildingStatus: "siap_bangun",
          },
        ],
      }),
    });

    const res = await POST(req, { params: Promise.resolve({ id: PROJECT_ID }) });
    const data = (await res.json()) as { error: string; blockErrors: Record<string, string> };

    expect(res.status).toBe(409);
    expect(data.error).toContain("sudah tersedia");
    expect(data.blockErrors["0"]).toContain("sudah tersedia");
  });

  it("rejects assets belonging to a different project with 400", async () => {
    const { tx } = makeTxMock({
      existingBlocks: [],
      assets: [
        {
          id: PHOTO_ID,
          projectId: OTHER_PROJECT_ID,
          kind: "unit_photo",
          label: "Tampak Lain",
          url: "https://res.cloudinary.com/demo/image/upload/v1/other.webp",
        },
      ],
    });
    mocks.transaction.mockImplementation(async (cb: (t: unknown) => unknown) =>
      cb(tx)
    );

    const req = new Request(`http://localhost/api/projects/${PROJECT_ID}/units/batch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        units: [
          {
            blockName: "Blok C",
            typeName: "45/90",
            buildingStatus: "siap_huni",
            photoAssetIds: [PHOTO_ID],
          },
        ],
      }),
    });

    const res = await POST(req, { params: Promise.resolve({ id: PROJECT_ID }) });
    const data = (await res.json()) as { error: string };

    expect(res.status).toBe(400);
    expect(data.error).toContain("bukan milik perumahan ini");
  });

  it("allows appending into an existing block when allowExistingBlock is true and normalizes casing", async () => {
    const { tx, insertValues } = makeTxMock({ existingBlocks: ["Blok A"] });
    mocks.transaction.mockImplementation(async (cb: (t: unknown) => unknown) =>
      cb(tx)
    );

    const req = new Request(`http://localhost/api/projects/${PROJECT_ID}/units/batch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        allowExistingBlock: true,
        units: [
          {
            blockName: "blok a",
            unitCode: "A5",
            typeName: "40/100",
            buildingStatus: "siap_bangun",
          },
        ],
      }),
    });

    const res = await POST(req, { params: Promise.resolve({ id: PROJECT_ID }) });
    const data = (await res.json()) as {
      count: number;
      units: Array<{ blockName: string | null }>;
    };

    expect(res.status).toBe(201);
    expect(data.count).toBe(1);
    expect(data.units[0].blockName).toBe("Blok A");
    expect(insertValues).toHaveBeenCalledTimes(1);
  });

  it("rejects duplicate unitCode against existing DB unit in the same block with 409", async () => {
    const { tx } = makeTxMock({
      existingUnits: [{ blockName: "Blok A", unitCode: "A5" }],
    });
    mocks.transaction.mockImplementation(async (cb: (t: unknown) => unknown) =>
      cb(tx)
    );

    const req = new Request(`http://localhost/api/projects/${PROJECT_ID}/units/batch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        allowExistingBlock: true,
        units: [
          {
            blockName: "blok a",
            unitCode: "a5",
            typeName: "40/100",
            buildingStatus: "siap_bangun",
          },
        ],
      }),
    });

    const res = await POST(req, { params: Promise.resolve({ id: PROJECT_ID }) });
    const data = (await res.json()) as {
      error: string;
      unitCodeErrors: Record<string, string>;
    };

    expect(res.status).toBe(409);
    expect(data.error).toContain("sudah ada");
    expect(data.unitCodeErrors["0"]).toContain("sudah ada");
  });

  it("rejects duplicate unitCode within the same batch request with 409", async () => {
    const { tx } = makeTxMock({ existingUnits: [] });
    mocks.transaction.mockImplementation(async (cb: (t: unknown) => unknown) =>
      cb(tx)
    );

    const req = new Request(`http://localhost/api/projects/${PROJECT_ID}/units/batch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        units: [
          {
            blockName: "Blok A",
            unitCode: "A6",
            typeName: "40/100",
            buildingStatus: "siap_bangun",
          },
          {
            blockName: "Blok A",
            unitCode: "a6",
            typeName: "40/100",
            buildingStatus: "siap_bangun",
          },
        ],
      }),
    });

    const res = await POST(req, { params: Promise.resolve({ id: PROJECT_ID }) });
    const data = (await res.json()) as {
      error: string;
      unitCodeErrors: Record<string, string>;
    };

    expect(res.status).toBe(409);
    expect(data.error).toContain("duplikat");
    expect(data.unitCodeErrors["1"]).toContain("duplikat");
  });

  it("allows the same unitCode on a different block", async () => {
    const { tx } = makeTxMock({
      existingUnits: [{ blockName: "Blok A", unitCode: "A1" }],
    });
    mocks.transaction.mockImplementation(async (cb: (t: unknown) => unknown) =>
      cb(tx)
    );

    const req = new Request(`http://localhost/api/projects/${PROJECT_ID}/units/batch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        units: [
          {
            blockName: "Blok B",
            unitCode: "A1",
            typeName: "40/100",
            buildingStatus: "siap_bangun",
          },
        ],
      }),
    });

    const res = await POST(req, { params: Promise.resolve({ id: PROJECT_ID }) });
    expect(res.status).toBe(201);
  });

  it("allows multiple units with null unitCode in the same block", async () => {
    const { tx } = makeTxMock({ existingUnits: [] });
    mocks.transaction.mockImplementation(async (cb: (t: unknown) => unknown) =>
      cb(tx)
    );

    const req = new Request(`http://localhost/api/projects/${PROJECT_ID}/units/batch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        units: [
          {
            blockName: "Blok B",
            unitCode: null,
            typeName: "40/100",
            buildingStatus: "siap_bangun",
          },
          {
            blockName: "Blok B",
            unitCode: null,
            typeName: "40/100",
            buildingStatus: "siap_bangun",
          },
        ],
      }),
    });

    const res = await POST(req, { params: Promise.resolve({ id: PROJECT_ID }) });
    expect(res.status).toBe(201);
  });
});
