export const MCP_READ_CACHE_TTL_MS = 45_000;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const mcpReadCache = new Map<string, CacheEntry<unknown>>();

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
  mcpReadCache.set(key, { value: fresh, expiresAt: now + ttlMs });
  return fresh;
}

