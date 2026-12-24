import crypto from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { mcpConnections, user } from "@/db/schema";
import { resolveEffectiveApprovalStatus } from "@/lib/admin-auth";

export const MCP_RATE_LIMIT_MAX_REQUESTS = 60;
export const MCP_RATE_LIMIT_WINDOW_MS = 60_000;
export const MCP_LAST_USED_THROTTLE_MS = 60_000;

interface RateLimitBucket {
  count: number;
  resetAtMs: number;
}

const MAX_MCP_RATE_LIMIT_ENTRIES = 2_000;
const rateLimitStore = new Map<string, RateLimitBucket>();

function pruneMcpRateLimitStore(now: number): void {
  if (rateLimitStore.size < MAX_MCP_RATE_LIMIT_ENTRIES) return;
  for (const [key, bucket] of rateLimitStore.entries()) {
    if (now >= bucket.resetAtMs) {
      rateLimitStore.delete(key);
    }
  }
  while (rateLimitStore.size >= MAX_MCP_RATE_LIMIT_ENTRIES) {
    const oldestKey = rateLimitStore.keys().next().value;
    if (!oldestKey) break;
    rateLimitStore.delete(oldestKey);
  }
}

export function resetMcpRateLimiterForTests() {
  rateLimitStore.clear();
}

export function generateMcpSlug(salesName?: string | null): string {
  const base = (salesName ?? "sales")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 20);
  const safeBase = base || "sales";
  const suffix = crypto.randomBytes(3).toString("hex");
  return `${safeBase}-${suffix}`;
}

export function hashMcpApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey, "utf8").digest("hex");
}

/**
 * Menghasilkan API key acak minimal 32 byte (256 bit entropi)
 * beserta awalan tampilan (keyPrefix) dan hash SHA-256 untuk disimpan di database.
 */
export function generateMcpApiKey(): {
  rawKey: string;
  keyPrefix: string;
  keyHash: string;
} {
  const randomToken = crypto.randomBytes(32).toString("hex");
  const rawKey = `mcp_${randomToken}`;
  const keyPrefix = rawKey.slice(0, 12);
  const keyHash = hashMcpApiKey(rawKey);
  return { rawKey, keyPrefix, keyHash };
}

/**
 * Membandingkan API key mentah dengan hash SHA-256 tersimpan memakai
 * perbandingan waktu-konstan (crypto.timingSafeEqual).
 */
export function verifyMcpKeyConstantTime(
  rawKey: string,
  expectedHashHex: string
): boolean {
  if (!rawKey || !expectedHashHex) {
    return false;
  }

  const candidateHex = hashMcpApiKey(rawKey);
  if (candidateHex.length !== expectedHashHex.length) {
    return false;
  }

  try {
    const candidateBuf = Buffer.from(candidateHex, "hex");
    const expectedBuf = Buffer.from(expectedHashHex, "hex");
    if (candidateBuf.length === 0 || candidateBuf.length !== expectedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(candidateBuf, expectedBuf);
  } catch {
    return false;
  }
}

export function extractBearerToken(
  authorizationHeader: string | null | undefined
): string | null {
  if (!authorizationHeader) return null;
  const match = authorizationHeader.match(/^Bearer\s+(\S+)$/i);
  return match ? match[1].trim() : null;
}

export function checkMcpRateLimit(
  bucketKey: string,
  maxRequests = MCP_RATE_LIMIT_MAX_REQUESTS,
  windowMs = MCP_RATE_LIMIT_WINDOW_MS,
  now = Date.now()
): { allowed: boolean; remaining: number; resetAtMs: number } {
  const existing = rateLimitStore.get(bucketKey);

  if (!existing || now >= existing.resetAtMs) {
    pruneMcpRateLimitStore(now);
    const nextBucket: RateLimitBucket = {
      count: 1,
      resetAtMs: now + windowMs,
    };
    rateLimitStore.set(bucketKey, nextBucket);
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - 1),
      resetAtMs: nextBucket.resetAtMs,
    };
  }

  if (existing.count >= maxRequests) {
    return {
      allowed: false,
      remaining: 0,
      resetAtMs: existing.resetAtMs,
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - existing.count),
    resetAtMs: existing.resetAtMs,
  };
}

export function shouldUpdateLastUsedAt(
  lastUsedAt: Date | string | null | undefined,
  now = Date.now(),
  throttleMs = MCP_LAST_USED_THROTTLE_MS
): boolean {
  if (!lastUsedAt) return true;
  const ts =
    lastUsedAt instanceof Date
      ? lastUsedAt.getTime()
      : new Date(lastUsedAt).getTime();
  if (!Number.isFinite(ts)) return true;
  return now - ts >= throttleMs;
}

export type McpAuthResult =
  | {
      ok: true;
      connectionId: string;
      userId: string;
      slug: string;
    }
  | {
      ok: false;
      status: 401 | 403 | 429;
      error: string;
    };

export async function authenticateMcpRequest(params: {
  slug: string;
  authorizationHeader: string | null | undefined;
  now?: number;
}): Promise<McpAuthResult> {
  const now = params.now ?? Date.now();
  const slug = params.slug.trim();

  if (!slug) {
    return { ok: false, status: 401, error: "Jalur MCP tidak valid." };
  }

  const bearerToken = extractBearerToken(params.authorizationHeader);
  if (!bearerToken) {
    return {
      ok: false,
      status: 401,
      error: "Header Authorization Bearer API key wajib disertakan.",
    };
  }

  const [connection] = await db
    .select({
      id: mcpConnections.id,
      userId: mcpConnections.userId,
      slug: mcpConnections.slug,
      keyHash: mcpConnections.keyHash,
      lastUsedAt: mcpConnections.lastUsedAt,
      userEmail: user.email,
      userApprovalStatus: user.approvalStatus,
    })
    .from(mcpConnections)
    .innerJoin(user, eq(mcpConnections.userId, user.id))
    .where(
      and(eq(mcpConnections.slug, slug), isNull(mcpConnections.revokedAt))
    )
    .limit(1);

  if (!connection) {
    return {
      ok: false,
      status: 401,
      error: "Jalur MCP tidak ditemukan atau sudah dicabut.",
    };
  }

  const effectiveApproval = resolveEffectiveApprovalStatus({
    email: connection.userEmail,
    approvalStatus: connection.userApprovalStatus,
  });
  if (effectiveApproval !== "approved") {
    return {
      ok: false,
      status: 403,
      error: "Akun pemilik jalur MCP sedang tidak aktif atau menunggu persetujuan.",
    };
  }

  const matched = verifyMcpKeyConstantTime(bearerToken, connection.keyHash);
  if (!matched) {
    return {
      ok: false,
      status: 401,
      error: "API key MCP tidak cocok untuk jalur ini.",
    };
  }

  const rate = checkMcpRateLimit(
    `mcp-slug:${slug}`,
    MCP_RATE_LIMIT_MAX_REQUESTS,
    MCP_RATE_LIMIT_WINDOW_MS,
    now
  );
  if (!rate.allowed) {
    return {
      ok: false,
      status: 429,
      error:
        "Terlalu banyak permintaan ke jalur MCP ini. Tunggu beberapa saat lalu coba lagi.",
    };
  }

  if (shouldUpdateLastUsedAt(connection.lastUsedAt, now)) {
    await db
      .update(mcpConnections)
      .set({ lastUsedAt: new Date(now) })
      .where(eq(mcpConnections.id, connection.id));
  }

  return {
    ok: true,
    connectionId: connection.id,
    userId: connection.userId,
    slug: connection.slug,
  };
}

