export const MCP_READ_CACHE_TTL_MS = 10_000;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const MAX_MCP_CACHE_ENTRIES = 500;
const mcpReadCache = new Map<string, CacheEntry<unknown>>();

function pruneMcpReadCache(now: number): void {
  if (mcpReadCache.size < MAX_MCP_CACHE_ENTRIES) return;
  for (const [key, entry] of mcpReadCache.entries()) {
    if (now >= entry.expiresAt) {
      mcpReadCache.delete(key);
    }
  }
  while (mcpReadCache.size >= MAX_MCP_CACHE_ENTRIES) {
    const oldestKey = mcpReadCache.keys().next().value;
    if (!oldestKey) break;
    mcpReadCache.delete(oldestKey);
  }
}

export function clearMcpReadCache() {
  mcpReadCache.clear();
}

export async function getOrSetMcpCache<T>(
  key: string,
  loader: () => Promise<T>,
  ttlMs = MCP_READ_CACHE_TTL_MS,
  now = Date.now()
): Promise<T> {
  const cached = mcpReadCache.get(key) as CacheEntry<T> | undefined;
  if (cached && now < cached.expiresAt) {
    return cached.value;
  }
  const fresh = await loader();
  pruneMcpReadCache(now);
  mcpReadCache.set(key, { value: fresh, expiresAt: now + ttlMs });
  return fresh;
}

