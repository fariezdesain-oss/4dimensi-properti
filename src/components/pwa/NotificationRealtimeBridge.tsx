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
import { syncActivePushSubscriptionToCurrentUser } from "@/lib/push-client";
import {
  emitRealtimeDataUpdate,
  REALTIME_SYNC_EVENT,
} from "@/lib/use-realtime-sync";

const POLL_INTERVAL_MS = 45_000;
const MIN_CHECK_GAP_MS = 4_000;
const PUSH_SYNC_SESSION_KEY = "dp_push_synced_v1";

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
  message: string;
}

function getToastTargetUrl(item: UnreadApiItem): string {
  if (item.type === "account_pending") return "/pengaturan#kelola-tim-sales";
  if (!item.projectId) return "/notifikasi";
  if (
    item.type === "project_create" ||
    item.type === "project_update" ||
    item.type === "maps_request"
  ) {
    return `/perumahan/${item.projectId}`;
  }
  if (item.type === "project_delete") {
    return "/notifikasi";
  }
  return `/perumahan/${item.projectId}/unit`;
}

function getToastTitle(item: UnreadApiItem): string {
  switch (item.type) {
    case "low_stock":
      return `Stok Menipis: ${item.projectName}`;
    case "unit_sold":
      return `Unit Terjual: ${item.projectName}`;
    case "unit_booked":
      return `Unit Dibooking: ${item.projectName}`;
    case "maps_request":
      return `Minta Lokasi Maps: ${item.projectName}`;
    case "account_pending":
      return "Pendaftar Akun Baru";
    default:
      return item.projectName || "Notifikasi Baru";
  }
}

export function NotificationRealtimeProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [unreadCount, setUnreadCount] = useState(0);

  return (
    <NotificationUnreadContext.Provider value={unreadCount}>
      {children}
      <NotificationRealtimeBridge onUnreadCountChange={setUnreadCount} />
    </NotificationUnreadContext.Provider>
  );
}

export function NotificationRealtimeBridge({
  onUnreadCountChange,
}: {
  onUnreadCountChange?: (count: number) => void;
}) {
  const [toast, setToast] = useState<LiveToast | null>(null);
  const initializedRef = useRef(false);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);
  const lastCheckRef = useRef(0);
  const onUnreadCountChangeRef = useRef(onUnreadCountChange);

  useEffect(() => {
    onUnreadCountChangeRef.current = onUnreadCountChange;
  }, [onUnreadCountChange]);

  useEffect(() => {
    let cancelled = false;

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

    let intervalId: number | null = null;

    const stopPolling = () => {
      cancelled = true;
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };

    const checkUnread = async (options?: { force?: boolean }) => {
      if (cancelled || inFlightRef.current) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        return;
      }
      const now = Date.now();
      if (!options?.force && now - lastCheckRef.current < MIN_CHECK_GAP_MS) {
        return;
      }
      inFlightRef.current = true;
      lastCheckRef.current = now;
      try {
        const res = await fetch("/api/notifications?filter=unread", {
          cache: "no-store",
        });
        if (res.status === 401) {
          stopPolling();
          window.location.replace("/masuk");
          return;
        }
        if (res.status === 403) {
          const body = (await res.json().catch(() => null)) as {
            code?: string;
          } | null;
          if (body?.code === "ACCOUNT_NOT_APPROVED") {
            stopPolling();
            window.location.replace("/menunggu-persetujuan");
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

        const latest = fresh[0];
        const hasLowStock = fresh.some((item) => item.type === "low_stock");
        playNotificationChime(hasLowStock ? "low_stock" : "default");
        emitRealtimeDataUpdate();

        showToast({
          id: latest.id,
          title:
            fresh.length > 1
              ? `${fresh.length} Notifikasi Baru`
              : getToastTitle(latest),
          body: latest.message,
          url: getToastTargetUrl(latest),
          isLowStock: hasLowStock,
        });
      } catch {
        // Biarkan senyap saat offline
      } finally {
        inFlightRef.current = false;
      }
    };

    void checkUnread({ force: true });

    let alreadySyncedPush = false;
    try {
      alreadySyncedPush = window.sessionStorage.getItem(PUSH_SYNC_SESSION_KEY) === "1";
    } catch {
      alreadySyncedPush = false;
    }
    if (!alreadySyncedPush) {
      void syncActivePushSubscriptionToCurrentUser().then((synced) => {
        if (!synced) return;
        try {
          window.sessionStorage.setItem(PUSH_SYNC_SESSION_KEY, "1");
        } catch {
          // Abaikan pada mode privat yang membatasi sessionStorage
        }
      });
    }

    intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void checkUnread();
      }
    }, POLL_INTERVAL_MS);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void checkUnread();
      }
    };

    const handleNotificationsUpdated = () => {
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
        };
      } | null;
      if (msg?.type !== "DP_PUSH_RECEIVED") return;

      const isLowStock = msg.payload?.notificationType === "low_stock";
      playNotificationChime(isLowStock ? "low_stock" : "default");
      emitRealtimeDataUpdate();

      showToast({
        id: `push-${Date.now()}`,
        title: msg.payload?.title || "4Dimensi Properti",
        body: msg.payload?.body || "Ada pembaruan terbaru pada katalog.",
        url: msg.payload?.url || "/notifikasi",
        isLowStock,
      });
    };

    const handleFirstGesture = () => {
      primeNotificationAudio();
      window.removeEventListener("pointerdown", handleFirstGesture);
      window.removeEventListener("touchstart", handleFirstGesture);
      window.removeEventListener("keydown", handleFirstGesture);
    };

    window.addEventListener("pointerdown", handleFirstGesture, { passive: true });
    window.addEventListener("touchstart", handleFirstGesture, { passive: true });
    window.addEventListener("keydown", handleFirstGesture, { passive: true });
    window.addEventListener("focus", handleVisibility);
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
      window.removeEventListener("focus", handleVisibility);
      window.removeEventListener(REALTIME_SYNC_EVENT, handleNotificationsUpdated);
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
