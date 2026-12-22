import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { appSettings } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, zodErrorResponse } from "@/lib/api-utils";
import {
  getUserGoogleSheetKey,
  parseGoogleSheetId,
} from "@/lib/google-sheets";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, must-revalidate",
  Vary: "Cookie",
} as const;

const googleSheetSettingSchema = z.object({
  sheetUrlOrId: z.string().trim().max(500).nullable().optional(),
});

export async function PATCH(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = googleSheetSettingSchema.safeParse(body.data);
  if (!parsed.success) return zodErrorResponse(parsed.error);

  const key = getUserGoogleSheetKey(session.user.id);
  const rawValue = (parsed.data.sheetUrlOrId ?? "").trim();

  if (!rawValue) {
    await db.delete(appSettings).where(eq(appSettings.key, key));
    await logActivity({
      entityType: "settings",
      entityId: session.user.id,
      action: "update",
      actorId: session.user.id,
      summary: "Menghapus tautan Google Sheet pribadi dari akun.",
    });
    return NextResponse.json(
      { ok: true, googleSheetId: null },
      { headers: PRIVATE_NO_STORE_HEADERS }
    );
  }

  const sheetId = parseGoogleSheetId(rawValue);
  if (!sheetId) {
    return NextResponse.json(
      {
        error:
          "Tautan atau ID Google Sheet tidak valid. Tempel URL lengkap https://docs.google.com/spreadsheets/d/... atau ID Sheet yang benar.",
      },
      { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }

  const [saved] = await db
    .insert(appSettings)
    .values({ key, value: sheetId })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: {
        value: sheetId,
        updatedAt: new Date(),
      },
    })
    .returning({ id: appSettings.id });

  await logActivity({
    entityType: "settings",
    entityId: saved.id,
    action: "update",
    actorId: session.user.id,
    summary: "Memperbarui tautan Google Sheet ekspor pribadi akun.",
  });

  return NextResponse.json(
    { ok: true, googleSheetId: sheetId },
    { headers: PRIVATE_NO_STORE_HEADERS }
  );
}
