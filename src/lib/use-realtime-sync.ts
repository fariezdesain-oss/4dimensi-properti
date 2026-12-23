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
