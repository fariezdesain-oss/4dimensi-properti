import { NextResponse } from "next/server";
import { db } from "@/db";
import { appSettings } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, zodErrorResponse } from "@/lib/api-utils";
import {
  getUserBrochureFeatureKey,
  parseBrochureFeatureEnabled,
} from "@/lib/brochure-feature";
import {
  getGoogleServiceAccountEmail,
  getUserGoogleSheetKey,
  getUserLastExportKey,
  isGoogleServiceAccountConfigured,
  isGoogleSheetConfigured,
} from "@/lib/google-sheets";
import { requireApiSession } from "@/lib/session";
import { lowStockThresholdSchema } from "@/lib/validators";
import {
  getUserWatermarkSettingKey,
  parseStoredWatermarkConfig,
  toWatermarkSummary,
} from "@/lib/watermark-config";

export const dynamic = "force-dynamic";

const LOW_STOCK_KEY = "low_stock_threshold";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, must-revalidate",
  Vary: "Cookie",
} as const;

async function readSettingsSummary(userId: string) {
  const rows = await db
    .select({ key: appSettings.key, value: appSettings.value })
    .from(appSettings);

  const map = new Map(rows.map((r) => [r.key, r.value]));
  const rawThreshold = Number(map.get(LOW_STOCK_KEY) ?? 3);
  const lowStockThreshold =
    Number.isInteger(rawThreshold) && rawThreshold >= 1 ? rawThreshold : 3;

  const pushConfigured = Boolean(
    process.env.VAPID_PUBLIC_KEY?.trim() &&
      process.env.VAPID_PRIVATE_KEY?.trim()
  );

  const watermarkConfig = parseStoredWatermarkConfig(
    map.get(getUserWatermarkSettingKey(userId)) ?? null
  );
  const googleSheetId = map.get(getUserGoogleSheetKey(userId))?.trim() || null;
  const brochureFeatureEnabled = parseBrochureFeatureEnabled(
    map.get(getUserBrochureFeatureKey(userId)) ?? null
  );

  return {
    lowStockThreshold,
    lastGoogleSheetExport: map.get(getUserLastExportKey(userId)) ?? null,
    pushConfigured,
    vapidPublicKey: pushConfigured ? process.env.VAPID_PUBLIC_KEY!.trim() : null,
    googleSheetId,
    googleSheetServiceAccountEmail: getGoogleServiceAccountEmail(),
    googleSheetServiceAccountReady: isGoogleServiceAccountConfigured(),
    googleSheetConfigured: isGoogleSheetConfigured(googleSheetId),
    watermark: toWatermarkSummary(watermarkConfig),
    brochureFeatureEnabled,
  };
}

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const summary = await readSettingsSummary(session.user.id);
  return NextResponse.json(summary, { headers: PRIVATE_NO_STORE_HEADERS });
}

export async function PATCH(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = lowStockThresholdSchema.safeParse(body.data);
  if (!parsed.success) return zodErrorResponse(parsed.error);

  const nextValue = String(parsed.data.lowStockThreshold);
  const [saved] = await db
    .insert(appSettings)
    .values({
      key: LOW_STOCK_KEY,
      value: nextValue,
    })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: {
        value: nextValue,
        updatedAt: new Date(),
      },
    })
    .returning({ id: appSettings.id });

  await logActivity({
    entityType: "settings",
    entityId: saved.id,
    action: "update",
    actorId: session.user.id,
    summary: `Mengubah ambang batas stok menipis menjadi <= ${nextValue} unit.`,
  });

  const summary = await readSettingsSummary(session.user.id);
  return NextResponse.json(summary, { headers: PRIVATE_NO_STORE_HEADERS });
}

