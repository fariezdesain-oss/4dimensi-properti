import { NextResponse } from "next/server";
import { db } from "@/db";
import { appSettings } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, zodErrorResponse } from "@/lib/api-utils";
import {
  brochureFeaturePatchSchema,
  getUserBrochureFeatureKey,
  isUserBrochureFeatureEnabled,
  serializeBrochureFeatureEnabled,
} from "@/lib/brochure-feature";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, must-revalidate",
  Vary: "Cookie",
} as const;

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const enabled = await isUserBrochureFeatureEnabled(session.user.id);
  return NextResponse.json({ enabled }, { headers: PRIVATE_NO_STORE_HEADERS });
}

export async function PATCH(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = brochureFeaturePatchSchema.safeParse(body.data);
  if (!parsed.success) return zodErrorResponse(parsed.error);

  const nextEnabled = parsed.data.enabled;
  const key = getUserBrochureFeatureKey(session.user.id);
  const value = serializeBrochureFeatureEnabled(nextEnabled);

  const [saved] = await db
    .insert(appSettings)
    .values({ key, value })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: {
        value,
        updatedAt: new Date(),
      },
    })
    .returning({ id: appSettings.id });

  await logActivity({
    entityType: "brochure_feature",
    entityId: saved.id,
    action: "update",
    actorId: session.user.id,
    summary: nextEnabled
      ? "Mengaktifkan fitur brosur pada akun pribadi."
      : "Menonaktifkan fitur brosur pada akun pribadi.",
  });

  return NextResponse.json(
    { enabled: nextEnabled },
    { headers: PRIVATE_NO_STORE_HEADERS }
  );
}

