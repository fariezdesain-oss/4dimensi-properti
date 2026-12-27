import { and, desc, eq, gte, inArray, lte, notInArray, or, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { activityLog, unitListings, user } from "@/db/schema";
import { isAdminUser } from "@/lib/admin-auth";
import { buildWeeklyUnitMetrics } from "@/lib/history-metrics";
import { parseHistoryDateRange } from "@/lib/history-range";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";

type HistoryFilter =
  | "all"
  | "sold"
  | "undo_sold"
  | "booked"
  | "undo_booked"
  | "mutation";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, must-revalidate",
  Vary: "Cookie",
} as const;

const PRIVATE_ACTIVITY_ENTITY_TYPES = [
  "mcp",
  "public_catalog",
  "public_project",
  "settings",
  "brochure_feature",
  "sales_profile",
] as const;

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const { searchParams } = new URL(request.url);
  const typeParam = (searchParams.get("type") ?? "all") as HistoryFilter;
  const fromParam = searchParams.get("from");
  const toParam = searchParams.get("to");
  const rawLimit = Number(searchParams.get("limit") ?? 100);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(Math.trunc(rawLimit), 1), 150)
    : 100;

  const whereConditions = [];
  if (!isAdminUser(session.user)) {
    whereConditions.push(
      or(
        notInArray(activityLog.entityType, [...PRIVATE_ACTIVITY_ENTITY_TYPES]),
        eq(activityLog.actorId, session.user.id)
      )
    );
  }
  if (typeParam === "sold") {
    whereConditions.push(eq(activityLog.action, "sold"));
  } else if (typeParam === "undo_sold") {
    whereConditions.push(eq(activityLog.action, "undo_sold"));
  } else if (typeParam === "booked") {
    whereConditions.push(eq(activityLog.action, "booked"));
  } else if (typeParam === "undo_booked") {
    whereConditions.push(eq(activityLog.action, "undo_booked"));
  } else if (typeParam === "mutation") {
    whereConditions.push(
      inArray(activityLog.action, ["create", "update", "delete"])
    );
  }

  const { startDate, endDate } = parseHistoryDateRange(fromParam, toParam);
  if (startDate) {
    whereConditions.push(gte(activityLog.createdAt, startDate));
  }
  if (endDate) {
    whereConditions.push(lte(activityLog.createdAt, endDate));
  }

  const fourWeeksAgo = new Date(Date.now() - 28 * 24 * 60 * 60 * 1000);

  const [logRows, statusEvents] = await Promise.all([
    db
      .select({
        id: activityLog.id,
        entityType: activityLog.entityType,
        entityId: activityLog.entityId,
        action: activityLog.action,
        summary: activityLog.summary,
        createdAt: activityLog.createdAt,
        actorName: user.name,
      })
      .from(activityLog)
      .leftJoin(user, eq(activityLog.actorId, user.id))
      .where(whereConditions.length > 0 ? and(...whereConditions) : undefined)
      .orderBy(desc(activityLog.createdAt))
      .limit(limit),
    db
      .select({
        unitId: activityLog.entityId,
        action: activityLog.action,
        occurredAt: activityLog.createdAt,
        summary: activityLog.summary,
        currentUnitsBooked: sql<number>`coalesce(${unitListings.unitsBooked}, 0)`,
      })
      .from(activityLog)
      .leftJoin(
        unitListings,
        eq(activityLog.entityId, sql`${unitListings.id}::text`)
      )
      .where(
        and(
          eq(activityLog.entityType, "unit"),
          inArray(activityLog.action, [
            "sold",
            "undo_sold",
            "booked",
            "undo_booked",
          ]),
          gte(activityLog.createdAt, fourWeeksAgo)
        )
      ),
  ]);

  // Ambil mapping unitId -> projectId agar tautan riwayat unit mengarah ke halaman Kelola Unit perumahan terkait
  const unitIds = Array.from(
    new Set(
      logRows
        .filter((row) => row.entityType === "unit")
        .map((row) => row.entityId)
    )
  );

  const unitProjectMap = new Map<string, string>();
  if (unitIds.length > 0) {
    const unitRows = await db
      .select({ id: unitListings.id, projectId: unitListings.projectId })
      .from(unitListings)
      .where(inArray(unitListings.id, unitIds));

    for (const row of unitRows) {
      unitProjectMap.set(row.id, row.projectId);
    }
  }

  const { weeklySales, totals: weeklyTotals } = buildWeeklyUnitMetrics(
    statusEvents,
    Date.now()
  );

  const items = logRows.map((row) => {
    let href: string | null = null;
    let hrefLabel: string | null = null;

    if (row.entityType === "unit") {
      const projectId = unitProjectMap.get(row.entityId);
      if (projectId) {
        href = `/perumahan/${projectId}/unit`;
        hrefLabel = "Lihat Unit";
      }
    } else if (row.entityType === "project" && row.action !== "delete") {
      href = `/perumahan/${row.entityId}`;
      hrefLabel = "Lihat Perumahan";
    } else if (row.entityType === "developer") {
      href = "/developer";
      hrefLabel = "Lihat Developer";
    }

    const summary =
      row.entityType === "mcp"
        ? row.summary.replace(/\s*\(\/api\/mcp\/[^)]+\)/g, "")
        : row.summary;

    return {
      id: row.id,
      entityType: row.entityType,
      entityId: row.entityId,
      action: row.action,
      actorName: row.actorName ?? "Tim Sales",
      summary,
      createdAt: row.createdAt,
      href,
      hrefLabel,
    };
  });

  return NextResponse.json(
    { items, weeklySales, weeklyTotals },
    { headers: PRIVATE_NO_STORE_HEADERS }
  );
}

