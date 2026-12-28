import { and, eq, gt, lt, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { projects, unitListings, unitSaleEvents } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { validateUuid } from "@/lib/api-utils";
import { createAndPushNotifications } from "@/lib/notifications";
import { serializeUnitListing, syncProjectStatus } from "@/lib/project-status";
import { getSoldVerb } from "@/lib/property-type";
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

  let target: "sold" | "booked" = "sold";
  try {
    const rawText = await request.text();
    if (rawText.trim()) {
      const body = JSON.parse(rawText) as { target?: unknown };
      if (body?.target === "booked") {
        target = "booked";
      } else if (body?.target !== undefined && body.target !== "sold") {
        return NextResponse.json(
          { error: "Target pembatalan tidak valid." },
          { status: 400 }
        );
      }
    }
  } catch {
    return NextResponse.json(
      { error: "Format data permintaan tidak valid." },
      { status: 400 }
    );
  }

  const txResult = await db.transaction(async (tx) => {
    if (target === "booked") {
      const [updated] = await tx
        .update(unitListings)
        .set({
          unitsBooked: sql`${unitListings.unitsBooked} - 1`,
          unitsAvailable: sql`${unitListings.unitsAvailable} + 1`,
          updatedBy: session.user.id,
          updatedAt: new Date(),
        })
        .where(
          and(eq(unitListings.id, unitId), gt(unitListings.unitsBooked, 0))
        )
        .returning();

      if (!updated) {
        const [existing] = await tx
          .select({ id: unitListings.id })
          .from(unitListings)
          .where(eq(unitListings.id, unitId))
          .limit(1);

        return existing
          ? { status: "no_booked" as const }
          : { status: "not_found" as const };
      }

      const [project] = await tx
        .select({ id: projects.id, name: projects.name })
        .from(projects)
        .where(eq(projects.id, updated.projectId))
        .limit(1);

      const projectName = project?.name ?? "Perumahan";
      const unitLabel = updated.unitCode
        ? `${updated.blockName ? `${updated.blockName} · ` : ""}${updated.unitCode} (Tipe ${updated.typeName})`
        : updated.blockName
          ? `${updated.blockName} · Tipe ${updated.typeName}`
          : `Tipe ${updated.typeName}`;

      await logActivity(
        {
          entityType: "unit",
          entityId: updated.id,
          action: "undo_booked",
          actorId: session.user.id,
          summary: `Membatalkan status dibooking pada ${projectName} (${unitLabel}). Sisa tersedia: ${updated.unitsAvailable} unit.`,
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
        notifPayload: {
          type: "unit_undo_booked" as const,
          projectId: updated.projectId,
          unitListingId: updated.id,
          projectName,
          message: `${session.user.name || session.user.email || "Sales"} membatalkan status dibooking unit ${unitLabel} pada ${projectName}. Sisa tersedia: ${statusSync.totalAvailable}/${statusSync.totalUnits} unit.`,
        },
      };
    }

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
          lt(
            sql`${unitListings.unitsAvailable} + ${unitListings.unitsBooked}`,
            unitListings.unitsTotal
          )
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
      .select({
        id: projects.id,
        name: projects.name,
        propertyType: projects.propertyType,
      })
      .from(projects)
      .where(eq(projects.id, updated.projectId))
      .limit(1);

    const projectName = project?.name ?? "Properti";
    const soldVerbLower = getSoldVerb(
      project?.propertyType ?? "perumahan"
    ).toLowerCase();
    const unitLabel = updated.unitCode
      ? `${updated.blockName ? `${updated.blockName} · ` : ""}${updated.unitCode} (Tipe ${updated.typeName})`
      : updated.blockName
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
        summary: `Membatalkan 1 konfirmasi ${soldVerbLower} pada ${projectName} (${unitLabel}). Sisa stok: ${updated.unitsAvailable} unit.`,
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
      notifPayload: {
        type: "unit_undo_sold" as const,
        projectId: updated.projectId,
        unitListingId: updated.id,
        projectName,
        message: `${session.user.name || session.user.email || "Sales"} membatalkan status ${soldVerbLower} unit ${unitLabel} pada ${projectName}. Sisa tersedia: ${statusSync.totalAvailable}/${statusSync.totalUnits} unit.`,
      },
    };
  });

  if (txResult.status === "not_found") {
    return NextResponse.json(
      { error: "Unit tidak ditemukan." },
      { status: 404 }
    );
  }
  if (txResult.status === "no_booked") {
    return NextResponse.json(
      {
        error: "Tidak ada unit berstatus dibooking untuk dibatalkan.",
      },
      { status: 409 }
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

  await createAndPushNotifications([
    {
      ...txResult.notifPayload,
      actorId: session.user.id,
    },
  ]);

  return NextResponse.json({
    unit: txResult.unit,
    projectStatus: txResult.projectStatus,
    totalAvailable: txResult.totalAvailable,
  });
}

