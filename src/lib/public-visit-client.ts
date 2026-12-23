"use client";

const VISITOR_DEVICE_KEY = "dp_pub_vid_v1";

function generateDeviceId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  const rand = Math.random().toString(36).slice(2, 12);
  const rand2 = Math.random().toString(36).slice(2, 12);
  return `v-${Date.now().toString(36)}-${rand}${rand2}`;
}

export function getOrCreateVisitorDeviceId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const existing = window.localStorage.getItem(VISITOR_DEVICE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{16,80}$/.test(existing)) {
      return existing;
    }
    const created = generateDeviceId();
    window.localStorage.setItem(VISITOR_DEVICE_KEY, created);
    return created;
  } catch {
    return null;
  }
}

export function trackPublicVisit(
  linkType: "catalog" | "project",
  shareId: string
): void {
  if (typeof window === "undefined" || !shareId) return;
  const deviceId = getOrCreateVisitorDeviceId();

  try {
    void fetch("/api/public/visit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-store",
      keepalive: true,
      body: JSON.stringify({
        linkType,
        shareId,
        deviceId,
      }),
    }).catch(() => {
      // Pelacakan bersifat best-effort agar tidak mengganggu halaman publik
    });
  } catch {
    // Abaikan error sinkron pada browser lama
  }
}
