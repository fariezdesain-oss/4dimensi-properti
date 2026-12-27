import { eq, like, or, sql } from "drizzle-orm";
import { after } from "next/server";
import { db, type Database } from "@/db";
import { user } from "@/db/auth-schema";
import {
  appSettings,
  notifications,
  unitListings,
  type NotificationType,
} from "@/db/schema";
import { resolveEffectiveApprovalStatus } from "@/lib/admin-auth";
import { publishRealtimeNotification } from "@/lib/realtime-bus";
import {
  sendWebPushToAllSubscribers,
  sendWebPushToUser,
} from "@/lib/web-push";

export type { NotificationType };

type DbSelectExecutor = Pick<Database, "select">;

export interface CreateNotificationInput {
  notificationId?: string | null;
  type: NotificationType;
  projectId: string | null;
  unitListingId?: string | null;
  actorId: string | null;
  targetUserId?: string | null;
  message: string;
  projectName?: string | null;
}

export function getUserLowStockKey(userId: string): string {
  return `low_stock_threshold:${userId}`;
}

export async function getLowStockThreshold(
  executor: DbSelectExecutor = db,
  userId?: string | null
): Promise<number> {
  if (userId) {
    const [userSetting] = await executor
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, getUserLowStockKey(userId)))
      .limit(1);
    const parsedUser = Number(userSetting?.value);
    if (userSetting && Number.isInteger(parsedUser) && parsedUser >= 1) {
      return parsedUser;
    }
  }

  const [thresholdSetting] = await executor
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, "low_stock_threshold"))
    .limit(1);

  const parsedThreshold = Number(thresholdSetting?.value ?? 3);
  return Number.isInteger(parsedThreshold) && parsedThreshold >= 1
    ? parsedThreshold
    : 3;
}

export function buildProjectLowStockMessage(
  projectName: string,
  totalAvailable: number,
  totalUnits: number,
  threshold: number
): string {
  if (totalAvailable <= 0) {
    return `Stok habis: ${projectName} (0 dari ${totalUnits} unit tersedia).`;
  }
  return `Stok menipis: ${projectName} tersisa ${totalAvailable} dari ${totalUnits} unit tersedia (ambang ${threshold}).`;
}

export function getNotificationTitle(
  type: NotificationType,
  projectName?: string | null
): string {
  const name = projectName?.trim();
  switch (type) {
    case "low_stock":
      return name ? `Stok Menipis: ${name}` : "Peringatan Stok Menipis";
    case "unit_sold":
      return name ? `Unit Terjual: ${name}` : "Unit Terjual";
    case "unit_undo_sold":
      return name ? `Batal Terjual: ${name}` : "Pembatalan Terjual";
    case "unit_booked":
      return name ? `Unit Dibooking: ${name}` : "Unit Dibooking";
    case "unit_undo_booked":
      return name ? `Batal Booking: ${name}` : "Pembatalan Booking";
    case "project_create":
      return name ? `Perumahan Baru: ${name}` : "Perumahan Baru";
    case "project_update":
      return name ? `Perumahan Diperbarui: ${name}` : "Perumahan Diperbarui";
    case "project_delete":
      return name ? `Perumahan Dihapus: ${name}` : "Perumahan Dihapus";
    case "unit_create":
      return name ? `Unit Baru: ${name}` : "Unit Baru";
    case "unit_update":
      return name ? `Unit Diperbarui: ${name}` : "Unit Diperbarui";
    case "unit_delete":
      return name ? `Unit Dihapus: ${name}` : "Unit Dihapus";
    case "maps_request":
      return name
        ? `Permintaan Lokasi Maps: ${name}`
        : "Permintaan Lokasi Maps";
    case "account_pending":
      return "Pendaftar Akun Baru";
    default:
      return "Pembaruan 4Dimensi Properti";
  }
}

export function getNotificationTargetUrl(
  _type: NotificationType,
  _projectId: string | null,
  notificationId?: string | null
): string {
  const cleanId = notificationId?.trim();
  if (cleanId) {
    return `/notifikasi?focus=${encodeURIComponent(cleanId)}`;
  }
  return "/notifikasi";
}

async function runInBackground(task: () => Promise<void>): Promise<void> {
  try {
    after(task);
  } catch {
    // Fallback aman saat dipanggil di luar konteks request Next.js (mis. unit test)
    await task();
  }
}

export async function dispatchWebPushNotifications(
  rows: CreateNotificationInput[]
): Promise<void> {
  if (rows.length === 0) return;
  const tasks = rows.map((row) => {
    const payload = {
      title: getNotificationTitle(row.type, row.projectName),
      body: row.message,
      url: getNotificationTargetUrl(
        row.type,
        row.projectId,
        row.notificationId
      ),
      tag: row.notificationId
        ? `${row.type}:${row.notificationId}`
        : row.projectId
          ? `${row.type}:${row.projectId}`
          : row.type,
      type: row.type,
    };
    const targetUserId = row.targetUserId?.trim();
    const actorId = row.actorId?.trim();
    return targetUserId
      ? sendWebPushToUser(targetUserId, payload)
      : actorId
        ? sendWebPushToAllSubscribers(payload, { excludeUserId: actorId })
        : sendWebPushToAllSubscribers(payload);
  });
  await Promise.allSettled(tasks);
}

export async function scheduleWebPushNotifications(
  rows: CreateNotificationInput[]
): Promise<void> {
  if (rows.length === 0) return;
  for (const row of rows) {
    publishRealtimeNotification({
      notificationId: row.notificationId ?? null,
      type: row.type,
      projectId: row.projectId,
      projectName: row.projectName?.trim() || "Perumahan",
      message: row.message,
      actorId: row.actorId,
      targetUserId: row.targetUserId?.trim() || null,
    });
  }
  await runInBackground(() => dispatchWebPushNotifications(rows));
}

export async function createAndPushNotifications(
  rows: CreateNotificationInput[]
): Promise<void> {
  if (rows.length === 0) return;

  let insertedIds: Array<{ id: string }> = [];
  try {
    const insertBuilder = db.insert(notifications).values(
      rows.map((row) => ({
        type: row.type,
        projectId: row.projectId,
        unitListingId: row.unitListingId ?? null,
        actorId: row.actorId,
        targetUserId: row.targetUserId?.trim() || null,
        message: row.message,
      }))
    );
    if (
      insertBuilder &&
      typeof (insertBuilder as { returning?: unknown }).returning === "function"
    ) {
      insertedIds = await insertBuilder.returning({ id: notifications.id });
    } else {
      await insertBuilder;
    }
  } catch (err) {
    console.error("[notifications] gagal menyimpan notifikasi:", err);
    return;
  }

  const enrichedRows: CreateNotificationInput[] = rows.map((row, idx) => ({
    ...row,
    notificationId: insertedIds[idx]?.id ?? row.notificationId ?? null,
  }));

  await scheduleWebPushNotifications(enrichedRows);
}

export async function notifyPerUserLowStock(params: {
  projectId: string;
  projectName: string;
  actorId: string | null;
  totalAvailable: number;
  totalUnits: number;
  excludeUserId?: string | null;
}): Promise<boolean> {
  if (params.totalUnits <= 0) return false;
  try {
    const [usersRows, settingRows] = await Promise.all([
      db
        .select({
          id: user.id,
          email: user.email,
          approvalStatus: user.approvalStatus,
        })
        .from(user),
      db
        .select({ key: appSettings.key, value: appSettings.value })
        .from(appSettings)
        .where(
          or(
            eq(appSettings.key, "low_stock_threshold"),
            like(appSettings.key, "low_stock_threshold:%")
          )
        ),
    ]);

    const thresholdMap = new Map<string, number>();
    for (const row of settingRows) {
      const parsed = Number(row.value);
      if (Number.isInteger(parsed) && parsed >= 1) {
        thresholdMap.set(row.key, parsed);
      }
    }
    const globalFallback = thresholdMap.get("low_stock_threshold") ?? 3;

    const notifRows: CreateNotificationInput[] = [];
    for (const u of usersRows) {
      if (params.excludeUserId && u.id === params.excludeUserId) continue;
      if (
        resolveEffectiveApprovalStatus({
          email: u.email,
          approvalStatus: u.approvalStatus,
        }) !== "approved"
      ) {
        continue;
      }
      const threshold = thresholdMap.get(getUserLowStockKey(u.id)) ?? globalFallback;
      if (params.totalAvailable <= threshold) {
        notifRows.push({
          type: "low_stock",
          projectId: params.projectId,
          unitListingId: null,
          actorId: params.actorId,
          targetUserId: u.id,
          projectName: params.projectName,
          message: buildProjectLowStockMessage(
            params.projectName,
            params.totalAvailable,
            params.totalUnits,
            threshold
          ),
        });
      }
    }

    if (notifRows.length === 0) return false;
    await createAndPushNotifications(notifRows);
    return true;
  } catch {
    return false;
  }
}

export async function checkAndPushProjectLowStock(params: {
  projectId: string;
  projectName: string;
  actorId: string | null;
}): Promise<boolean> {
  try {
    const [agg] = await db
      .select({
        totalAvailable: sql<number>`coalesce(sum(${unitListings.unitsAvailable}), 0)::int`,
        totalUnits: sql<number>`coalesce(sum(${unitListings.unitsTotal}), 0)::int`,
      })
      .from(unitListings)
      .where(eq(unitListings.projectId, params.projectId));

    const totalAvailable = Number(agg?.totalAvailable ?? 0);
    const totalUnits = Number(agg?.totalUnits ?? 0);
    return await notifyPerUserLowStock({
      projectId: params.projectId,
      projectName: params.projectName,
      actorId: params.actorId,
      totalAvailable,
      totalUnits,
    });
  } catch {
    return false;
  }
}

const MAPS_REQUEST_COOLDOWN_MS = 15_000;
const MAX_MAPS_REQUEST_COOLDOWN_ENTRIES = 1_000;
const lastMapsRequestByKey = new Map<string, number>();

function pruneMapsRequestCooldown(nowMs: number): void {
  if (lastMapsRequestByKey.size < MAX_MAPS_REQUEST_COOLDOWN_ENTRIES) return;
  for (const [k, ts] of lastMapsRequestByKey.entries()) {
    if (nowMs - ts >= MAPS_REQUEST_COOLDOWN_MS) {
      lastMapsRequestByKey.delete(k);
    }
  }
  while (lastMapsRequestByKey.size >= MAX_MAPS_REQUEST_COOLDOWN_ENTRIES) {
    const oldestKey = lastMapsRequestByKey.keys().next().value;
    if (!oldestKey) break;
    lastMapsRequestByKey.delete(oldestKey);
  }
}

export function shouldNotifyMapsRequest(
  key: string,
  nowMs: number = Date.now()
): boolean {
  const prev = lastMapsRequestByKey.get(key) ?? 0;
  if (prev > 0 && nowMs - prev < MAPS_REQUEST_COOLDOWN_MS) {
    return false;
  }
  pruneMapsRequestCooldown(nowMs);
  lastMapsRequestByKey.set(key, nowMs);
  return true;
}
