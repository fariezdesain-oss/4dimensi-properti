import { count, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { developers, projects } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, validateUuid, zodErrorResponse } from "@/lib/api-utils";
import { requireApiSession } from "@/lib/session";
import { developerSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const developerId = validateUuid(id);
  if (!developerId) {
    return NextResponse.json(
      { error: "ID developer tidak valid." },
      { status: 400 }
    );
  }

  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = developerSchema.partial().safeParse(body.data);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const [existing] = await db
    .select()
    .from(developers)
    .where(eq(developers.id, developerId))
    .limit(1);

  if (!existing) {
    return NextResponse.json(
      { error: "Developer tidak ditemukan." },
      { status: 404 }
    );
  }

  const updated = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(developers)
      .set({
        name: parsed.data.name ?? existing.name,
        contactName:
          parsed.data.contactName !== undefined
            ? parsed.data.contactName
            : existing.contactName,
        phone:
          parsed.data.phone !== undefined ? parsed.data.phone : existing.phone,
        notes:
          parsed.data.notes !== undefined ? parsed.data.notes : existing.notes,
      })
      .where(eq(developers.id, developerId))
      .returning();

    await logActivity(
      {
        entityType: "developer",
        entityId: row.id,
        action: "update",
        actorId: session.user.id,
        summary: `Memperbarui data developer "${row.name}"`,
      },
      tx
    );

    return row;
  });

  return NextResponse.json({ developer: updated });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const developerId = validateUuid(id);
  if (!developerId) {
    return NextResponse.json(
      { error: "ID developer tidak valid." },
      { status: 400 }
    );
  }

  const [existing] = await db
    .select()
    .from(developers)
    .where(eq(developers.id, developerId))
    .limit(1);

  if (!existing) {
    return NextResponse.json(
      { error: "Developer tidak ditemukan." },
      { status: 404 }
    );
  }

  const [{ totalProjects }] = await db
    .select({ totalProjects: count(projects.id) })
    .from(projects)
    .where(eq(projects.developerId, developerId));

  if (Number(totalProjects ?? 0) > 0) {
    return NextResponse.json(
      {
        error: `Developer "${existing.name}" masih terhubung ke ${totalProjects} perumahan. Hapus atau pindahkan perumahan terkait terlebih dahulu.`,
      },
      { status: 409 }
    );
  }

  let deleted: { id: string } | null = null;
  try {
    deleted = await db.transaction(async (tx) => {
      const [deletedRow] = await tx
        .delete(developers)
        .where(eq(developers.id, developerId))
        .returning({ id: developers.id });
      if (!deletedRow) return null;

      await logActivity(
        {
          entityType: "developer",
          entityId: developerId,
          action: "delete",
          actorId: session.user.id,
          summary: `Menghapus developer "${existing.name}"`,
        },
        tx
      );
      return deletedRow;
    });
  } catch (err) {
    const pgErr = err as { code?: string; cause?: { code?: string } };
    if (pgErr?.code === "23503" || pgErr?.cause?.code === "23503") {
      return NextResponse.json(
        {
          error: `Developer "${existing.name}" masih terhubung ke perumahan aktif. Hapus atau pindahkan perumahan terkait terlebih dahulu.`,
        },
        { status: 409 }
      );
    }
    throw err;
  }

  if (!deleted) {
    return NextResponse.json(
      { error: "Developer tidak ditemukan." },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true });
}

