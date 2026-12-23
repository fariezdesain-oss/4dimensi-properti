import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { appSettings } from "@/db/schema";

export const DEFAULT_BROCHURE_FEATURE_ENABLED = true;

export function getUserBrochureFeatureKey(userId: string): string {
  return `brochure_feature_enabled:${userId}`;
}

export const brochureFeaturePatchSchema = z.object({
  enabled: z.boolean({
    message: "Status fitur brosur harus berupa nilai boolean.",
  }),
});

export function parseBrochureFeatureEnabled(
  raw: string | null | undefined
): boolean {
  if (raw === null || raw === undefined) {
    return DEFAULT_BROCHURE_FEATURE_ENABLED;
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === "") {
    return DEFAULT_BROCHURE_FEATURE_ENABLED;
  }
  if (normalized === "false" || normalized === "0" || normalized === "off") {
    return false;
  }
  if (normalized === "true" || normalized === "1" || normalized === "on") {
    return true;
  }
  return DEFAULT_BROCHURE_FEATURE_ENABLED;
}

export function serializeBrochureFeatureEnabled(
  enabled: boolean
): "true" | "false" {
  return enabled ? "true" : "false";
}

export async function isUserBrochureFeatureEnabled(
  userId: string
): Promise<boolean> {
  const cleanUserId = userId.trim();
  if (!cleanUserId) {
    return DEFAULT_BROCHURE_FEATURE_ENABLED;
  }

  const [row] = await db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, getUserBrochureFeatureKey(cleanUserId)))
    .limit(1);

  return parseBrochureFeatureEnabled(row?.value ?? null);
}

