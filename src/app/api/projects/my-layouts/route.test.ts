import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  publicProjectShares,
  userProjectLayoutPreferences,
} from "@/db/schema";

const { mockRequireApiSession, mockSelect } = vi.hoisted(() => ({
  mockRequireApiSession: vi.fn(),
  mockSelect: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  requireApiSession: mockRequireApiSession,
}));

vi.mock("@/db", () => ({
  db: {
    select: mockSelect,
  },
}));

import { GET } from "./route";

const PROJ_1 = "11111111-1111-4111-8111-111111111111";
const PROJ_2 = "22222222-2222-4222-8222-222222222222";
const PREF_A2 = "cccccccc-2222-4222-8222-cccccccccccc";
const SHARE_A1 = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const SHARE_B1 = "bbbbbbbb-1111-4111-8111-bbbbbbbbbbbb";

describe("GET /api/projects/my-layouts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("mengembalikan 401 bila belum login", async () => {
    mockRequireApiSession.mockResolvedValueOnce({
      session: null,
      errorResponse: new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
      }),
    });

    const res = await GET(new Request("http://localhost/api/projects/my-layouts"));
    expect(res.status).toBe(401);
  });

  it("memprioritaskan userProjectLayoutPreferences dan melengkapi dengan publicProjectShares per akun", async () => {
    const prefsByUser: Record<
      string,
      Array<{ id: string; projectId: string; layoutId: string }>
    > = {
      "user-a": [
        { id: PREF_A2, projectId: PROJ_2, layoutId: "warm_tropical" },
      ],
      "user-b": [],
    };
    const sharesByUser: Record<
      string,
      Array<{ id: string; projectId: string; layoutId: string }>
    > = {
      "user-a": [
        { id: SHARE_A1, projectId: PROJ_1, layoutId: "portal_modern" },
      ],
      "user-b": [
        { id: SHARE_B1, projectId: PROJ_1, layoutId: "compact_split" },
      ],
    };

    let activeUser = "user-a";
    mockSelect.mockImplementation(() => ({
      from: (table: unknown) => ({
        where: () => ({
          orderBy: async () =>
            table === userProjectLayoutPreferences
              ? (prefsByUser[activeUser] ?? [])
              : table === publicProjectShares
                ? (sharesByUser[activeUser] ?? [])
                : [],
        }),
      }),
    }));

    mockRequireApiSession.mockResolvedValueOnce({
      session: { user: { id: "user-a", name: "Akun A" } },
      errorResponse: null,
    });
    const resA = await GET(new Request("http://localhost/api/projects/my-layouts"));
    expect(resA.status).toBe(200);
    expect(resA.headers.get("Cache-Control")).toBe(
      "private, no-store, must-revalidate"
    );
    expect(resA.headers.get("Vary")).toBe("Cookie");

    const jsonA = (await resA.json()) as {
      layoutsByProjectId: Record<string, { layoutId: string; shareId: string }>;
      latestLayoutId: string;
      currentUserName: string | null;
    };
    expect(jsonA.currentUserName).toBe("Akun A");
    expect(jsonA.latestLayoutId).toBe("warm_tropical");
    expect(jsonA.layoutsByProjectId).toEqual({
      [PROJ_2]: { layoutId: "warm_tropical", shareId: PREF_A2 },
      [PROJ_1]: { layoutId: "portal_modern", shareId: SHARE_A1 },
    });

    activeUser = "user-b";
    mockRequireApiSession.mockResolvedValueOnce({
      session: { user: { id: "user-b", name: "Akun B" } },
      errorResponse: null,
    });
    const resB = await GET(new Request("http://localhost/api/projects/my-layouts"));
    expect(resB.status).toBe(200);
    const jsonB = (await resB.json()) as typeof jsonA;
    expect(jsonB.currentUserName).toBe("Akun B");
    expect(jsonB.latestLayoutId).toBe("compact_split");
    expect(jsonB.layoutsByProjectId).toEqual({
      [PROJ_1]: { layoutId: "compact_split", shareId: SHARE_B1 },
    });
  });
});
