import { eq, inArray } from "drizzle-orm";
import { sendNotification, setVapidDetails } from "web-push";
import { db } from "@/db";
import { pushSubscriptions } from "@/db/schema";

export interface WebPushPayload {
  title: string;
  body: string;
  url: string;
  tag?: string;
  type: string;
}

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
      process.env.VAPID_SUBJECT?.trim() || "mailto:notifikasi@dataproperti.local",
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

  const results = await Promise.allSettled(
    subs.map((sub) =>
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
          TTL: 60 * 60 * 12,
          urgency: payload.type === "low_stock" ? "high" : "normal",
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
      (result.reason as { statusCode?: number } | null | undefined)?.statusCode;
    if (statusCode === 404 || statusCode === 410) {
      expiredIds.push(subs[idx].id);
    }
  });

  if (expiredIds.length > 0) {
    try {
      await db
        .delete(pushSubscriptions)
        .where(inArray(pushSubscriptions.id, expiredIds));
    } catch {
      // Pembersihan subscription mati bersifat best-effort
    }
  }

  return { sent, failed, cleaned: expiredIds.length };
}

export async function sendWebPushToAllSubscribers(
  payload: WebPushPayload
): Promise<PushSendResult> {
  if (!ensureVapidConfigured()) {
    return { sent: 0, failed: 0, cleaned: 0 };
  }

  try {
    const subs = await db
      .select({
        id: pushSubscriptions.id,
        endpoint: pushSubscriptions.endpoint,
        keys: pushSubscriptions.keys,
      })
      .from(pushSubscriptions);

    return await deliverToSubscriptions(subs, payload);
  } catch {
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
    const subs = await db
      .select({
        id: pushSubscriptions.id,
        endpoint: pushSubscriptions.endpoint,
        keys: pushSubscriptions.keys,
      })
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.userId, userId));

    return await deliverToSubscriptions(subs, payload);
  } catch {
    return { sent: 0, failed: 0, cleaned: 0 };
  }
}
