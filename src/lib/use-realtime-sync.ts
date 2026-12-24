"use client";

import { useEffect, useRef } from "react";

export const REALTIME_SYNC_EVENT = "vk:notifications-updated";
const REALTIME_CHANNEL_NAME = "dp-realtime-sync";

/**
 * Menyiarkan sinyal pembaruan data ke seluruh komponen di tab aktif
 * maupun tab lain (melalui BroadcastChannel) agar UI langsung tersinkron
 * tanpa pengguna perlu menekan refresh browser.
 */
export function emitRealtimeDataUpdate(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(REALTIME_SYNC_EVENT));
  if (typeof BroadcastChannel !== "undefined") {
    try {
      const channel = new BroadcastChannel(REALTIME_CHANNEL_NAME);
      channel.postMessage("sync");
      channel.close();
    } catch {
      // Abaikan bila BroadcastChannel tidak tersedia
    }
  }
}

interface UseRealtimeSyncOptions {
  enabled?: boolean;
  intervalMs?: number;
  minGapMs?: number;
}

/**
 * Menjalankan callback refresh secara senyap ketika:
 * - ada event notifikasi / pembaruan data (`vk:notifications-updated`)
 * - ada siaran lintas tab (`BroadcastChannel`)
 * - tab kembali aktif / fokus (`visibilitychange` / `focus`)
 * - interval berkala `intervalMs` saat tab terlihat dan online
 */
export function useRealtimeSync(
  onRefresh: () => void | Promise<void>,
  options?: UseRealtimeSyncOptions
): void {
  const enabled = options?.enabled ?? true;
  const intervalMs = options?.intervalMs;
  const minGapMs = options?.minGapMs ?? 3000;

  const callbackRef = useRef(onRefresh);
  const lastRunRef = useRef(0);
  const inFlightRef = useRef(false);
  const pendingSyncRef = useRef(false);
  const queuedRef = useRef(false);
  const queuedForceRef = useRef(false);

  useEffect(() => {
    callbackRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    const trigger = (triggerOptions?: {
      ignoreVisibility?: boolean;
      force?: boolean;
    }) => {
      const ignoreVisibility = triggerOptions?.ignoreVisibility ?? false;
      const force = triggerOptions?.force ?? false;
      if (
        !ignoreVisibility &&
        document.visibilityState === "hidden"
      ) {
        return;
      }
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        return;
      }
      if (inFlightRef.current) {
        queuedRef.current = true;
        if (force) {
          queuedForceRef.current = true;
        }
        return;
      }
      const now = Date.now();
      if (!force && now - lastRunRef.current < minGapMs) {
        return;
      }
      lastRunRef.current = now;
      inFlightRef.current = true;
      Promise.resolve(callbackRef.current()).finally(() => {
        inFlightRef.current = false;
        if (queuedRef.current) {
          const nextForce = queuedForceRef.current;
          queuedRef.current = false;
          queuedForceRef.current = false;
          trigger({ force: nextForce });
        }
      });
    };

    const handleSyncEvent = () => {
      if (document.visibilityState === "hidden") {
        pendingSyncRef.current = true;
        return;
      }
      pendingSyncRef.current = false;
      trigger({ force: true });
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        if (pendingSyncRef.current) {
          pendingSyncRef.current = false;
          trigger({ force: true });
        } else {
          trigger();
        }
      }
    };
    const handleFocus = () => {
      if (pendingSyncRef.current) {
        pendingSyncRef.current = false;
        trigger({ force: true });
      } else {
        trigger();
      }
    };

    window.addEventListener(REALTIME_SYNC_EVENT, handleSyncEvent);
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibility);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel(REALTIME_CHANNEL_NAME);
        channel.addEventListener("message", handleSyncEvent);
      } catch {
        channel = null;
      }
    }

    const intervalId =
      typeof intervalMs === "number" && intervalMs > 0
        ? window.setInterval(() => trigger(), intervalMs)
        : null;

    return () => {
      window.removeEventListener(REALTIME_SYNC_EVENT, handleSyncEvent);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
      if (channel) {
        channel.removeEventListener("message", handleSyncEvent);
        channel.close();
      }
      if (intervalId !== null) {
        window.clearInterval(intervalId);
      }
    };
  }, [enabled, intervalMs, minGapMs]);
}

interface UsePublicVersionSyncOptions {
  enabled?: boolean;
  intervalMs?: number;
}

/**
 * Memeriksa versi sinkronisasi publik yang ringan (`/api/public/sync-version`).
 * Hanya memanggil `onChanged` ketika timestamp versi di server benar-benar berubah,
 * sehingga halaman katalog dan detail publik ikut realtime namun tetap hemat beban DB.
 */
export function usePublicVersionSync(
  onChanged: () => void | Promise<void>,
  options?: UsePublicVersionSyncOptions
): void {
  const enabled = options?.enabled ?? true;
  const intervalMs = options?.intervalMs ?? 5_000;

  const callbackRef = useRef(onChanged);
  const lastVersionRef = useRef<string | null>(null);
  const inFlightRef = useRef(false);
  const backoffUntilRef = useRef(0);

  useEffect(() => {
    callbackRef.current = onChanged;
  }, [onChanged]);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    let cancelled = false;

    const checkVersion = async () => {
      if (cancelled || inFlightRef.current) return;
      if (Date.now() < backoffUntilRef.current) return;
      if (document.visibilityState === "hidden") return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        return;
      }
      inFlightRef.current = true;
      try {
        const res = await fetch("/api/public/sync-version", {
          cache: "no-store",
        });
        if (res.status === 429) {
          const retryAfterRaw = Number(res.headers.get("retry-after") ?? "");
          const retrySec =
            Number.isFinite(retryAfterRaw) && retryAfterRaw > 0
              ? Math.min(120, Math.max(5, Math.ceil(retryAfterRaw)))
              : 15;
          backoffUntilRef.current = Date.now() + retrySec * 1000;
          return;
        }
        if (res.status >= 500) {
          backoffUntilRef.current = Date.now() + 10_000;
          return;
        }
        if (!res.ok) return;
        backoffUntilRef.current = 0;
        const data = (await res.json()) as { version?: unknown };
        const nextVersion =
          typeof data.version === "string" ? data.version.trim() : "";
        if (!nextVersion) return;

        if (lastVersionRef.current === null) {
          lastVersionRef.current = nextVersion;
          return;
        }
        if (nextVersion !== lastVersionRef.current) {
          lastVersionRef.current = nextVersion;
          await callbackRef.current();
        }
      } catch {
        // Biarkan senyap saat jaringan terputus sementara
      } finally {
        inFlightRef.current = false;
      }
    };

    void checkVersion();

    const intervalId = window.setInterval(() => {
      void checkVersion();
    }, intervalMs);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void checkVersion();
      }
    };

    const handleSyncChannel = () => {
      void checkVersion();
    };

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel(REALTIME_CHANNEL_NAME);
        channel.addEventListener("message", handleSyncChannel);
      } catch {
        channel = null;
      }
    }

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", handleVisibility);
      if (channel) {
        channel.removeEventListener("message", handleSyncChannel);
        channel.close();
      }
    };
  }, [enabled, intervalMs]);
}
