import { beforeEach, describe, expect, it, vi } from "vitest";
import { activityLog, unitListings } from "@/db/schema";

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

describe("GET /api/history", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-1", name: "Rina" } },
      errorResponse: null,
    });
  });

  it("menghitung weeklySales bersih (sold, undo_sold, booked, undo_booked, konversi) dari activityLog dan mengatur no-store header", async () => {
    const now = Date.now();
    const hoursAgo = (h: number) => new Date(now - h * 60 * 60 * 1000);

    const statusRows = [
      { action: "sold", occurredAt: hoursAgo(20), summary: "Terjual A" },
      { action: "sold", occurredAt: hoursAgo(19), summary: "Terjual B" },
      { action: "undo_sold", occurredAt: hoursAgo(10), summary: "Batal Jual A" },
      { action: "booked", occurredAt: hoursAgo(15), summary: "Booking 1" },
      { action: "booked", occurredAt: hoursAgo(12), summary: "Booking 2" },
      { action: "undo_booked", occurredAt: hoursAgo(8), summary: "Batal Booking 1" },
      {
        action: "sold",
        occurredAt: hoursAgo(2),
        summary:
          "Menandai 1 unit terjual (konversi dari dibooking) pada Griya Asri.",
      },
    ];

    let callIndex = 0;
    mockSelect.mockImplementation(() => {
      callIndex += 1;
      if (callIndex === 1) {
        // logRows query (with leftJoin)
        return {
          from: (table: unknown) => {
            expect(table).toBe(activityLog);
            return {
              leftJoin: () => ({
                where: () => ({
                  orderBy: () => ({
                    limit: async () => [],
                  }),
                }),
              }),
            };
          },
        };
      }
      // statusEvents query (from activityLog innerJoined with unitListings)
      return {
        from: (table: unknown) => {
          expect(table).toBe(activityLog);
          return {
            innerJoin: (joinTable: unknown) => {
              expect(joinTable).toBe(unitListings);
              return {
                where: async () => statusRows,
              };
            },
          };
        },
      };
    });

    const res = await GET(new Request("http://localhost/api/history?type=all"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe(
      "private, no-store, must-revalidate"
    );

    const json = (await res.json()) as {
      items: unknown[];
      weeklySales: Array<{
        label: string;
        total: number;
        sold: number;
        booked: number;
      }>;
      weeklyTotals: { sold: number; booked: number };
    };

    expect(json.weeklySales[3]).toEqual({
      label: "Minggu 4",
      total: 2,
      sold: 2,
      booked: 0,
    });
    expect(json.weeklyTotals).toEqual({ sold: 2, booked: 0 });
  });

  it("mendukung filter type=booked dan type=undo_booked tanpa error", async () => {
    const setupEmpty = () => {
      let callIndex = 0;
      mockSelect.mockImplementation(() => {
        callIndex += 1;
        if (callIndex === 1) {
          return {
            from: () => ({
              leftJoin: () => ({
                where: () => ({
                  orderBy: () => ({
                    limit: async () => [],
                  }),
                }),
              }),
            }),
          };
        }
        return {
          from: () => ({
            innerJoin: () => ({
              where: async () => [],
            }),
          }),
        };
      });
    };

    setupEmpty();
    const resBooked = await GET(
      new Request("http://localhost/api/history?type=booked")
    );
    expect(resBooked.status).toBe(200);

    setupEmpty();
    const resUndoBooked = await GET(
      new Request("http://localhost/api/history?type=undo_booked")
    );
    expect(resUndoBooked.status).toBe(200);
  });
});

