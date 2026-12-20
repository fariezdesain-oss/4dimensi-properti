import { and, desc, eq, gte, inArray, lte } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { activityLog, unitListings, unitSaleEvents, user } from "@/db/schema";
import { parseHistoryDateRange } from "@/lib/history-range";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";

type HistoryFilter = "all" | "sold" | "undo_sold" | "mutation";

export async function GET(request: Request) {
  const { errorResponse } = await requireApiSession(request.headers);
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(request.url);
  const typeParam = (searchParams.get("type") ?? "all") as HistoryFilter;
  const fromParam = searchParams.get("from");
  const toParam = searchParams.get("to");
  const rawLimit = Number(searchParams.get("limit") ?? 100);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(Math.trunc(rawLimit), 1), 150)
    : 100;

  const whereConditions = [];
  if (typeParam === "sold") {
    whereConditions.push(eq(activityLog.action, "sold"));
  } else if (typeParam === "undo_sold") {
    whereConditions.push(eq(activityLog.action, "undo_sold"));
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

  const [logRows, saleEvents] = await Promise.all([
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
        action: unitSaleEvents.action,
        occurredAt: unitSaleEvents.occurredAt,
      })
      .from(unitSaleEvents)
      .where(gte(unitSaleEvents.occurredAt, fourWeeksAgo)),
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

  const nowMs = Date.now();
  const weekBuckets = [0, 0, 0, 0];
  for (const evt of saleEvents) {
    if (evt.action !== "sold") continue;
    const diffDays = Math.floor(
      (nowMs - new Date(evt.occurredAt).getTime()) / (24 * 60 * 60 * 1000)
    );
    const idxFromEnd = Math.min(Math.max(Math.floor(diffDays / 7), 0), 3);
    const bucketIndex = 3 - idxFromEnd;
    weekBuckets[bucketIndex] += 1;
  }

  const weeklySales = weekBuckets.map((total, index) => ({
    label: `Minggu ${index + 1}`,
    total,
  }));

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

    return {
      id: row.id,
      entityType: row.entityType,
      entityId: row.entityId,
      action: row.action,
      actorName: row.actorName ?? "Tim Sales",
      summary: row.summary,
      createdAt: row.createdAt,
      href,
      hrefLabel,
    };
  });

  return NextResponse.json({ items, weeklySales });
}

