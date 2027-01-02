import { eq, inArray, ne } from "drizzle-orm";
import { sendNotification, setVapidDetails } from "web-push";
import { db } from "@/db";
import { pushSubscriptions, user } from "@/db/schema";
import { resolveEffectiveApprovalStatus } from "@/lib/admin-auth";

export interface WebPushPayload {
  title: string;
  body: string;
  url: string;
  tag?: string;
  type: string;
}

const WEB_PUSH_TIMEOUT_MS = 5_000;
const WEB_PUSH_CHUNK_SIZE = 30;

let vapidConfiguredFor: string | null = null;

export function isWebPushConfigured(): boolean {
  return Boolean(
    process.env.VAPID_PUBLIC_KEY?.trim() &&
      process.env.VAPID_PRIVATE_KEY?.trim()
  );
}

function ensureVapidConfigured(): boolean {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return false;

  const signature = `${publicKey}:${privateKey}`;
  if (vapidConfiguredFor !== signature) {
    setVapidDetails(
      process.env.VAPID_SUBJECT?.trim() || "mailto:notifikasi@4dimensiproperti.com",
      publicKey,
      privateKey
    );
    vapidConfiguredFor = signature;
  }
  return true;
}

interface PushSendResult {
  sent: number;
  failed: number;
  cleaned: number;
}

async function deliverToSubscriptions(
  subs: Array<{
    id: string;
    endpoint: string;
    keys: { p256dh: string; auth: string };
  }>,
  payload: WebPushPayload
): Promise<PushSendResult> {
  if (subs.length === 0) {
    return { sent: 0, failed: 0, cleaned: 0 };
  }

  const serialized = JSON.stringify(payload);
  const expiredIds: string[] = [];
  let sent = 0;
  let failed = 0;

  for (let start = 0; start < subs.length; start += WEB_PUSH_CHUNK_SIZE) {
    const chunk = subs.slice(start, start + WEB_PUSH_CHUNK_SIZE);
    const results = await Promise.allSettled(
      chunk.map((sub) =>
        sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.keys.p256dh,
              auth: sub.keys.auth,
            },
          },
          serialized,
          {
            TTL: payload.type === "maps_request" ? 60 * 60 * 6 : 60 * 60 * 12,
            urgency: "high",
            timeout: WEB_PUSH_TIMEOUT_MS,
          }
        )
      )
    );

    results.forEach((result, idx) => {
      if (result.status === "fulfilled") {
        sent += 1;
        return;
      }
      failed += 1;
      const statusCode =
        (result.reason as { statusCode?: number } | null | undefined)
          ?.statusCode;
      if (statusCode === 404 || statusCode === 410) {
        expiredIds.push(chunk[idx].id);
      } else {
        console.error("[web-push] gagal mengirim notifikasi:", {
          subscriptionId: chunk[idx].id,
          statusCode: statusCode ?? null,
          error:
            result.reason instanceof Error
              ? result.reason.message
              : String(result.reason),
        });
      }
    });
  }

  if (expiredIds.length > 0) {
    try {
      await db
        .delete(pushSubscriptions)
        .where(inArray(pushSubscriptions.id, expiredIds));
    } catch (err) {
      console.error("[web-push] gagal membersihkan subscription kedaluwarsa:", err);
    }
  }

  return { sent, failed, cleaned: expiredIds.length };
}

export async function sendWebPushToAllSubscribers(
  payload: WebPushPayload,
  options?: { excludeUserId?: string | null }
): Promise<PushSendResult> {
  if (!ensureVapidConfigured()) {
    return { sent: 0, failed: 0, cleaned: 0 };
  }

  try {
    const excludeUserId = options?.excludeUserId?.trim();
    const baseQuery = db
      .select({
        id: pushSubscriptions.id,
        endpoint: pushSubscriptions.endpoint,
        keys: pushSubscriptions.keys,
        userEmail: user.email,
        userApprovalStatus: user.approvalStatus,
      })
      .from(pushSubscriptions)
      .innerJoin(user, eq(pushSubscriptions.userId, user.id));

    const rows = excludeUserId
      ? await baseQuery.where(ne(pushSubscriptions.userId, excludeUserId))
      : await baseQuery;

    const subs = rows.filter(
      (row) =>
        resolveEffectiveApprovalStatus({
          email: row.userEmail,
          approvalStatus: row.userApprovalStatus,
        }) === "approved"
    );

    return await deliverToSubscriptions(subs, payload);
  } catch (err) {
    console.error("[web-push] gagal mengambil daftar subscriber:", err);
    return { sent: 0, failed: 0, cleaned: 0 };
  }
}

export async function sendWebPushToUser(
  userId: string,
  payload: WebPushPayload
): Promise<PushSendResult> {
  if (!ensureVapidConfigured()) {
    return { sent: 0, failed: 0, cleaned: 0 };
  }

  try {
    const rows = await db
      .select({
        id: pushSubscriptions.id,
        endpoint: pushSubscriptions.endpoint,
        keys: pushSubscriptions.keys,
        userEmail: user.email,
        userApprovalStatus: user.approvalStatus,
      })
      .from(pushSubscriptions)
      .innerJoin(user, eq(pushSubscriptions.userId, user.id))
      .where(eq(pushSubscriptions.userId, userId));

    const subs = rows.filter(
      (row) =>
        resolveEffectiveApprovalStatus({
          email: row.userEmail,
          approvalStatus: row.userApprovalStatus,
        }) === "approved"
    );

    return await deliverToSubscriptions(subs, payload);
  } catch (err) {
    console.error("[web-push] gagal mengambil subscriber user:", {
      userId,
      error: err instanceof Error ? err.message : String(err),
    });
    return { sent: 0, failed: 0, cleaned: 0 };
  }
}
