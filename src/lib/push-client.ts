"use client";

export function isWebPushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "Notification" in window &&
    "serviceWorker" in navigator &&
    "PushManager" in window
  );
}

export function getNotificationPermission(): NotificationPermission | "unsupported" {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  return Notification.permission;
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function getCurrentPushSubscription(): Promise<PushSubscription | null> {
  if (!isWebPushSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return null;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function subscribeCurrentDeviceToPush(
  vapidPublicKey: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isWebPushSupported()) {
    return {
      ok: false,
      error:
        "Browser ini belum mendukung Web Push. Di iPhone/iPad, pasang aplikasi ke Layar Utama terlebih dahulu (iOS 16.4+).",
    };
  }

  let permission = Notification.permission;
  if (permission === "default") {
    permission = await Notification.requestPermission();
  }
  if (permission !== "granted") {
    return {
      ok: false,
      error:
        "Izin notifikasi ditolak di browser. Aktifkan izin Notifikasi pada pengaturan situs lalu coba lagi.",
    };
  }

  try {
    let reg = await navigator.serviceWorker.getRegistration();
    if (!reg) {
      reg = await navigator.serviceWorker.register("/serwist/sw.js", {
        scope: "/",
      });
    }
    await navigator.serviceWorker.ready;

    let subscription = await reg.pushManager.getSubscription();
    if (!subscription) {
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
      });
    }

    const json = subscription.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
      return {
        ok: false,
        error: "Data langganan push dari browser tidak lengkap.",
      };
    }

    const res = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        endpoint: json.endpoint,
        keys: {
          p256dh: json.keys.p256dh,
          auth: json.keys.auth,
        },
      }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok) {
      return {
        ok: false,
        error: data.error ?? "Gagal mendaftarkan perangkat ke server push.",
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      error:
        "Gagal mengaktifkan push di perangkat ini. Pastikan memakai HTTPS atau mode produksi PWA.",
    };
  }
}

export async function unsubscribeCurrentDeviceFromPush(): Promise<void> {
  const existing = await getCurrentPushSubscription();
  if (!existing) return;

  try {
    await fetch("/api/push/subscribe", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: existing.endpoint }),
    });
  } catch {
    // Tetap lepas subscription lokal meski server sedang tidak terjangkau
  }

  try {
    await existing.unsubscribe();
  } catch {
    // Abaikan error unsubscribe
  }
}

export async function syncActivePushSubscriptionToCurrentUser(): Promise<boolean> {
  if (!isWebPushSupported() || Notification.permission !== "granted") {
    return false;
  }

  try {
    let reg = await navigator.serviceWorker.getRegistration();
    if (!reg) {
      reg = await navigator.serviceWorker.register("/serwist/sw.js", {
        scope: "/",
      });
    }
    await navigator.serviceWorker.ready;

    let subscription = await reg.pushManager.getSubscription();
    if (!subscription) {
      const settingsRes = await fetch("/api/settings", { cache: "no-store" });
      if (!settingsRes.ok) return false;
      const settingsData = (await settingsRes.json()) as {
        vapidPublicKey?: string | null;
      };
      const vapidPublicKey = settingsData.vapidPublicKey?.trim();
      if (!vapidPublicKey) return false;
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
      });
    }

    const json = subscription.toJSON();
    const endpoint = json.endpoint?.trim();
    const p256dh = json.keys?.p256dh?.trim();
    const auth = json.keys?.auth?.trim();
    if (!endpoint || !p256dh || !auth) return false;

    const res = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        endpoint,
        keys: { p256dh, auth },
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export const PUSH_SYNC_SESSION_KEY = "dp_push_synced_v1";

export function clearPushSyncSessionFlag(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(PUSH_SYNC_SESSION_KEY);
  } catch {
    // Abaikan bila sessionStorage dibatasi
  }
}

export async function detachCurrentDevicePushSubscription(): Promise<void> {
  clearPushSyncSessionFlag();
  const existing = await getCurrentPushSubscription();
  const endpoint = existing?.endpoint?.trim();
  if (!endpoint) return;

  try {
    await fetch("/api/push/subscribe", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint }),
      keepalive: true,
    });
  } catch {
    // Pelepasan langganan push bersifat best-effort agar logout tidak terhambat
  }
}
