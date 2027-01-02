"use client";

import Link from "next/link";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AlertTriangle, Bell, X } from "lucide-react";
import {
  playNotificationChime,
  primeNotificationAudio,
} from "@/lib/notification-sound";
import {
  PUSH_SYNC_SESSION_KEY,
  syncActivePushSubscriptionToCurrentUser,
} from "@/lib/push-client";
import { clearAppRuntimeCaches } from "@/lib/pwa-cache";
import {
  emitRealtimeDataUpdate,
  REALTIME_SYNC_EVENT,
} from "@/lib/use-realtime-sync";

const POLL_INTERVAL_SSE_CONNECTED_MS = 12_000;
const POLL_INTERVAL_FALLBACK_MS = 8_000;
const MIN_CHECK_GAP_MS = 2_000;

const NotificationUnreadContext = createContext<number>(0);

export function useNotificationUnreadCount(): number {
  return useContext(NotificationUnreadContext);
}

interface LiveToast {
  id: string;
  title: string;
  body: string;
  url: string;
  isLowStock: boolean;
}

interface UnreadApiItem {
  id: string;
  type: string;
  projectId: string | null;
  projectName: string;
  actorId?: string | null;
  message: string;
}

function getToastTargetUrl(item: UnreadApiItem): string {
  const cleanId = item.id?.trim();
  if (cleanId) {
    return `/notifikasi?focus=${encodeURIComponent(cleanId)}`;
  }
  return "/notifikasi";
}

function extractFocusIdFromUrl(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url, "http://localhost");
    const focus = parsed.searchParams.get("focus")?.trim();
    return focus || null;
  } catch {
    return null;
  }
}

export function getToastTitle(item: UnreadApiItem): string {
  switch (item.type) {
    case "low_stock":
      return `Stok Menipis: ${item.projectName}`;
    case "unit_sold":
      return `Unit Terjual: ${item.projectName}`;
    case "unit_undo_sold":
      return `Batal Terjual: ${item.projectName}`;
    case "unit_booked":
      return `Unit Dibooking: ${item.projectName}`;
    case "unit_undo_booked":
      return `Batal Booking: ${item.projectName}`;
    case "project_create":
      return `Perumahan Baru: ${item.projectName}`;
    case "project_update":
      return `Perumahan Diperbarui: ${item.projectName}`;
    case "project_delete":
      return `Perumahan Dihapus: ${item.projectName}`;
    case "unit_create":
      return `Unit Baru: ${item.projectName}`;
    case "unit_update":
      return `Unit Diperbarui: ${item.projectName}`;
    case "unit_delete":
      return `Unit Dihapus: ${item.projectName}`;
    case "maps_request":
      return `Minta Lokasi Maps: ${item.projectName}`;
    case "account_pending":
      return "Pendaftar Akun Baru";
    default:
      return item.projectName || "Notifikasi Baru";
  }
}

export function NotificationRealtimeProvider({
  currentUserId,
  children,
}: {
  currentUserId?: string | null;
  children: ReactNode;
}) {
  const [unreadCount, setUnreadCount] = useState(0);

  return (
    <NotificationUnreadContext.Provider value={unreadCount}>
      {children}
      <NotificationRealtimeBridge
        currentUserId={currentUserId}
        onUnreadCountChange={setUnreadCount}
      />
    </NotificationUnreadContext.Provider>
  );
}

export function NotificationRealtimeBridge({
  currentUserId,
  onUnreadCountChange,
}: {
  currentUserId?: string | null;
  onUnreadCountChange?: (count: number) => void;
}) {
  const [toast, setToast] = useState<LiveToast | null>(null);
  const initializedRef = useRef(false);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);
  const queuedCheckRef = useRef(false);
  const queuedForceRef = useRef(false);
  const queuedSuppressToastRef = useRef(true);
  const lastCheckRef = useRef(0);
  const sseConnectedRef = useRef(false);
  const selfEmittingRef = useRef(false);
  const lastPollAtRef = useRef(0);
  const onUnreadCountChangeRef = useRef(onUnreadCountChange);
  const currentUserIdRef = useRef(currentUserId ?? null);

  useEffect(() => {
    onUnreadCountChangeRef.current = onUnreadCountChange;
  }, [onUnreadCountChange]);

  useEffect(() => {
    currentUserIdRef.current = currentUserId ?? null;
  }, [currentUserId]);

  useEffect(() => {
    let cancelled = false;
    let eventSource: EventSource | null = null;
    let sseReconnectTimer: number | null = null;
    let sseReconnectAttempt = 0;
    let pollTimerId: number | null = null;

    const emitDataUpdateFromBridge = () => {
      selfEmittingRef.current = true;
      try {
        emitRealtimeDataUpdate();
      } finally {
        selfEmittingRef.current = false;
      }
    };

    const showToast = (nextToast: LiveToast) => {
      if (cancelled) return;
      setToast(nextToast);
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setToast((prev) => (prev?.id === nextToast.id ? null : prev));
      }, 6500);
    };

    const handleIncomingNotificationPayload = (
      raw:
        | {
            notificationId?: string | null;
            type?: string;
            projectId?: string | null;
            projectName?: string;
            actorId?: string | null;
            message?: string;
          }
        | null
        | undefined
    ) => {
      if (!raw || !raw.message) {
        emitDataUpdateFromBridge();
        void checkUnread({ force: true });
        return;
      }

      const notifId = raw.notificationId?.trim() || "";
      if (notifId && seenIdsRef.current.has(notifId)) {
        emitDataUpdateFromBridge();
        void checkUnread({ force: true, suppressToast: true });
        return;
      }

      if (notifId) {
        seenIdsRef.current.add(notifId);
      }

      emitDataUpdateFromBridge();
      void checkUnread({ force: true, suppressToast: true });

      const activeUserId = currentUserIdRef.current;
      if (activeUserId && raw.actorId && raw.actorId === activeUserId) {
        return;
      }

      const isLowStock = raw.type === "low_stock";
      playNotificationChime(isLowStock ? "low_stock" : "default");

      const item: UnreadApiItem = {
        id: notifId,
        type: raw.type || "general",
        projectId: raw.projectId ?? null,
        projectName: raw.projectName || "Properti",
        actorId: raw.actorId ?? null,
        message: raw.message,
      };
      showToast({
        id: notifId || `sse-${Date.now()}`,
        title: getToastTitle(item),
        body: raw.message,
        url: getToastTargetUrl(item),
        isLowStock,
      });
    };

    const closeEventSource = () => {
      if (sseReconnectTimer !== null) {
        window.clearTimeout(sseReconnectTimer);
        sseReconnectTimer = null;
      }
      sseConnectedRef.current = false;
      if (eventSource) {
        eventSource.close();
        eventSource = null;
      }
    };

    const stopPolling = () => {
      cancelled = true;
      closeEventSource();
      if (pollTimerId !== null) {
        window.clearInterval(pollTimerId);
        pollTimerId = null;
      }
    };

    const checkUnread = async (options?: {
      force?: boolean;
      suppressToast?: boolean;
    }) => {
      if (cancelled) return;
      if (inFlightRef.current) {
        queuedCheckRef.current = true;
        if (options?.force) {
          queuedForceRef.current = true;
        }
        if (!options?.suppressToast) {
          queuedSuppressToastRef.current = false;
        }
        return;
      }
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        return;
      }
      const now = Date.now();
      if (!options?.force && now - lastCheckRef.current < MIN_CHECK_GAP_MS) {
        return;
      }
      inFlightRef.current = true;
      lastCheckRef.current = now;
      lastPollAtRef.current = now;
      try {
        const res = await fetch("/api/notifications?filter=unread", {
          cache: "no-store",
        });
        if (res.status === 401) {
          stopPolling();
          void clearAppRuntimeCaches().finally(() => {
            window.location.replace("/masuk");
          });
          return;
        }
        if (res.status === 403) {
          const body = (await res.json().catch(() => null)) as {
            code?: string;
          } | null;
          if (body?.code === "ACCOUNT_NOT_APPROVED") {
            stopPolling();
            void clearAppRuntimeCaches().finally(() => {
              window.location.replace("/menunggu-persetujuan");
            });
          }
          return;
        }
        if (!res.ok) return;
        const data = (await res.json()) as {
          items?: UnreadApiItem[];
          unreadCount?: number;
        };
        const items = data.items ?? [];
        const nextUnread =
          typeof data.unreadCount === "number" ? data.unreadCount : items.length;
        if (!cancelled) {
          onUnreadCountChangeRef.current?.(nextUnread);
        }

        if (!initializedRef.current) {
          seenIdsRef.current = new Set(items.map((item) => item.id));
          initializedRef.current = true;
          return;
        }

        const fresh = items.filter((item) => !seenIdsRef.current.has(item.id));
        if (fresh.length === 0) return;

        for (const item of fresh) {
          seenIdsRef.current.add(item.id);
        }

        emitDataUpdateFromBridge();

        if (options?.suppressToast) {
          return;
        }

        // Opsi 2A: toast & suara hanya muncul untuk aksi dari sales lain / sistem
        const activeUserId = currentUserIdRef.current;
        const toastEligible = fresh.filter(
          (item) => !activeUserId || !item.actorId || item.actorId !== activeUserId
        );
        if (toastEligible.length === 0) {
          return;
        }

        const latest = toastEligible[0];
        const hasLowStock = toastEligible.some(
          (item) => item.type === "low_stock"
        );
        playNotificationChime(hasLowStock ? "low_stock" : "default");

        showToast({
          id: latest.id,
          title:
            toastEligible.length > 1
              ? `${toastEligible.length} Notifikasi Baru`
              : getToastTitle(latest),
          body: latest.message,
          url: getToastTargetUrl(latest),
          isLowStock: hasLowStock,
        });
      } catch {
        // Biarkan senyap saat offline
      } finally {
        inFlightRef.current = false;
        if (!cancelled && queuedCheckRef.current) {
          const nextForce = queuedForceRef.current;
          const nextSuppress = queuedSuppressToastRef.current;
          queuedCheckRef.current = false;
          queuedForceRef.current = false;
          queuedSuppressToastRef.current = true;
          void checkUnread({ force: nextForce, suppressToast: nextSuppress });
        }
      }
    };

    const connectEventSource = () => {
      if (cancelled) return;
      if (eventSource && eventSource.readyState !== EventSource.CLOSED) return;
      if (eventSource && eventSource.readyState === EventSource.CLOSED) {
        closeEventSource();
      }
      if (typeof EventSource === "undefined") return;
      if (document.visibilityState === "hidden") return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        return;
      }

      try {
        const es = new EventSource("/api/realtime/stream");
        eventSource = es;

        es.addEventListener("open", () => {
          sseConnectedRef.current = true;
          sseReconnectAttempt = 0;
        });

        es.addEventListener("connected", () => {
          sseConnectedRef.current = true;
          sseReconnectAttempt = 0;
        });

        es.addEventListener("error", () => {
          sseConnectedRef.current = false;
          if (es.readyState === EventSource.CLOSED) {
            closeEventSource();
            void checkUnread({ force: true });
            if (
              !cancelled &&
              document.visibilityState === "visible" &&
              (typeof navigator === "undefined" || navigator.onLine !== false)
            ) {
              const delayMs = Math.min(
                30_000,
                3_000 * Math.pow(2, sseReconnectAttempt)
              );
              sseReconnectAttempt = Math.min(sseReconnectAttempt + 1, 4);
              sseReconnectTimer = window.setTimeout(() => {
                sseReconnectTimer = null;
                connectEventSource();
              }, delayMs);
            }
          }
        });

        es.addEventListener("data_updated", () => {
          emitDataUpdateFromBridge();
        });

        es.addEventListener("notification", (event) => {
          try {
            const parsed = JSON.parse((event as MessageEvent<string>).data) as {
              notificationId?: string | null;
              type?: string;
              projectId?: string | null;
              projectName?: string;
              actorId?: string | null;
              message?: string;
            };
            handleIncomingNotificationPayload(parsed);
          } catch {
            emitDataUpdateFromBridge();
            void checkUnread({ force: true });
          }
        });

        es.addEventListener("notification_sync", (event) => {
          try {
            const parsed = JSON.parse((event as MessageEvent<string>).data) as {
              notification?: {
                notificationId?: string | null;
                type?: string;
                projectId?: string | null;
                projectName?: string;
                actorId?: string | null;
                message?: string;
              } | null;
            };
            handleIncomingNotificationPayload(parsed.notification);
          } catch {
            emitDataUpdateFromBridge();
            void checkUnread({ force: true });
          }
        });

        es.addEventListener("reconnect", () => {
          closeEventSource();
          sseReconnectAttempt = 0;
          if (
            !cancelled &&
            document.visibilityState === "visible" &&
            (typeof navigator === "undefined" || navigator.onLine !== false)
          ) {
            sseReconnectTimer = window.setTimeout(() => {
              sseReconnectTimer = null;
              connectEventSource();
            }, 250);
          }
        });
      } catch {
        sseConnectedRef.current = false;
        eventSource = null;
      }
    };

    void checkUnread({ force: true });
    connectEventSource();

    const syncMarker = currentUserIdRef.current || "1";
    let alreadySyncedPush = false;
    try {
      alreadySyncedPush =
        window.sessionStorage.getItem(PUSH_SYNC_SESSION_KEY) === syncMarker;
    } catch {
      alreadySyncedPush = false;
    }
    if (!alreadySyncedPush) {
      void syncActivePushSubscriptionToCurrentUser().then((synced) => {
        if (!synced) return;
        try {
          window.sessionStorage.setItem(PUSH_SYNC_SESSION_KEY, syncMarker);
        } catch {
          // Abaikan pada mode privat yang membatasi sessionStorage
        }
      });
    }

    pollTimerId = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      const targetInterval = sseConnectedRef.current
        ? POLL_INTERVAL_SSE_CONNECTED_MS
        : POLL_INTERVAL_FALLBACK_MS;
      if (Date.now() - lastPollAtRef.current >= targetInterval) {
        void checkUnread();
      }
    }, 2_000);

    const handleFirstGesture = () => {
      primeNotificationAudio();
      window.removeEventListener("pointerdown", handleFirstGesture);
      window.removeEventListener("touchstart", handleFirstGesture);
      window.removeEventListener("keydown", handleFirstGesture);
    };

    const armAudioPrimeListeners = () => {
      window.removeEventListener("pointerdown", handleFirstGesture);
      window.removeEventListener("touchstart", handleFirstGesture);
      window.removeEventListener("keydown", handleFirstGesture);
      window.addEventListener("pointerdown", handleFirstGesture, {
        passive: true,
      });
      window.addEventListener("touchstart", handleFirstGesture, {
        passive: true,
      });
      window.addEventListener("keydown", handleFirstGesture, { passive: true });
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        armAudioPrimeListeners();
        connectEventSource();
        void checkUnread({ force: true });
      } else {
        closeEventSource();
      }
    };

    const handleFocus = () => {
      if (document.visibilityState === "visible") {
        connectEventSource();
        void checkUnread();
      }
    };

    const handleOnline = () => {
      connectEventSource();
      void checkUnread({ force: true });
    };

    const handleOffline = () => {
      closeEventSource();
    };

    const handleNotificationsUpdated = () => {
      if (selfEmittingRef.current) return;
      void checkUnread();
    };

    const handleSwMessage = (event: MessageEvent) => {
      const msg = event.data as {
        type?: string;
        payload?: {
          title?: string;
          body?: string;
          url?: string;
          notificationType?: string;
          osSoundPlayed?: boolean;
        };
      } | null;
      if (msg?.type !== "DP_PUSH_RECEIVED") return;

      const focusId = extractFocusIdFromUrl(msg.payload?.url);
      if (focusId && seenIdsRef.current.has(focusId)) {
        emitDataUpdateFromBridge();
        void checkUnread({ force: true, suppressToast: true });
        return;
      }

      if (focusId) {
        seenIdsRef.current.add(focusId);
      }

      const isLowStock = msg.payload?.notificationType === "low_stock";
      if (!msg.payload?.osSoundPlayed) {
        playNotificationChime(isLowStock ? "low_stock" : "default");
      }
      emitDataUpdateFromBridge();
      void checkUnread({ force: true, suppressToast: true });

      showToast({
        id: focusId || `push-${Date.now()}`,
        title: msg.payload?.title || "4Dimensi Properti",
        body: msg.payload?.body || "Ada pembaruan terbaru pada katalog.",
        url: msg.payload?.url || "/notifikasi",
        isLowStock,
      });
    };

    armAudioPrimeListeners();
    window.addEventListener("focus", handleFocus);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener(REALTIME_SYNC_EVENT, handleNotificationsUpdated);
    document.addEventListener("visibilitychange", handleVisibility);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", handleSwMessage);
    }

    return () => {
      stopPolling();
      window.removeEventListener("pointerdown", handleFirstGesture);
      window.removeEventListener("touchstart", handleFirstGesture);
      window.removeEventListener("keydown", handleFirstGesture);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener(
        REALTIME_SYNC_EVENT,
        handleNotificationsUpdated
      );
      document.removeEventListener("visibilitychange", handleVisibility);
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("message", handleSwMessage);
      }
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-[76px] right-3 left-3 sm:left-auto sm:bottom-5 sm:right-5 z-[110] sm:w-[360px] rounded-2xl border p-3.5 shadow-[0_14px_34px_rgba(17,24,20,0.18)] flex items-start gap-2.5 ${
        toast.isLowStock
          ? "border-[#DECBB0] bg-[#FAF4EA] text-[#171412] dark:border-[#6B4E26] dark:bg-[#261D10] dark:text-[#F5F2EC]"
          : "border-[#B8D8C8] bg-[#FFFFFF] text-[#171412] dark:border-[#245A46] dark:bg-[#13241D] dark:text-[#F5F2EC]"
      }`}
    >
      <span
        className={`w-8 h-8 rounded-xl inline-flex items-center justify-center shrink-0 mt-0.5 ${
          toast.isLowStock
            ? "bg-[#F3E2C2] text-[#7A4E16] dark:bg-[#3A2B15] dark:text-[#EAC996]"
            : "bg-[#EDF6F1] text-[#124231] dark:bg-[#0D281E] dark:text-[#86E5BE]"
        }`}
      >
        {toast.isLowStock ? (
          <AlertTriangle size={16} aria-hidden="true" />
        ) : (
          <Bell size={16} aria-hidden="true" />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-bold leading-tight truncate">
          {toast.title}
        </p>
        <p className="text-[12px] text-[#575049] dark:text-[#C5BFB6] mt-0.5 line-clamp-2">
          {toast.body}
        </p>
        <Link
          href={toast.url}
          onClick={() => setToast(null)}
          className="inline-block text-[12px] font-semibold text-[#134E3A] dark:text-[#6EE7B7] hover:underline mt-1.5"
        >
          Lihat Detail
        </Link>
      </div>
      <button
        type="button"
        onClick={() => setToast(null)}
        className="w-7 h-7 rounded-lg inline-flex items-center justify-center shrink-0 bg-transparent border-0 text-[#575049] dark:text-[#B5AEA3] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
        aria-label="Tutup pemberitahuan"
      >
        <X size={15} aria-hidden="true" />
      </button>
    </div>
  );
}
