import { and, eq, lt, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { projects, unitListings, unitSaleEvents } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { validateUuid } from "@/lib/api-utils";
import { serializeUnitListing, syncProjectStatus } from "@/lib/project-status";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const { id } = await context.params;
  const unitId = validateUuid(id);
  if (!unitId) {
    return NextResponse.json(
      { error: "ID unit tidak valid." },
      { status: 400 }
    );
  }

  const txResult = await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(unitListings)
      .set({
        unitsAvailable: sql`${unitListings.unitsAvailable} + 1`,
        updatedBy: session.user.id,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(unitListings.id, unitId),
          lt(unitListings.unitsAvailable, unitListings.unitsTotal)
        )
      )
      .returning();

    if (!updated) {
      const [existing] = await tx
        .select({ id: unitListings.id })
        .from(unitListings)
        .where(eq(unitListings.id, unitId))
        .limit(1);

      return existing
        ? { status: "already_full" as const }
        : { status: "not_found" as const };
    }

    const [project] = await tx
      .select({ id: projects.id, name: projects.name })
      .from(projects)
      .where(eq(projects.id, updated.projectId))
      .limit(1);

    const projectName = project?.name ?? "Perumahan";
    const unitLabel = updated.blockName
      ? `${updated.blockName} · Tipe ${updated.typeName}`
      : `Tipe ${updated.typeName}`;

    await tx.insert(unitSaleEvents).values({
      unitListingId: updated.id,
      action: "undo_sold",
      actorId: session.user.id,
    });

    await logActivity(
      {
        entityType: "unit",
        entityId: updated.id,
        action: "undo_sold",
        actorId: session.user.id,
        summary: `Membatalkan 1 konfirmasi terjual pada ${projectName} (${unitLabel}). Sisa stok: ${updated.unitsAvailable} unit.`,
      },
      tx
    );

    const statusSync = await syncProjectStatus(
      tx,
      updated.projectId,
      session.user.id
    );

    return {
      status: "ok" as const,
      unit: serializeUnitListing(updated),
      projectStatus: statusSync.status,
      totalAvailable: statusSync.totalAvailable,
    };
  });

  if (txResult.status === "not_found") {
    return NextResponse.json(
      { error: "Unit tidak ditemukan." },
      { status: 404 }
    );
  }
  if (txResult.status === "already_full") {
    return NextResponse.json(
      {
        error:
          "Stok tersedia sudah sama dengan jumlah total unit sehingga tidak dapat dibatalkan lagi.",
      },
      { status: 409 }
    );
  }

  return NextResponse.json({
    unit: txResult.unit,
    projectStatus: txResult.projectStatus,
    totalAvailable: txResult.totalAvailable,
  });
}

