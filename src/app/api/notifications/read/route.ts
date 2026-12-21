import { and, eq, isNull, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { notificationReads, notifications } from "@/db/schema";
import { parseJsonBody, validateUuid, zodErrorResponse } from "@/lib/api-utils";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const readNotificationsSchema = z.object({
  notificationId: z.string().optional(),
  all: z.boolean().optional(),
});

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  let notificationId: string | null = null;
  const rawText = await request.text();
  if (rawText.trim() !== "") {
    const parsedRequest = new Request(request.url, {
      method: "POST",
      headers: request.headers,
      body: rawText,
    });
    const body = await parseJsonBody(parsedRequest);
    if (!body.ok) return body.response;

    const parsed = readNotificationsSchema.safeParse(body.data);
    if (!parsed.success) return zodErrorResponse(parsed.error);

    if (parsed.data.notificationId) {
      const validId = validateUuid(parsed.data.notificationId);
      if (!validId) {
        return NextResponse.json(
          { error: "ID notifikasi tidak valid." },
          { status: 400 }
        );
      }
      notificationId = validId;
    }
  }

  const visibleToUser = or(
    isNull(notifications.targetUserId),
    eq(notifications.targetUserId, session.user.id)
  );

  if (notificationId) {
    const [exists] = await db
      .select({ id: notifications.id })
      .from(notifications)
      .where(and(eq(notifications.id, notificationId), visibleToUser))
      .limit(1);

    if (!exists) {
      return NextResponse.json(
        { error: "Notifikasi tidak ditemukan." },
        { status: 404 }
      );
    }

    await db
      .insert(notificationReads)
      .values({
        notificationId,
        userId: session.user.id,
      })
      .onConflictDoNothing({
        target: [notificationReads.notificationId, notificationReads.userId],
      });

    return NextResponse.json({ ok: true, markedCount: 1 });
  }

  const allNotifs = await db
    .select({ id: notifications.id })
    .from(notifications)
    .where(visibleToUser);

  if (allNotifs.length > 0) {
    await db
      .insert(notificationReads)
      .values(
        allNotifs.map((n) => ({
          notificationId: n.id,
          userId: session.user.id,
        }))
      )
      .onConflictDoNothing({
        target: [notificationReads.notificationId, notificationReads.userId],
      });
  }

  return NextResponse.json({
    ok: true,
    markedCount: allNotifs.length,
  });
}

