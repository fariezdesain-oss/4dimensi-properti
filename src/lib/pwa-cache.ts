import { clearPushSyncSessionFlag } from "@/lib/push-client";
import { invalidateWatermarkConfigCache } from "@/lib/watermark-client";

export const SENSITIVE_RUNTIME_CACHES = [
  "catalog-read-apis",
  "apis",
  "pages",
  "pages-rsc",
  "pages-rsc-prefetch",
  "others",
  "next-data",
  "cloudinary-images",
] as const;

export async function clearAppRuntimeCaches(): Promise<void> {
  if (typeof window === "undefined") return;
  clearPushSyncSessionFlag();
  invalidateWatermarkConfigCache();
  if (!("caches" in window)) return;
  try {
    const keys = await window.caches.keys();
    const targets = new Set<string>(SENSITIVE_RUNTIME_CACHES);
    await Promise.allSettled(
      keys
        .filter((key) => targets.has(key))
        .map((key) => window.caches.delete(key))
    );
  } catch {
    // Abaikan bila Cache Storage tidak tersedia atau dibatasi browser
  }
}

