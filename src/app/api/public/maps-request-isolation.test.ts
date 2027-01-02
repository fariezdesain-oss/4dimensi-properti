import { beforeEach, describe, expect, it, vi } from "vitest";
import { projects, publicCatalogShares, publicProjectShares } from "@/db/schema";

const {
  mockSelect,
  mockCreateAndPushNotifications,
  mockShouldNotifyMapsRequest,
} = vi.hoisted(() => ({
  mockSelect: vi.fn(),
  mockCreateAndPushNotifications: vi.fn().mockResolvedValue(undefined),
  mockShouldNotifyMapsRequest: vi.fn(() => true),
}));

vi.mock("@/db", () => ({
  db: {
    select: mockSelect,
  },
}));

vi.mock("@/lib/notifications", () => ({
  createAndPushNotifications: mockCreateAndPushNotifications,
  shouldNotifyMapsRequest: mockShouldNotifyMapsRequest,
}));

import { POST as postProjectMapsRequest } from "./project/[id]/maps-request/route";
import { POST as postCatalogMapsRequest } from "./catalog/[id]/project/[projectId]/maps-request/route";

const PROJECT_ID = "22222222-2222-4222-8222-222222222222";
const SHARE_A_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const SHARE_B_ID = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb";
const CATALOG_A_ID = "cccccccc-3333-4333-8333-cccccccccccc";

describe("Isolasi Pemilik pada Endpoint maps-request Publik", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockShouldNotifyMapsRequest.mockReturnValue(true);
  });

  it("link detail milik user-a mengirim targetUserId user-a dengan throttle key per shareId", async () => {
    const shareLookup = new Map<string, { id: string; ownerId: string }>([
      [SHARE_A_ID, { id: SHARE_A_ID, ownerId: "user-a" }],
      [SHARE_B_ID, { id: SHARE_B_ID, ownerId: "user-b" }],
    ]);
    let currentShareId = SHARE_A_ID;

    mockSelect.mockImplementation(() => ({
      from: (table: unknown) => {
        if (table === publicProjectShares) {
          return {
            where: () => ({
              limit: async () => {
                const row = shareLookup.get(currentShareId);
                return row
                  ? [
                      {
                        id: row.id,
                        projectId: PROJECT_ID,
                        ownerId: row.ownerId,
                        hideMaps: true,
                        isActive: true,
                      },
                    ]
                  : [];
              },
            }),
          };
        }
        if (table === projects) {
          return {
            where: () => ({
              limit: async () => [
                {
                  id: PROJECT_ID,
                  name: "Griya Asri",
                  mapsUrl: "https://maps.app.goo.gl/test",
                  hideMaps: true,
                  createdBy: "creator-x",
                },
              ],
            }),
          };
        }
        return {
          where: () => ({
            limit: async () => [],
          }),
        };
      },
    }));

    const resA = await postProjectMapsRequest(
      new Request(`http://localhost/api/public/project/${SHARE_A_ID}/maps-request`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: SHARE_A_ID }) }
    );
    expect(resA.status).toBe(200);
    expect(mockShouldNotifyMapsRequest).toHaveBeenCalledWith(
      `share:${SHARE_A_ID}`
    );
    expect(mockCreateAndPushNotifications).toHaveBeenCalledWith([
      expect.objectContaining({
        type: "maps_request",
        projectId: PROJECT_ID,
        targetUserId: "user-a",
      }),
    ]);

    currentShareId = SHARE_B_ID;
    const resB = await postProjectMapsRequest(
      new Request(`http://localhost/api/public/project/${SHARE_B_ID}/maps-request`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: SHARE_B_ID }) }
    );
    expect(resB.status).toBe(200);
    expect(mockShouldNotifyMapsRequest).toHaveBeenCalledWith(
      `share:${SHARE_B_ID}`
    );
    expect(mockCreateAndPushNotifications).toHaveBeenLastCalledWith([
      expect.objectContaining({
        type: "maps_request",
        projectId: PROJECT_ID,
        targetUserId: "user-b",
      }),
    ]);
  });

  it("link katalog milik user-a mengirim targetUserId user-a", async () => {
    mockSelect.mockImplementation(() => ({
      from: (table: unknown) => {
        if (table === publicCatalogShares) {
          return {
            where: () => ({
              limit: async () => [
                {
                  id: CATALOG_A_ID,
                  ownerId: "user-a",
                  selectedProjectIds: [PROJECT_ID],
                },
              ],
            }),
          };
        }
        if (table === projects) {
          return {
            where: () => ({
              limit: async () => [
                {
                  id: PROJECT_ID,
                  name: "Griya Asri",
                  mapsUrl: "https://maps.app.goo.gl/test",
                },
              ],
            }),
          };
        }
        return {
          where: () => ({
            limit: async () => [],
          }),
        };
      },
    }));

    const res = await postCatalogMapsRequest(
      new Request(
        `http://localhost/api/public/catalog/${CATALOG_A_ID}/project/${PROJECT_ID}/maps-request`,
        { method: "POST" }
      ),
      { params: Promise.resolve({ id: CATALOG_A_ID, projectId: PROJECT_ID }) }
    );
    expect(res.status).toBe(200);
    expect(mockShouldNotifyMapsRequest).toHaveBeenCalledWith(
      `catalog:${CATALOG_A_ID}:${PROJECT_ID}`
    );
    expect(mockCreateAndPushNotifications).toHaveBeenCalledWith([
      expect.objectContaining({
        type: "maps_request",
        projectId: PROJECT_ID,
        targetUserId: "user-a",
      }),
    ]);
  });

  it("menyelaraskan catalog maps-request dengan resolvePublicMapsState (hideMaps: false tidak memicu notif)", async () => {
    mockSelect.mockImplementation(() => ({
      from: (table: unknown) => {
        if (table === publicCatalogShares) {
          return {
            where: () => ({
              limit: async () => [
                {
                  id: CATALOG_A_ID,
                  ownerId: "user-a",
                  selectedProjectIds: [PROJECT_ID],
                  hideMaps: false,
                },
              ],
            }),
          };
        }
        if (table === projects) {
          return {
            where: () => ({
              limit: async () => [
                {
                  id: PROJECT_ID,
                  name: "Griya Asri",
                  mapsUrl: "https://maps.app.goo.gl/test",
                  hideMaps: true,
                },
              ],
            }),
          };
        }
        return {
          where: () => ({
            limit: async () => [],
          }),
        };
      },
    }));

    const res = await postCatalogMapsRequest(
      new Request(
        `http://localhost/api/public/catalog/${CATALOG_A_ID}/project/${PROJECT_ID}/maps-request`,
        { method: "POST" }
      ),
      { params: Promise.resolve({ id: CATALOG_A_ID, projectId: PROJECT_ID }) }
    );
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({ ok: true, notified: false });
    expect(mockCreateAndPushNotifications).not.toHaveBeenCalled();
  });

  it("menolak mengirim notifikasi bila mapsUrl properti tidak valid/aman pada katalog terkunci", async () => {
    mockSelect.mockImplementation(() => ({
      from: (table: unknown) => {
        if (table === publicCatalogShares) {
          return {
            where: () => ({
              limit: async () => [
                {
                  id: CATALOG_A_ID,
                  ownerId: "user-a",
                  selectedProjectIds: [PROJECT_ID],
                  hideMaps: true,
                },
              ],
            }),
          };
        }
        if (table === projects) {
          return {
            where: () => ({
              limit: async () => [
                {
                  id: PROJECT_ID,
                  name: "Griya Asri",
                  mapsUrl: "javascript:alert(1)",
                  hideMaps: true,
                },
              ],
            }),
          };
        }
        return {
          where: () => ({
            limit: async () => [],
          }),
        };
      },
    }));

    const res = await postCatalogMapsRequest(
      new Request(
        `http://localhost/api/public/catalog/${CATALOG_A_ID}/project/${PROJECT_ID}/maps-request`,
        { method: "POST" }
      ),
      { params: Promise.resolve({ id: CATALOG_A_ID, projectId: PROJECT_ID }) }
    );
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({ ok: true, notified: false });
    expect(mockCreateAndPushNotifications).not.toHaveBeenCalled();
  });

  it("menolak raw projectId tanpa shareRow dengan HTTP 404 dan tidak mengirim notifikasi", async () => {
    mockSelect.mockImplementationOnce(() => ({
      from: () => ({
        where: () => ({
          limit: async () => [],
        }),
      }),
    }));

    const res = await postProjectMapsRequest(
      new Request(`http://localhost/api/public/project/${PROJECT_ID}/maps-request`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: PROJECT_ID }) }
    );
    expect(res.status).toBe(404);
    expect(mockCreateAndPushNotifications).not.toHaveBeenCalled();
  });

  it("menolak POST lintas situs (sec-fetch-site: cross-site) dengan HTTP 403", async () => {
    const res = await postProjectMapsRequest(
      new Request(`http://localhost/api/public/project/${SHARE_A_ID}/maps-request`, {
        method: "POST",
        headers: { "sec-fetch-site": "cross-site" },
      }),
      { params: Promise.resolve({ id: SHARE_A_ID }) }
    );
    expect(res.status).toBe(403);
    expect(mockCreateAndPushNotifications).not.toHaveBeenCalled();
  });
});
