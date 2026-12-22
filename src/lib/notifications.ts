import { eq, sql } from "drizzle-orm";
import { after } from "next/server";
import { db, type Database } from "@/db";
import {
  appSettings,
  notifications,
  unitListings,
  type NotificationType,
} from "@/db/schema";
import {
  sendWebPushToAllSubscribers,
  sendWebPushToUser,
} from "@/lib/web-push";

export type { NotificationType };

type DbSelectExecutor = Pick<Database, "select">;

export interface CreateNotificationInput {
  type: NotificationType;
  projectId: string | null;
  unitListingId?: string | null;
  actorId: string | null;
  targetUserId?: string | null;
  message: string;
  projectName?: string | null;
}

export async function getLowStockThreshold(
  executor: DbSelectExecutor = db
): Promise<number> {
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
  type: NotificationType,
  projectId: string | null
): string {
  if (type === "account_pending") return "/pengaturan#kelola-tim-sales";
  if (!projectId) return "/notifikasi";
  switch (type) {
    case "low_stock":
    case "unit_create":
    case "unit_update":
    case "unit_delete":
    case "unit_booked":
    case "unit_undo_booked":
    case "unit_sold":
    case "unit_undo_sold":
      return `/perumahan/${projectId}/unit`;
    case "project_delete":
      return "/notifikasi";
    case "project_create":
    case "project_update":
    case "maps_request":
    default:
      return `/perumahan/${projectId}`;
  }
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
      url: getNotificationTargetUrl(row.type, row.projectId),
      tag: row.projectId ? `${row.type}:${row.projectId}` : row.type,
      type: row.type,
    };
    const targetUserId = row.targetUserId?.trim();
    return targetUserId
      ? sendWebPushToUser(targetUserId, payload)
      : sendWebPushToAllSubscribers(payload);
  });
  await Promise.allSettled(tasks);
}

export async function scheduleWebPushNotifications(
  rows: CreateNotificationInput[]
): Promise<void> {
  if (rows.length === 0) return;
  await runInBackground(() => dispatchWebPushNotifications(rows));
}

export async function createAndPushNotifications(
  rows: CreateNotificationInput[]
): Promise<void> {
  if (rows.length === 0) return;

  try {
    await db.insert(notifications).values(
      rows.map((row) => ({
        type: row.type,
        projectId: row.projectId,
        unitListingId: row.unitListingId ?? null,
        actorId: row.actorId,
        targetUserId: row.targetUserId?.trim() || null,
        message: row.message,
      }))
    );
  } catch (err) {
    console.error("[notifications] gagal menyimpan notifikasi:", err);
    return;
  }

  await scheduleWebPushNotifications(rows);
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
    const threshold = await getLowStockThreshold();

    if (totalUnits > 0 && totalAvailable <= threshold) {
      await createAndPushNotifications([
        {
          type: "low_stock",
          projectId: params.projectId,
          unitListingId: null,
          actorId: params.actorId,
          projectName: params.projectName,
          message: buildProjectLowStockMessage(
            params.projectName,
            totalAvailable,
            totalUnits,
            threshold
          ),
        },
      ]);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

const MAPS_REQUEST_COOLDOWN_MS = 60_000;
const lastMapsRequestByKey = new Map<string, number>();

export function shouldNotifyMapsRequest(
  key: string,
  nowMs: number = Date.now()
): boolean {
  const prev = lastMapsRequestByKey.get(key) ?? 0;
  if (prev > 0 && nowMs - prev < MAPS_REQUEST_COOLDOWN_MS) {
    return false;
  }
  lastMapsRequestByKey.set(key, nowMs);
  return true;
}
