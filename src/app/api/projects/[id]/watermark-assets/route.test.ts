import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  photos,
  projectBrochures,
  projectUnitAssets,
  projects,
  unitListings,
} from "@/db/schema";

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";
const OLD_ID = `data-properti/${PROJECT_ID}/old-photo`;
const NEW_ID = `data-properti/${PROJECT_ID}/new-photo`;
const OLD_URL = `https://res.cloudinary.com/demo/image/upload/v1/${OLD_ID}.webp`;
const NEW_URL = `https://res.cloudinary.com/demo/image/upload/v2/${NEW_ID}.webp`;

const state = {
  sessionError: null as Response | null,
  projectRow: {
    id: PROJECT_ID,
    name: "Griya Asri",
    siteplanPublicId: null as string | null,
    siteplanUrl: null as string | null,
    siteplanWatermarked: false,
  } as {
    id: string;
    name: string;
    siteplanPublicId: string | null;
    siteplanUrl: string | null;
    siteplanWatermarked: boolean;
  } | null,
  units: [{ id: "u-1" }] as Array<{ id: string }>,
  photoRows: [{ id: "p-1", url: OLD_URL }] as Array<{ id: string; url: string }>,
  unitAssetRows: [{ id: "a-1", url: OLD_URL }] as Array<{ id: string; url: string }>,
  brochureRows: [
    {
      id: "b-1",
      config: { assets: { heroPhotoUrl: OLD_URL } },
    },
  ] as Array<{ id: string; config: Record<string, unknown> }>,
  remainingPhotos: [] as Array<{ id: string }>,
  remainingUnitAssets: [] as Array<{ id: string }>,
  remainingSiteplan: [] as Array<{ id: string }>,
  updatedTables: [] as unknown[],
  deletedCloudinaryIds: [] as string[],
  loggedActivities: [] as Array<{ summary: string }>,
  realtimeEvents: [] as Array<{ entityType: string; entityId: string }>,
  clearedCacheCount: 0,
};

function makeSelectChain(resolveValue: () => unknown) {
  const chain = {
    from: vi.fn(() => chain),
    where: vi.fn(() => chain),
    orderBy: vi.fn(() => chain),
    limit: vi.fn(async () => resolveValue()),
    then: (onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
      Promise.resolve(resolveValue()).then(onFulfilled, onRejected),
  };
  return chain;
}

const mockDb = {
  select: vi.fn(() => {
    const chain = {
      from: vi.fn((table: unknown) => {
        const resolve = () => {
          if (table === projects) {
            return state.remainingSiteplan;
          }
          if (table === photos) {
            return state.remainingPhotos;
          }
          if (table === projectUnitAssets) {
            return state.remainingUnitAssets;
          }
          return [];
        };
        return makeSelectChain(resolve).from();
      }),
    };
    return chain;
  }),
  transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => {
    const tx = {
      select: vi.fn(() => ({
        from: vi.fn((table: unknown) => {
          const resolve = () => {
            if (table === projects) {
              return state.projectRow ? [state.projectRow] : [];
            }
            if (table === unitListings) return state.units;
            if (table === photos) return state.photoRows;
            if (table === projectUnitAssets) return state.unitAssetRows;
            if (table === projectBrochures) return state.brochureRows;
            return [];
          };
          return makeSelectChain(resolve).from();
        }),
      })),
      update: vi.fn((table: unknown) => {
        state.updatedTables.push(table);
        return {
          set: vi.fn(() => ({
            where: vi.fn(async () => []),
          })),
        };
      }),
    };
    return cb(tx);
  }),
};

vi.mock("@/db", () => ({ db: mockDb }));
vi.mock("@/lib/session", () => ({
  requireApiSession: vi.fn(async () =>
    state.sessionError
      ? { session: null, errorResponse: state.sessionError }
      : {
          session: { user: { id: "user-1", role: "sales" } },
          errorResponse: null,
        }
  ),
}));
vi.mock("@/lib/cloudinary", async () => {
  const actual = await vi.importActual<typeof import("@/lib/cloudinary")>(
    "@/lib/cloudinary"
  );
  return {
    ...actual,
    isOwnedCloudinaryUrl: vi.fn((url: string) =>
      url.startsWith("https://res.cloudinary.com/demo/image/upload/")
    ),
    deleteCloudinaryAsset: vi.fn(async (publicId: string) => {
      state.deletedCloudinaryIds.push(publicId);
      return true;
    }),
  };
});
vi.mock("@/lib/activity", () => ({
  logActivity: vi.fn(async (params: { summary: string }) => {
    state.loggedActivities.push({ summary: params.summary });
  }),
}));
vi.mock("@/lib/mcp-cache", () => ({
  clearMcpReadCache: vi.fn(() => {
    state.clearedCacheCount += 1;
  }),
}));
vi.mock("@/lib/realtime-bus", () => ({
  publishRealtimeDataChange: vi.fn((event: { entityType: string; entityId: string }) => {
    state.realtimeEvents.push({ entityType: event.entityType, entityId: event.entityId });
  }),
}));

const { POST } = await import("./route");

describe("POST /api/projects/[id]/watermark-assets", () => {
  beforeEach(() => {
    state.sessionError = null;
    state.projectRow = {
      id: PROJECT_ID,
      name: "Griya Asri",
      siteplanPublicId: null,
      siteplanUrl: null,
      siteplanWatermarked: false,
    };
    state.units = [{ id: "u-1" }];
    state.photoRows = [{ id: "p-1", url: OLD_URL }];
    state.unitAssetRows = [{ id: "a-1", url: OLD_URL }];
    state.brochureRows = [{ id: "b-1", config: { assets: { heroPhotoUrl: OLD_URL } } }];
    state.remainingPhotos = [];
    state.remainingUnitAssets = [];
    state.remainingSiteplan = [];
    state.updatedTables = [];
    state.deletedCloudinaryIds = [];
    state.loggedActivities = [];
    state.realtimeEvents = [];
    state.clearedCacheCount = 0;
  });

  it("menolak URL di luar Cloudinary resmi", async () => {
    const req = new Request(`http://localhost/api/projects/${PROJECT_ID}/watermark-assets`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        oldPublicId: OLD_ID,
        newPublicId: NEW_ID,
        newUrl: "https://evil.example/wm.webp",
      }),
    });
    const res = await POST(req, { params: Promise.resolve({ id: PROJECT_ID }) });
    expect(res.status).toBe(400);
  });

  it("memperbarui photos, unit_assets, dan brosur secara atomik lalu menghapus file lama", async () => {
    const req = new Request(`http://localhost/api/projects/${PROJECT_ID}/watermark-assets`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        oldPublicId: OLD_ID,
        newPublicId: NEW_ID,
        newUrl: NEW_URL,
        width: 1600,
        height: 1000,
        batchCount: 2,
      }),
    });
    const res = await POST(req, { params: Promise.resolve({ id: PROJECT_ID }) });
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      ok: boolean;
      oldAssetDeleted: boolean;
      updatedCounts: { photos: number; unitAssets: number; brochures: number };
    };
    expect(json.ok).toBe(true);
    expect(json.oldAssetDeleted).toBe(true);
    expect(json.updatedCounts.photos).toBe(1);
    expect(json.updatedCounts.unitAssets).toBe(1);
    expect(json.updatedCounts.brochures).toBe(1);
    expect(state.deletedCloudinaryIds).toEqual([OLD_ID]);
    expect(state.loggedActivities[0]?.summary).toContain("2 foto");
    expect(state.updatedTables).toContain(photos);
    expect(state.updatedTables).toContain(projectUnitAssets);
    expect(state.updatedTables).toContain(projectBrochures);
  });

  it("tidak menghapus file lama bila masih dipakai proyek/baris lain", async () => {
    state.remainingPhotos = [{ id: "other-project-photo" }];
    const req = new Request(`http://localhost/api/projects/${PROJECT_ID}/watermark-assets`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        oldPublicId: OLD_ID,
        newPublicId: NEW_ID,
        newUrl: NEW_URL,
        skipActivityLog: true,
      }),
    });
    const res = await POST(req, { params: Promise.resolve({ id: PROJECT_ID }) });
    expect(res.status).toBe(200);
    const json = (await res.json()) as { oldAssetDeleted: boolean };
    expect(json.oldAssetDeleted).toBe(false);
    expect(state.deletedCloudinaryIds).toEqual([]);
    expect(state.loggedActivities).toEqual([]);
    expect(state.clearedCacheCount).toBe(1);
    expect(state.realtimeEvents).toEqual([
      { entityType: "project", entityId: PROJECT_ID },
    ]);
  });

  it("mencatat ringkasan riwayat melalui action log_batch", async () => {
    state.remainingSiteplan = state.projectRow ? [{ id: state.projectRow.id }] : [];
    const req = new Request(`http://localhost/api/projects/${PROJECT_ID}/watermark-assets`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "log_batch",
        batchCount: 3,
      }),
    });
    const res = await POST(req, { params: Promise.resolve({ id: PROJECT_ID }) });
    expect(res.status).toBe(200);
    const json = (await res.json()) as { ok: boolean; loggedCount: number };
    expect(json.ok).toBe(true);
    expect(json.loggedCount).toBe(3);
    expect(state.loggedActivities[0]?.summary).toContain("3 foto");
  });

  it("mengembalikan 404 saat oldPublicId tidak dimiliki perumahan", async () => {
    state.photoRows = [];
    state.unitAssetRows = [];
    const req = new Request(`http://localhost/api/projects/${PROJECT_ID}/watermark-assets`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        oldPublicId: OLD_ID,
        newPublicId: NEW_ID,
        newUrl: NEW_URL,
      }),
    });
    const res = await POST(req, { params: Promise.resolve({ id: PROJECT_ID }) });
    expect(res.status).toBe(404);
  });
});
