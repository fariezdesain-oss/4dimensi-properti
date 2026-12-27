import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockRequireApiSession, mockSelect, mockSelectDistinct, mockTransaction } =
  vi.hoisted(() => ({
    mockRequireApiSession: vi.fn(),
    mockSelect: vi.fn(),
    mockSelectDistinct: vi.fn(),
    mockTransaction: vi.fn(),
  }));

vi.mock("@/lib/session", () => ({
  requireApiSession: mockRequireApiSession,
}));

vi.mock("@/lib/brochure-feature", () => ({
  isUserBrochureFeatureEnabled: vi.fn(async () => true),
}));

vi.mock("@/db", () => ({
  db: {
    select: mockSelect,
    selectDistinct: mockSelectDistinct,
    insert: () => ({
      values: () => ({ returning: async () => [{ id: "notif-mock-1" }] }),
    }),
    transaction: mockTransaction,
  },
}));

import { GET as getProjects, POST as postProject } from "./route";
import { GET as getProjectFilters } from "./filters/route";
import { POST as postDeveloper } from "../developers/route";

describe("API /api/projects & /api/developers", () => {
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

    const res = await postProject(
      new Request("http://localhost/api/projects", {
        method: "POST",
        body: JSON.stringify({}),
      })
    );
    expect(res.status).toBe(401);

    const devRes = await postDeveloper(
      new Request("http://localhost/api/developers", {
        method: "POST",
        body: JSON.stringify({ name: "PT Test" }),
      })
    );
    expect(devRes.status).toBe(401);
  });

  it("menolak housing_type atau maps_url tidak valid dengan pesan bahasa Indonesia", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "user-1", name: "Rina" } },
      errorResponse: null,
    });

    const badTypeRes = await postProject(
      new Request("http://localhost/api/projects", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Griya Contoh",
          developerId: "11111111-1111-4111-8111-111111111111",
          area: "Bogor",
          housingType: "mewah",
        }),
      })
    );
    expect(badTypeRes.status).toBe(400);
    const badTypeJson = (await badTypeRes.json()) as { error: string };
    expect(badTypeJson.error).toContain("Subsidi");

    const badMapsRes = await postProject(
      new Request("http://localhost/api/projects", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Griya Contoh",
          developerId: "11111111-1111-4111-8111-111111111111",
          area: "Bogor",
          housingType: "subsidi",
          mapsUrl: "https://example.com/bukan-maps",
        }),
      })
    );
    expect(badMapsRes.status).toBe(400);
    const badMapsJson = (await badMapsRes.json()) as { error: string };
    expect(badMapsJson.error).toContain("Google Maps");
  });

  it("mencatat createdBy dari sesi dan menulis activity_log saat membuat perumahan", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-42", name: "Rina" } },
      errorResponse: null,
    });

    mockSelect.mockReturnValue({
      from: () => ({
        where: () => ({
          limit: async () => [
            {
              id: "11111111-1111-4111-8111-111111111111",
              name: "PT Griya Nusantara",
            },
          ],
        }),
      }),
    });

    const insertedValues: Array<Record<string, unknown>> = [];
    mockTransaction.mockImplementation(async (fn) => {
      const tx = {
        insert: () => ({
          values: (val: Record<string, unknown>) => {
            insertedValues.push(val);
            return {
              returning: async () => [
                { id: "proj-99", ...val },
              ],
            };
          },
        }),
      };
      return fn(tx);
    });

    const res = await postProject(
      new Request("http://localhost/api/projects", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Griya Asri Cibinong",
          developerId: "11111111-1111-4111-8111-111111111111",
          area: "Cibinong",
          housingType: "subsidi",
          mapsUrl: "https://maps.app.goo.gl/abc",
        }),
      })
    );

    expect(res.status).toBe(201);
    expect(insertedValues[0]?.createdBy).toBe("sales-42");
    expect(insertedValues[1]?.entityType).toBe("project");
    expect(insertedValues[1]?.actorId).toBe("sales-42");
  });

  it("GET /api/projects memvalidasi query filter Zod & menyaring rentang harga/jenis bangunan serta GET /api/projects/filters mengembalikan daerah unik", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-42", name: "Rina" } },
      errorResponse: null,
    });

    const invalidQueryRes = await getProjects(
      new Request("http://localhost/api/projects?price_min=500000000&price_max=200000000")
    );
    expect(invalidQueryRes.status).toBe(400);
    const errJson = (await invalidQueryRes.json()) as { error: string };
    expect(errJson.error).toContain("Harga minimal");

    let selectCount = 0;
    mockSelect.mockImplementation(() => {
      selectCount += 1;
      if (selectCount === 1) {
        return {
          from: () => ({
            leftJoin: () => ({
              where: () => ({
                orderBy: async () => [
                  {
                    id: "proj-1",
                    name: "Griya Asri",
                    developerId: "dev-1",
                    developerName: "PT Griya",
                    area: "Cibinong",
                    address: null,
                    mapsUrl: null,
                    housingType: "subsidi",
                    status: "active",
                    description: null,
                    coverPhotoId: null,
                    updatedAt: new Date(),
                  },
                  {
                    id: "proj-2",
                    name: "Bumi Indah",
                    developerId: "dev-2",
                    developerName: "PT Bumi",
                    area: "Cibinong",
                    address: null,
                    mapsUrl: null,
                    housingType: "subsidi",
                    status: "active",
                    description: null,
                    coverPhotoId: null,
                    updatedAt: new Date(),
                  },
                ],
              }),
            }),
          }),
        };
      }
      if (selectCount === 2) {
        return {
          from: () => ({
            where: async () => [
              {
                projectId: "proj-1",
                unitsAvailable: 5,
                unitsTotal: 10,
                price: "185000000",
                buildingStatus: "siap_huni",
              },
              {
                projectId: "proj-2",
                unitsAvailable: 4,
                unitsTotal: 10,
                price: "420000000",
                buildingStatus: "indent",
              },
            ],
          }),
        };
      }
      return {
        from: () => ({
          where: async () => [],
        }),
      };
    });

    const filteredRes = await getProjects(
      new Request(
        "http://localhost/api/projects?q=Griya&area=Cibinong&housing_type=subsidi&building_status=siap_huni&availability=tersedia&price_min=100000000&price_max=250000000"
      )
    );
    expect(filteredRes.status).toBe(200);
    const filteredJson = (await filteredRes.json()) as {
      projects: Array<{ id: string }>;
    };
    expect(filteredJson.projects.map((p) => p.id)).toEqual(["proj-1"]);

    mockSelectDistinct.mockReturnValue({
      from: () => ({
        orderBy: async () => [
          { area: "Cibinong" },
          { area: "Depok" },
          { area: "  " },
        ],
      }),
    });

    const filtersRes = await getProjectFilters(
      new Request("http://localhost/api/projects/filters")
    );
    expect(filtersRes.status).toBe(200);
    const filtersJson = (await filtersRes.json()) as { areas: string[] };
    expect(filtersJson.areas).toEqual(["Cibinong", "Depok"]);
  });

  it("POST /api/projects menyimpan coverPhoto dan keterangan metode pembayaran serta filter terjual mengecualikan proyek 0 unit", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-77", name: "Budi" } },
      errorResponse: null,
    });

    mockSelect.mockReturnValue({
      from: () => ({
        where: () => ({
          limit: async () => [
            {
              id: "11111111-1111-4111-8111-111111111111",
              name: "PT Griya Nusantara",
            },
          ],
        }),
      }),
    });

    const insertedPayloads: Array<unknown> = [];
    let updatedCoverId: unknown = null;

    mockTransaction.mockImplementation(async (fn) => {
      const tx = {
        insert: () => ({
          values: (val: unknown) => {
            insertedPayloads.push(val);
            const obj = {
              returning: async () => [{ id: "created-1", ...(val as object) }],
            };
            return obj;
          },
        }),
        update: () => ({
          set: (val: { coverPhotoId?: unknown }) => {
            updatedCoverId = val.coverPhotoId ?? null;
            return {
              where: async () => undefined,
            };
          },
        }),
      };
      return fn(tx);
    });

    const createRes = await postProject(
      new Request("http://localhost/api/projects", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Griya Mandiri",
          developerId: "11111111-1111-4111-8111-111111111111",
          area: "Depok",
          housingType: "komersil",
          coverPhoto: {
            cloudinaryPublicId: "data-properti/covers/sample-cover",
            url: "https://res.cloudinary.com/demo/image/upload/sample.jpg",
            width: 1200,
            height: 800,
            sortOrder: 0,
            isCover: true,
          },
          paymentMethods: ["kpr", "cash"],
          paymentNotes: "KPR BTN atau Cash Keras",
        }),
      })
    );

    expect(createRes.status).toBe(201);
    expect(updatedCoverId).toBe("created-1");
    expect(Array.isArray(insertedPayloads[2])).toBe(true);
    const paymentRows = insertedPayloads[2] as Array<{
      method: string;
      notes: string | null;
    }>;
    expect(paymentRows.map((p) => p.method)).toEqual(["kpr", "cash"]);
    expect(paymentRows[0]?.notes).toBe("KPR BTN atau Cash Keras");

    let selectCount = 0;
    mockSelect.mockImplementation(() => {
      selectCount += 1;
      if (selectCount === 1) {
        return {
          from: () => ({
            leftJoin: () => ({
              where: () => ({
                orderBy: async () => [
                  {
                    id: "proj-empty",
                    name: "Griya Baru Kosong",
                    developerId: "dev-1",
                    developerName: "PT Griya",
                    area: "Depok",
                    address: null,
                    mapsUrl: null,
                    housingType: "subsidi",
                    status: "active",
                    description: null,
                    coverPhotoId: null,
                    updatedAt: new Date(),
                  },
                ],
              }),
            }),
          }),
        };
      }
      return {
        from: () => ({
          where: async () => [],
        }),
      };
    });

    const soldFilterRes = await getProjects(
      new Request("http://localhost/api/projects?availability=terjual")
    );
    expect(soldFilterRes.status).toBe(200);
    const soldFilterJson = (await soldFilterRes.json()) as {
      projects: Array<{ id: string }>;
    };
    expect(soldFilterJson.projects).toEqual([]);
  });

  it("memfilter perumahan dengan unit dibooking saat availability=dibooking", async () => {
    let selectCount = 0;
    mockSelect.mockImplementation(() => {
      selectCount += 1;
      if (selectCount === 1) {
        return {
          from: () => ({
            leftJoin: () => ({
              where: () => ({
                orderBy: async () => [
                {
                  id: "proj-booked",
                  name: "Griya Dibooking",
                  developerId: "dev-1",
                  developerName: "PT Griya",
                  area: "Mertoyudan",
                  address: null,
                  mapsUrl: null,
                  housingType: "komersil",
                  status: "active",
                  description: null,
                  coverPhotoId: null,
                  updatedAt: new Date(),
                },
                {
                  id: "proj-free",
                  name: "Griya Kosong Booking",
                  developerId: "dev-1",
                  developerName: "PT Griya",
                  area: "Muntilan",
                  address: null,
                  mapsUrl: null,
                  housingType: "subsidi",
                  status: "active",
                  description: null,
                  coverPhotoId: null,
                  updatedAt: new Date(),
                },
              ],
              }),
            }),
          }),
        };
      }
      if (selectCount === 2) {
        return {
          from: () => ({
            where: async () => [
              {
                projectId: "proj-booked",
                unitsAvailable: 2,
                unitsBooked: 1,
                unitsTotal: 3,
                price: "350000000",
                buildingStatus: "siap_huni",
              },
              {
                projectId: "proj-free",
                unitsAvailable: 4,
                unitsBooked: 0,
                unitsTotal: 4,
                price: "180000000",
                buildingStatus: "siap_bangun",
              },
            ],
          }),
        };
      }
      return {
        from: () => ({
          where: async () => [],
        }),
      };
    });

    const res = await getProjects(
      new Request("http://localhost/api/projects?availability=dibooking")
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      projects: Array<{ id: string; unitsBooked: number }>;
    };
    expect(json.projects.map((p) => p.id)).toEqual(["proj-booked"]);
    expect(json.projects[0]?.unitsBooked).toBe(1);
  });
});

