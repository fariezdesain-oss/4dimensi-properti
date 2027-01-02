import { desc, eq, isNull, notInArray, or } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLog,
  notifications,
  projects,
  type NotificationType,
} from "@/db/schema";

export interface RealtimeDataChangedEvent {
  kind: "data_changed";
  entityType: string;
  entityId: string;
  action: string;
  actorId: string | null;
  at: number;
}

export interface RealtimeNotificationEvent {
  kind: "notification";
  notificationId: string | null;
  type: NotificationType;
  projectId: string | null;
  projectName: string;
  message: string;
  actorId: string | null;
  targetUserId: string | null;
  at: number;
}

export type RealtimeEvent =
  | RealtimeDataChangedEvent
  | RealtimeNotificationEvent;

export type RealtimeListener = (event: RealtimeEvent) => void;

interface RealtimeBusState {
  listeners: Set<RealtimeListener>;
  lastDataChangeAt: number;
}

const GLOBAL_BUS_KEY = "__dpRealtimeBus";

function getBusState(): RealtimeBusState {
  const g = globalThis as typeof globalThis & {
    [GLOBAL_BUS_KEY]?: RealtimeBusState;
  };
  if (!g[GLOBAL_BUS_KEY]) {
    g[GLOBAL_BUS_KEY] = {
      listeners: new Set<RealtimeListener>(),
      lastDataChangeAt: 0,
    };
  }
  return g[GLOBAL_BUS_KEY]!;
}

function emitEvent(event: RealtimeEvent): void {
  const state = getBusState();
  for (const listener of Array.from(state.listeners)) {
    try {
      listener(event);
    } catch {
      // Abaikan error dari listener tunggal agar subscriber lain tetap menerima event
    }
  }
}

export function publishRealtimeDataChange(
  input: Omit<RealtimeDataChangedEvent, "kind" | "at">
): void {
  const at = Date.now();
  getBusState().lastDataChangeAt = at;
  emitEvent({
    kind: "data_changed",
    entityType: input.entityType,
    entityId: input.entityId,
    action: input.action,
    actorId: input.actorId,
    at,
  });
}

export function publishRealtimeNotification(
  input: Omit<RealtimeNotificationEvent, "kind" | "at">
): void {
  const at = Date.now();
  emitEvent({
    kind: "notification",
    notificationId: input.notificationId,
    type: input.type,
    projectId: input.projectId,
    projectName: input.projectName,
    message: input.message,
    actorId: input.actorId,
    targetUserId: input.targetUserId,
    at,
  });
}

export function subscribeRealtimeEvents(listener: RealtimeListener): () => void {
  const state = getBusState();
  state.listeners.add(listener);
  return () => {
    state.listeners.delete(listener);
  };
}

export const PRIVATE_ACTIVITY_ENTITY_TYPES = [
  "mcp",
  "public_catalog",
  "public_project",
  "settings",
  "brochure_feature",
  "sales_profile",
] as const;

export function isActivityVisibleToUser(
  entityType: string,
  actorId: string | null | undefined,
  userId: string
): boolean {
  if ((PRIVATE_ACTIVITY_ENTITY_TYPES as readonly string[]).includes(entityType)) {
    return Boolean(actorId && actorId === userId);
  }
  return true;
}

export function isNotificationVisibleToUser(
  targetUserId: string | null | undefined,
  userId: string
): boolean {
  const cleanTarget = targetUserId?.trim();
  if (!cleanTarget) return true;
  return cleanTarget === userId;
}

function formatCursor(
  row: { id: string; createdAt: Date } | undefined
): string | null {
  if (!row) return null;
  const ts =
    row.createdAt instanceof Date
      ? row.createdAt.getTime()
      : new Date(row.createdAt).getTime();
  return `${ts}:${row.id}`;
}

export async function getRealtimeCursorForUser(userId: string): Promise<{
  activityCursor: string | null;
  notificationCursor: string | null;
}> {
  const [activityRows, notificationRows] = await Promise.all([
    db
      .select({
        id: activityLog.id,
        createdAt: activityLog.createdAt,
      })
      .from(activityLog)
      .where(
        or(
          notInArray(activityLog.entityType, [...PRIVATE_ACTIVITY_ENTITY_TYPES]),
          eq(activityLog.actorId, userId)
        )
      )
      .orderBy(desc(activityLog.createdAt), desc(activityLog.id))
      .limit(1),
    db
      .select({
        id: notifications.id,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .where(
        or(
          isNull(notifications.targetUserId),
          eq(notifications.targetUserId, userId)
        )
      )
      .orderBy(desc(notifications.createdAt), desc(notifications.id))
      .limit(1),
  ]);

  return {
    activityCursor: formatCursor(activityRows[0]),
    notificationCursor: formatCursor(notificationRows[0]),
  };
}

export async function getLatestNotificationForUser(
  userId: string
): Promise<RealtimeNotificationEvent | null> {
  const [row] = await db
    .select({
      id: notifications.id,
      type: notifications.type,
      projectId: notifications.projectId,
      projectName: projects.name,
      actorId: notifications.actorId,
      targetUserId: notifications.targetUserId,
      message: notifications.message,
      createdAt: notifications.createdAt,
    })
    .from(notifications)
    .leftJoin(projects, eq(notifications.projectId, projects.id))
    .where(
      or(
        isNull(notifications.targetUserId),
        eq(notifications.targetUserId, userId)
      )
    )
    .orderBy(desc(notifications.createdAt), desc(notifications.id))
    .limit(1);

  if (!row) return null;
  const at =
    row.createdAt instanceof Date
      ? row.createdAt.getTime()
      : new Date(row.createdAt).getTime();

  return {
    kind: "notification",
    notificationId: row.id,
    type: row.type,
    projectId: row.projectId,
    projectName: row.projectName ?? "Perumahan",
    message: row.message,
    actorId: row.actorId,
    targetUserId: row.targetUserId,
    at,
  };
}

export async function getPublicSyncVersion(): Promise<string> {
  try {
    const [latest] = await db
      .select({
        id: activityLog.id,
        createdAt: activityLog.createdAt,
      })
      .from(activityLog)
      .where(notInArray(activityLog.entityType, ["mcp", "settings"]))
      .orderBy(desc(activityLog.createdAt), desc(activityLog.id))
      .limit(1);

    return formatCursor(latest) ?? "0";
  } catch {
    return String(getBusState().lastDataChangeAt);
  }
}
