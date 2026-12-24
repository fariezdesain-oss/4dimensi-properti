import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import {
  projectBrochures,
  publicCatalogShares,
  publicProjectShares,
  user,
} from "@/db/schema";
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

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const [row] = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      image: user.image,
      phone: user.phone,
    })
    .from(user)
    .where(eq(user.id, session.user.id))
    .limit(1);

  if (!row) {
    return NextResponse.json(
      { error: "Akun pengguna tidak ditemukan." },
      { status: 404, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    { user: row },
    { headers: PRIVATE_NO_STORE_HEADERS }
  );
}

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
      phone: user.phone,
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
  const nextPhone =
    parsed.data.phone === undefined ? existing.phone : parsed.data.phone;

  const [updated] = await db
    .update(user)
    .set({
      name: parsed.data.name,
      image: nextImage,
      phone: nextPhone,
      updatedAt: new Date(),
    })
    .where(eq(user.id, session.user.id))
    .returning({
      id: user.id,
      name: user.name,
      email: user.email,
      image: user.image,
      phone: user.phone,
    });

  const nameChanged = existing.name !== updated.name;
  const phoneChanged = existing.phone !== updated.phone;

  if (nameChanged || phoneChanged) {
    const sharePatch = {
      ...(nameChanged ? { salesName: updated.name } : {}),
      ...(phoneChanged ? { whatsappNumber: updated.phone } : {}),
      updatedAt: new Date(),
    };

    await Promise.all([
      db
        .update(publicProjectShares)
        .set(sharePatch)
        .where(eq(publicProjectShares.ownerId, session.user.id)),
      db
        .update(publicCatalogShares)
        .set(sharePatch)
        .where(eq(publicCatalogShares.ownerId, session.user.id)),
    ]);

    const brochureRows = await db
      .select({
        id: projectBrochures.id,
        config: projectBrochures.config,
      })
      .from(projectBrochures)
      .where(eq(projectBrochures.ownerId, session.user.id));

    await Promise.all(
      brochureRows.map(async (row) => {
        if (!row.config || typeof row.config !== "object" || Array.isArray(row.config)) {
          return;
        }
        const currentConfig = row.config as Record<string, unknown>;
        const currentContact =
          currentConfig.contact &&
          typeof currentConfig.contact === "object" &&
          !Array.isArray(currentConfig.contact)
            ? (currentConfig.contact as Record<string, unknown>)
            : {};

        const nextConfig: Record<string, unknown> = {
          ...currentConfig,
          contact: {
            ...currentContact,
            ...(nameChanged ? { salesName: updated.name } : {}),
            ...(phoneChanged ? { whatsappNumber: updated.phone ?? "" } : {}),
          },
        };

        await db
          .update(projectBrochures)
          .set({ config: nextConfig, updatedAt: new Date() })
          .where(eq(projectBrochures.id, row.id));
      })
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
    entityType: "sales_profile",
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
