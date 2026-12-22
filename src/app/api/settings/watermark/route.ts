import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { appSettings } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, zodErrorResponse } from "@/lib/api-utils";
import {
  deleteCloudinaryAsset,
  extractOwnedCloudinaryPublicId,
} from "@/lib/cloudinary";
import { requireApiSession } from "@/lib/session";
import {
  parseStoredWatermarkConfig,
  WATERMARK_CLOUDINARY_FOLDER,
  WATERMARK_SETTING_KEY,
  watermarkConfigSchema,
  type WatermarkConfig,
} from "@/lib/watermark-config";

export const dynamic = "force-dynamic";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, must-revalidate",
  Vary: "Cookie",
} as const;

async function readCurrentWatermarkConfig(): Promise<WatermarkConfig> {
  const [row] = await db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, WATERMARK_SETTING_KEY))
    .limit(1);

  return parseStoredWatermarkConfig(row?.value ?? null);
}

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const watermark = await readCurrentWatermarkConfig();
  return NextResponse.json({ watermark }, { headers: PRIVATE_NO_STORE_HEADERS });
}

export async function PATCH(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = watermarkConfigSchema.safeParse(body.data);
  if (!parsed.success) return zodErrorResponse(parsed.error);

  const previous = await readCurrentWatermarkConfig();

  let normalizedPublicId: string | null = null;
  if (parsed.data.logoUrl) {
    normalizedPublicId = extractOwnedCloudinaryPublicId(
      parsed.data.logoUrl,
      WATERMARK_CLOUDINARY_FOLDER
    );
    if (!normalizedPublicId) {
      return NextResponse.json(
        {
          error:
            "URL logo watermark harus berasal dari folder unggahan watermark resmi.",
        },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }
  }

  const nextConfig: WatermarkConfig = {
    ...parsed.data,
    logoUrl: parsed.data.logoUrl ?? null,
    logoPublicId: normalizedPublicId,
    updatedAt: new Date().toISOString(),
  };

  const [saved] = await db
    .insert(appSettings)
    .values({
      key: WATERMARK_SETTING_KEY,
      value: JSON.stringify(nextConfig),
    })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: {
        value: JSON.stringify(nextConfig),
        updatedAt: new Date(),
      },
    })
    .returning({ id: appSettings.id });

  // Hapus aset logo lama di Cloudinary jika diganti atau dihapus.
  const oldPublicId =
    extractOwnedCloudinaryPublicId(
      previous.logoUrl,
      WATERMARK_CLOUDINARY_FOLDER
    ) ??
    (previous.logoPublicId?.startsWith(`${WATERMARK_CLOUDINARY_FOLDER}/`)
      ? previous.logoPublicId
      : null);
  if (
    oldPublicId &&
    oldPublicId !== nextConfig.logoPublicId &&
    oldPublicId.startsWith(`${WATERMARK_CLOUDINARY_FOLDER}/`)
  ) {
    await deleteCloudinaryAsset(oldPublicId).catch(() => false);
  }

  const modeLabel = nextConfig.mode === "tiling" ? "Tiling" : "Single";
  const statusLabel = nextConfig.enabled ? "Aktif" : "Nonaktif";
  await logActivity({
    entityType: "settings",
    entityId: saved.id,
    action: "update",
    actorId: session.user.id,
    summary: `Memperbarui pengaturan watermark foto (${statusLabel}, Mode ${modeLabel}, opacity ${Math.round(
      nextConfig.opacity * 100
    )}%).`,
  });

  return NextResponse.json(
    { watermark: nextConfig },
    { headers: PRIVATE_NO_STORE_HEADERS }
  );
}
