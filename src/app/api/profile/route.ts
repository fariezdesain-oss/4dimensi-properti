import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { publicProjectShares, user } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, zodErrorResponse } from "@/lib/api-utils";
import {
  deleteCloudinaryAsset,
  extractOwnedCloudinaryPublicId,
  hashOwnerFolderSegment,
} from "@/lib/cloudinary";
import { requireApiSession } from "@/lib/session";
import { profileUpdateSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, must-revalidate",
  Vary: "Cookie",
} as const;

export async function PATCH(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = profileUpdateSchema.safeParse(body.data);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const [existing] = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      image: user.image,
    })
    .from(user)
    .where(eq(user.id, session.user.id))
    .limit(1);

  if (!existing) {
    return NextResponse.json(
      { error: "Akun pengguna tidak ditemukan." },
      { status: 404, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }

  const nextImage =
    parsed.data.image === undefined ? existing.image : parsed.data.image;

  const [updated] = await db
    .update(user)
    .set({
      name: parsed.data.name,
      image: nextImage,
      updatedAt: new Date(),
    })
    .where(eq(user.id, session.user.id))
    .returning({
      id: user.id,
      name: user.name,
      email: user.email,
      image: user.image,
    });

  if (existing.name !== updated.name) {
    await db
      .update(publicProjectShares)
      .set({ salesName: updated.name, updatedAt: new Date() })
      .where(
        and(
          eq(publicProjectShares.ownerId, session.user.id),
          eq(publicProjectShares.salesName, existing.name)
        )
      );
  }

  if (existing.image && existing.image !== nextImage) {
    const ownedPrefix = `data-properti/profil/${hashOwnerFolderSegment(session.user.id)}/`;
    const oldPublicId = extractOwnedCloudinaryPublicId(
      existing.image,
      ownedPrefix
    );
    if (oldPublicId) {
      await deleteCloudinaryAsset(oldPublicId);
    }
  }

  await logActivity({
    entityType: "settings",
    entityId: session.user.id,
    action: "update",
    actorId: session.user.id,
    summary: `Memperbarui profil akun sales (${updated.name}).`,
  });

  return NextResponse.json(
    { user: updated },
    { headers: PRIVATE_NO_STORE_HEADERS }
  );
}
