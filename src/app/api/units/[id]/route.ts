import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { projects, unitListings } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, validateUuid, zodErrorResponse } from "@/lib/api-utils";
import { serializeUnitListing, syncProjectStatus } from "@/lib/project-status";
import { requireApiSession } from "@/lib/session";
import { unitListingSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

export async function PATCH(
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

  const rawBody = await parseJsonBody(request);
  if (!rawBody.ok) return rawBody.response;
  if (!rawBody.data || typeof rawBody.data !== "object" || Array.isArray(rawBody.data)) {
    return NextResponse.json(
      { error: "Data pembaruan unit harus berupa objek JSON." },
      { status: 400 }
    );
  }
  const patch = rawBody.data as Record<string, unknown>;

  const txResult = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(unitListings)
      .where(eq(unitListings.id, unitId))
      .limit(1);

    if (!existing) {
      return { status: "not_found" as const };
    }

    const mergedCandidate = {
      blockName:
        "blockName" in patch ? patch.blockName : existing.blockName,
      typeName:
        "typeName" in patch ? patch.typeName : existing.typeName,
      buildingStatus:
        "buildingStatus" in patch
          ? patch.buildingStatus
          : existing.buildingStatus,
      unitsTotal:
        "unitsTotal" in patch ? patch.unitsTotal : existing.unitsTotal,
      unitsAvailable:
        "unitsAvailable" in patch
          ? patch.unitsAvailable
          : existing.unitsAvailable,
      price:
        "price" in patch
          ? patch.price
          : existing.price !== null
            ? Number(existing.price)
            : null,
      notes: "notes" in patch ? patch.notes : existing.notes,
    };

    const parsed = unitListingSchema.safeParse(mergedCandidate);
    if (!parsed.success) {
      return { status: "invalid" as const, error: parsed.error };
    }

    const data = parsed.data;
    const [updated] = await tx
      .update(unitListings)
      .set({
        blockName: data.blockName ?? null,
        typeName: data.typeName,
        buildingStatus: data.buildingStatus,
        unitsTotal: data.unitsTotal,
        unitsAvailable: data.unitsAvailable,
        price:
          data.price !== null && data.price !== undefined
            ? String(data.price)
            : null,
        notes: data.notes ?? null,
        updatedBy: session.user.id,
        updatedAt: new Date(),
      })
      .where(eq(unitListings.id, unitId))
      .returning();

    const sync = await syncProjectStatus(
      tx,
      updated.projectId,
      session.user.id
    );

    const [project] = await tx
      .select({ name: projects.name })
      .from(projects)
      .where(eq(projects.id, updated.projectId))
      .limit(1);

    const unitLabel = updated.blockName
      ? `${updated.blockName} · Tipe ${updated.typeName}`
      : `Tipe ${updated.typeName}`;

    await logActivity(
      {
        entityType: "unit",
        entityId: updated.id,
        action: "update",
        actorId: session.user.id,
        summary: `Memperbarui unit ${unitLabel} pada ${project?.name ?? "perumahan"} (stok ${updated.unitsAvailable}/${updated.unitsTotal})`,
      },
      tx
    );

    return {
      status: "ok" as const,
      unit: serializeUnitListing(updated),
      projectStatus: sync.status,
      totalAvailable: sync.totalAvailable,
    };
  });

  if (txResult.status === "not_found") {
    return NextResponse.json(
      { error: "Unit tidak ditemukan." },
      { status: 404 }
    );
  }
  if (txResult.status === "invalid") {
    return zodErrorResponse(txResult.error);
  }

  return NextResponse.json({
    unit: txResult.unit,
    projectStatus: txResult.projectStatus,
    totalAvailable: txResult.totalAvailable,
  });
}

export async function DELETE(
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

  const deletedResult = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(unitListings)
      .where(eq(unitListings.id, unitId))
      .limit(1);

    if (!existing) {
      return null;
    }

    const [project] = await tx
      .select({ name: projects.name })
      .from(projects)
      .where(eq(projects.id, existing.projectId))
      .limit(1);

    await tx.delete(unitListings).where(eq(unitListings.id, unitId));

    const sync = await syncProjectStatus(
      tx,
      existing.projectId,
      session.user.id
    );

    const unitLabel = existing.blockName
      ? `${existing.blockName} · Tipe ${existing.typeName}`
      : `Tipe ${existing.typeName}`;

    await logActivity(
      {
        entityType: "unit",
        entityId: existing.id,
        action: "delete",
        actorId: session.user.id,
        summary: `Menghapus unit ${unitLabel} dari ${project?.name ?? "perumahan"}`,
      },
      tx
    );

    return {
      deletedId: existing.id,
      projectStatus: sync.status,
      totalAvailable: sync.totalAvailable,
    };
  });

  if (!deletedResult) {
    return NextResponse.json(
      { error: "Unit tidak ditemukan." },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true, ...deletedResult });
}

