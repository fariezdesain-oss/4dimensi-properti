import { and, desc, eq, isNull, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { user } from "@/db/auth-schema";
import {
  appSettings,
  notificationReads,
  notifications,
  projects,
} from "@/db/schema";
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

  const rows = await db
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
    .where(
      or(
        isNull(notifications.targetUserId),
        eq(notifications.targetUserId, session.user.id)
      )
    )
    .orderBy(desc(notifications.createdAt))
    .limit(100);

  const [thresholdRow] = await db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, "low_stock_threshold"))
    .limit(1);

  const parsedThreshold = Number(thresholdRow?.value ?? 3);
  const lowStockThreshold =
    Number.isInteger(parsedThreshold) && parsedThreshold >= 1
      ? parsedThreshold
      : 3;

  const allItems = rows.map((row) => ({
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

  const unreadCount = allItems.reduce(
    (count, item) => count + (item.isRead ? 0 : 1),
    0
  );

  const items = allItems.filter((item) => {
    if (filter === "unread") return !item.isRead;
    if (filter === "low_stock") return item.type === "low_stock";
    if (filter === "unit_sold") return item.type === "unit_sold";
    if (filter === "sales") {
      return (
        item.type === "unit_sold" ||
        item.type === "unit_undo_sold" ||
        item.type === "unit_booked" ||
        item.type === "unit_undo_booked"
      );
    }
    if (filter === "crud") {
      return (
        item.type === "project_create" ||
        item.type === "project_update" ||
        item.type === "project_delete" ||
        item.type === "unit_create" ||
        item.type === "unit_update" ||
        item.type === "unit_delete"
      );
    }
    return true;
  });

  return NextResponse.json(
    {
      items,
      unreadCount,
      totalCount: allItems.length,
      lowStockThreshold,
    },
    { headers: PRIVATE_NO_STORE_HEADERS }
  );
}

