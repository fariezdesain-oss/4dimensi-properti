interface RateLimitEntry {
  timestamps: number[];
  lastSeen: number;
}

const MAX_STORE_ENTRIES = 2_000;
const rateLimitStore = new Map<string, RateLimitEntry>();

function pruneStore(nowMs: number, maxWindowMs: number): void {
  if (rateLimitStore.size < MAX_STORE_ENTRIES) {
    return;
  }
  const cutoff = nowMs - maxWindowMs;
  for (const [key, entry] of rateLimitStore.entries()) {
    if (entry.lastSeen < cutoff) {
      rateLimitStore.delete(key);
    }
  }
  while (rateLimitStore.size >= MAX_STORE_ENTRIES) {
    const oldestKey = rateLimitStore.keys().next().value;
    if (!oldestKey) break;
    rateLimitStore.delete(oldestKey);
  }
}

function extractLastHop(headerValue: string | null): string | null {
  if (!headerValue) return null;
  const parts = headerValue
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const last = parts[parts.length - 1];
  return last ? last.slice(0, 64) : null;
}

export function extractClientIp(request: Request): string {
  const vercelForwarded = extractLastHop(
    request.headers.get("x-vercel-forwarded-for")
  );
  if (vercelForwarded) return vercelForwarded;

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);

  const forwarded = extractLastHop(request.headers.get("x-forwarded-for"));
  if (forwarded) return forwarded;

  return "unknown";
}

export function checkPublicRateLimit(
  request: Request,
  options: { bucket: string; limit: number; windowMs: number },
  nowMs: number = Date.now()
): { allowed: boolean; retryAfterSec: number } {
  const ip = extractClientIp(request);
  const key = `${options.bucket}:${ip}`;
  const cutoff = nowMs - options.windowMs;

  pruneStore(nowMs, options.windowMs);

  const existing = rateLimitStore.get(key);
  const recent = existing
    ? existing.timestamps.filter((ts) => ts > cutoff)
    : [];

  if (recent.length >= options.limit) {
    const oldest = recent[0] ?? nowMs;
    const retryAfterSec = Math.max(
      1,
      Math.ceil((oldest + options.windowMs - nowMs) / 1000)
    );
    rateLimitStore.set(key, { timestamps: recent, lastSeen: nowMs });
    return { allowed: false, retryAfterSec };
  }

  recent.push(nowMs);
  rateLimitStore.set(key, { timestamps: recent, lastSeen: nowMs });
  return { allowed: true, retryAfterSec: 0 };
}

/**
 * Memblokir POST lintas-situs (mis. form/bot dari domain lain) sambil tetap
 * mengizinkan fetch same-origin dengan `credentials: "omit"` dan
 * `referrerPolicy: "no-referrer"` serta pemanggilan server/test tanpa header ini.
 */
export function isCrossSitePostBlocked(request: Request): boolean {
  const fetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
  return fetchSite === "cross-site";
}

export function clearPublicRateLimitStoreForTests(): void {
  rateLimitStore.clear();
}
