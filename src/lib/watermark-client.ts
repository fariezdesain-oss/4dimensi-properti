"use client";

import {
  DEFAULT_WATERMARK_CONFIG,
  watermarkConfigSchema,
  type WatermarkConfig,
} from "./watermark-config";

const CACHE_TTL_MS = 30_000;

let cachedConfig: WatermarkConfig | null = null;
let cachedAt = 0;

export function setCachedWatermarkConfig(config: WatermarkConfig) {
  cachedConfig = config;
  cachedAt = Date.now();
}

export function invalidateWatermarkConfigCache() {
  cachedConfig = null;
  cachedAt = 0;
}

export async function getCachedWatermarkConfig(
  forceRefresh = false
): Promise<WatermarkConfig> {
  if (
    !forceRefresh &&
    cachedConfig &&
    Date.now() - cachedAt < CACHE_TTL_MS
  ) {
    return cachedConfig;
  }

  try {
    const res = await fetch("/api/settings/watermark", { cache: "no-store" });
    if (!res.ok) {
      return cachedConfig ?? { ...DEFAULT_WATERMARK_CONFIG };
    }
    const data = (await res.json().catch(() => null)) as {
      watermark?: unknown;
    } | null;
    if (!data || !("watermark" in data) || !data.watermark) {
      return { ...DEFAULT_WATERMARK_CONFIG };
    }
    const parsed = watermarkConfigSchema.safeParse(data.watermark);
    if (!parsed.success) {
      return { ...DEFAULT_WATERMARK_CONFIG };
    }
    setCachedWatermarkConfig(parsed.data);
    return parsed.data;
  } catch {
    return cachedConfig ?? { ...DEFAULT_WATERMARK_CONFIG };
  }
}
