import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { paymentOptions } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { validateUuid } from "@/lib/api-utils";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const { id } = await context.params;
  const paymentId = validateUuid(id);
  if (!paymentId) {
    return NextResponse.json(
      { error: "ID metode pembayaran tidak valid." },
      { status: 400 }
    );
  }

  const deleted = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(paymentOptions)
      .where(eq(paymentOptions.id, paymentId))
      .limit(1);

    if (!existing) return null;

    const [deletedRow] = await tx
      .delete(paymentOptions)
      .where(eq(paymentOptions.id, paymentId))
      .returning({ id: paymentOptions.id });
    if (!deletedRow) return null;

    await logActivity(
      {
        entityType: "payment",
        entityId: existing.id,
        action: "delete",
        actorId: session.user.id,
        summary: `Menghapus metode pembayaran ${existing.method.toUpperCase()}`,
      },
      tx
    );

    return existing;
  });

  if (!deleted) {
    return NextResponse.json(
      { error: "Metode pembayaran tidak ditemukan." },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true, id: deleted.id });
}

