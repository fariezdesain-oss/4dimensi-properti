import {
  getLatestNotificationForUser,
  getRealtimeCursorForUser,
  isActivityVisibleToUser,
  isNotificationVisibleToUser,
  subscribeRealtimeEvents,
} from "@/lib/realtime-bus";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const CURSOR_CHECK_MS = 1_000;
const HEARTBEAT_MS = 15_000;
const MAX_STREAM_MS = 50_000;

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const userId = session.user.id;
  const encoder = new TextEncoder();

  let initial = {
    activityCursor: null as string | null,
    notificationCursor: null as string | null,
  };
  try {
    initial = await getRealtimeCursorForUser(userId);
  } catch {
    // Tetap buka koneksi SSE; cursor berikutnya akan diperiksa ulang
  }

  let cleanupStream: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let lastActivityCursor = initial.activityCursor;
      let lastNotificationCursor = initial.notificationCursor;
      const pushedNotificationIds = new Set<string>();
      const MAX_PUSHED_NOTIFICATION_IDS = 64;
      let lastInMemoryDataAt = 0;
      let closed = false;
      let checkingCursor = false;

      const sendRaw = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };

      const sendEvent = (eventName: string, payload: unknown) => {
        sendRaw(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
      };

      const unsubscribe = subscribeRealtimeEvents((event) => {
        if (closed) return;
        if (event.kind === "notification") {
          if (!isNotificationVisibleToUser(event.targetUserId, userId)) {
            return;
          }
          if (event.notificationId) {
            if (pushedNotificationIds.size >= MAX_PUSHED_NOTIFICATION_IDS) {
              const oldest = pushedNotificationIds.values().next().value;
              if (oldest) pushedNotificationIds.delete(oldest);
            }
            pushedNotificationIds.add(event.notificationId);
          }
          sendEvent("notification", event);
          return;
        }
        if (!isActivityVisibleToUser(event.entityType, event.actorId, userId)) {
          return;
        }
        lastInMemoryDataAt = Date.now();
        sendEvent("data_updated", event);
      });

      const cursorTimer = setInterval(async () => {
        if (closed || checkingCursor) return;
        checkingCursor = true;
        try {
          const next = await getRealtimeCursorForUser(userId);
          if (closed) return;

          if (
            next.notificationCursor &&
            next.notificationCursor !== lastNotificationCursor
          ) {
            lastNotificationCursor = next.notificationCursor;
            const cursorId = next.notificationCursor.split(":")[1] ?? "";
            const alreadyPushed = Boolean(
              cursorId && pushedNotificationIds.has(cursorId)
            );
            if (!alreadyPushed) {
              let latestNotification = null;
              try {
                latestNotification = await getLatestNotificationForUser(userId);
              } catch {
                latestNotification = null;
              }
              if (closed) return;
              sendEvent("notification_sync", {
                cursor: next.notificationCursor,
                notification: latestNotification,
                at: Date.now(),
              });
            }
          }

          if (
            next.activityCursor &&
            next.activityCursor !== lastActivityCursor
          ) {
            lastActivityCursor = next.activityCursor;
            if (Date.now() - lastInMemoryDataAt > 2_500) {
              sendEvent("data_updated", {
                cursor: next.activityCursor,
                at: Date.now(),
              });
            }
          }
        } catch {
          // Biarkan koneksi tetap hidup; percobaan berikutnya berjalan di siklus timer selanjutnya
        } finally {
          checkingCursor = false;
        }
      }, CURSOR_CHECK_MS);

      const heartbeatTimer = setInterval(() => {
        sendRaw(": ping\n\n");
      }, HEARTBEAT_MS);

      const cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(cursorTimer);
        clearInterval(heartbeatTimer);
        clearTimeout(lifetimeTimer);
        unsubscribe();
        request.signal.removeEventListener("abort", cleanup);
        try {
          controller.close();
        } catch {
          // Stream mungkin sudah ditutup oleh client
        }
      };

      const lifetimeTimer = setTimeout(() => {
        sendEvent("reconnect", { reason: "refresh", at: Date.now() });
        cleanup();
      }, MAX_STREAM_MS);

      cleanupStream = cleanup;
      request.signal.addEventListener("abort", cleanup);

      sendRaw("retry: 500\n");
      sendEvent("connected", { ok: true, at: Date.now() });
    },
    cancel() {
      cleanupStream?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "private, no-cache, no-store, no-transform",
      Vary: "Cookie",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
