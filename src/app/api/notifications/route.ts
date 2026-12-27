import { and, desc, eq, gte, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { user } from "@/db/auth-schema";
import {
  appSettings,
  notificationReads,
  notifications,
  projects,
} from "@/db/schema";
import { parseHistoryDateRange } from "@/lib/history-range";
import { getUserLowStockKey } from "@/lib/notifications";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, must-revalidate",
  Vary: "Cookie",
} as const;

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const url = new URL(request.url);
  const filter = url.searchParams.get("filter") ?? "all";
  const { startDate, endDate } = parseHistoryDateRange(
    url.searchParams.get("from"),
    url.searchParams.get("to")
  );

  const baseVisibilityCondition = or(
    isNull(notifications.targetUserId),
    eq(notifications.targetUserId, session.user.id)
  );

  const filterCondition =
    filter === "unread"
      ? isNull(notificationReads.readAt)
      : filter === "low_stock"
        ? eq(notifications.type, "low_stock")
        : filter === "unit_sold"
          ? eq(notifications.type, "unit_sold")
          : filter === "sales"
            ? inArray(notifications.type, [
                "unit_sold",
                "unit_undo_sold",
                "unit_booked",
                "unit_undo_booked",
              ])
            : filter === "crud"
              ? inArray(notifications.type, [
                  "project_create",
                  "project_update",
                  "project_delete",
                  "unit_create",
                  "unit_update",
                  "unit_delete",
                ])
              : undefined;

  const listConditions = [baseVisibilityCondition];
  if (filterCondition) {
    listConditions.push(filterCondition);
  }
  if (startDate) {
    listConditions.push(gte(notifications.createdAt, startDate));
  }
  if (endDate) {
    listConditions.push(lte(notifications.createdAt, endDate));
  }

  const listWhere =
    listConditions.length > 1 ? and(...listConditions) : baseVisibilityCondition;

  const [rows, countRows, thresholdRows] = await Promise.all([
    db
      .select({
        id: notifications.id,
        type: notifications.type,
        projectId: notifications.projectId,
        projectName: projects.name,
        unitListingId: notifications.unitListingId,
        actorId: notifications.actorId,
        actorName: user.name,
        message: notifications.message,
        createdAt: notifications.createdAt,
        readAt: notificationReads.readAt,
      })
      .from(notifications)
      .leftJoin(projects, eq(notifications.projectId, projects.id))
      .leftJoin(user, eq(notifications.actorId, user.id))
      .leftJoin(
        notificationReads,
        and(
          eq(notificationReads.notificationId, notifications.id),
          eq(notificationReads.userId, session.user.id)
        )
      )
      .where(listWhere)
      .orderBy(desc(notifications.createdAt), desc(notifications.id))
      .limit(100),
    db
      .select({
        totalCount: sql<number>`count(*)::int`,
        unreadCount: sql<number>`count(*) filter (where ${notificationReads.readAt} is null)::int`,
      })
      .from(notifications)
      .leftJoin(
        notificationReads,
        and(
          eq(notificationReads.notificationId, notifications.id),
          eq(notificationReads.userId, session.user.id)
        )
      )
      .where(baseVisibilityCondition),
    db
      .select({ key: appSettings.key, value: appSettings.value })
      .from(appSettings)
      .where(
        sql`${appSettings.key} in (${getUserLowStockKey(session.user.id)}, 'low_stock_threshold')`
      ),
  ]);

  const userThresholdRow = thresholdRows.find(
    (r) => r.key === getUserLowStockKey(session.user.id)
  );
  const thresholdRow =
    userThresholdRow ??
    thresholdRows.find((r) => r.key === "low_stock_threshold");
  const parsedThreshold = Number(thresholdRow?.value ?? 3);
  const lowStockThreshold =
    Number.isInteger(parsedThreshold) && parsedThreshold >= 1
      ? parsedThreshold
      : 3;

  const items = rows.map((row) => ({
    id: row.id,
    type: row.type,
    projectId: row.projectId,
    projectName: row.projectName ?? "Perumahan",
    unitListingId: row.unitListingId,
    actorId: row.actorId,
    actorName: row.actorName ?? null,
    message: row.message,
    createdAt: row.createdAt.toISOString(),
    isRead: row.readAt !== null,
  }));

  const aggregateCounts = countRows[0];
  const unreadCount =
    typeof aggregateCounts?.unreadCount === "number"
      ? aggregateCounts.unreadCount
      : items.reduce((count, item) => count + (item.isRead ? 0 : 1), 0);
  const totalCount =
    typeof aggregateCounts?.totalCount === "number"
      ? aggregateCounts.totalCount
      : items.length;

  return NextResponse.json(
    {
      items,
      unreadCount,
      totalCount,
      lowStockThreshold,
    },
    { headers: PRIVATE_NO_STORE_HEADERS }
  );
}

