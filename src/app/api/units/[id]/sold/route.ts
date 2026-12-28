import { and, eq, gt, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import {
  notifications,
  projects,
  unitListings,
  unitSaleEvents,
} from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { validateUuid } from "@/lib/api-utils";
import {
  buildProjectLowStockMessage,
  getLowStockThreshold,
  notifyPerUserLowStock,
  scheduleWebPushNotifications,
  type CreateNotificationInput,
} from "@/lib/notifications";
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

  let targetStatus: "sold" | "booked" = "sold";
  let fromBooked = false;
  try {
    const rawText = await request.text();
    if (rawText.trim()) {
      const body = JSON.parse(rawText) as {
        status?: unknown;
        fromBooked?: unknown;
      };
      if (body?.status === "booked") {
        targetStatus = "booked";
      } else if (body?.status !== undefined && body.status !== "sold") {
        return NextResponse.json(
          { error: "Status konfirmasi tidak valid. Pilih Dibooking atau Terjual." },
          { status: 400 }
        );
      }
      if (body?.fromBooked === true) {
        fromBooked = true;
      }
    }
  } catch {
    return NextResponse.json(
      { error: "Format data permintaan tidak valid." },
      { status: 400 }
    );
  }

  const txResult = await db.transaction(async (tx) => {
    if (targetStatus === "booked") {
      const [updated] = await tx
        .update(unitListings)
        .set({
          unitsAvailable: sql`${unitListings.unitsAvailable} - 1`,
          unitsBooked: sql`${unitListings.unitsBooked} + 1`,
          updatedBy: session.user.id,
          updatedAt: new Date(),
        })
        .where(
          and(eq(unitListings.id, unitId), gt(unitListings.unitsAvailable, 0))
        )
        .returning();

      if (!updated) {
        const [existing] = await tx
          .select({ id: unitListings.id })
          .from(unitListings)
          .where(eq(unitListings.id, unitId))
          .limit(1);

        return existing
          ? { status: "out_of_stock" as const }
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

      const threshold = await getLowStockThreshold(tx, session.user.id);
      const actorName = session.user.name || session.user.email || "Sales";
      const projectName = project?.name ?? "Properti";
      const unitLabel = updated.unitCode
        ? `${updated.blockName ? `${updated.blockName} · ` : ""}${updated.unitCode} (Tipe ${updated.typeName})`
        : updated.blockName
          ? `${updated.blockName} · Tipe ${updated.typeName}`
          : `Tipe ${updated.typeName}`;

      await logActivity(
        {
          entityType: "unit",
          entityId: updated.id,
          action: "booked",
          actorId: session.user.id,
          summary: `Menandai 1 unit dibooking pada ${projectName} (${unitLabel}). Sisa tersedia: ${updated.unitsAvailable} unit.`,
        },
        tx
      );

      const statusSync = await syncProjectStatus(
        tx,
        updated.projectId,
        session.user.id
      );

      const isLowStock =
        statusSync.totalUnits > 0 && statusSync.totalAvailable <= threshold;

      const notifRows: CreateNotificationInput[] = [
        {
          type: "unit_booked",
          projectId: updated.projectId,
          unitListingId: updated.id,
          actorId: session.user.id,
          projectName,
          message: `${actorName} menandai unit ${unitLabel} dibooking pada ${projectName}. Sisa unit: ${statusSync.totalAvailable}/${statusSync.totalUnits} unit.`,
        },
      ];

      if (isLowStock) {
        notifRows.push({
          type: "low_stock",
          projectId: updated.projectId,
          unitListingId: null,
          actorId: session.user.id,
          targetUserId: session.user.id,
          projectName,
          message: buildProjectLowStockMessage(
            projectName,
            statusSync.totalAvailable,
            statusSync.totalUnits,
            threshold
          ),
        });
      }

      const insertBookingBuilder = tx.insert(notifications).values(
        notifRows.map((row) => ({
          type: row.type,
          projectId: row.projectId,
          unitListingId: row.unitListingId ?? null,
          actorId: row.actorId,
          targetUserId: row.targetUserId ?? null,
          message: row.message,
        }))
      );
      const insertedBookingIds =
        insertBookingBuilder &&
        typeof (insertBookingBuilder as { returning?: unknown }).returning ===
          "function"
          ? await insertBookingBuilder.returning({ id: notifications.id })
          : ((await insertBookingBuilder), []);

      return {
        status: "ok" as const,
        projectId: updated.projectId,
        projectName,
        totalUnits: statusSync.totalUnits,
        unit: serializeUnitListing(updated),
        projectStatus: statusSync.status,
        totalAvailable: statusSync.totalAvailable,
        lowStockTriggered: isLowStock,
        notifRows: notifRows.map((row, idx) => ({
          ...row,
          notificationId: insertedBookingIds[idx]?.id ?? null,
        })),
      };
    }

    // Update kondisional memastikan stok tidak pernah negatif saat ditekan bersamaan
    let convertedFromBooked = false;
    let updated: typeof unitListings.$inferSelect | undefined;

    if (fromBooked) {
      const [converted] = await tx
        .update(unitListings)
        .set({
          unitsBooked: sql`${unitListings.unitsBooked} - 1`,
          updatedBy: session.user.id,
          updatedAt: new Date(),
        })
        .where(
          and(eq(unitListings.id, unitId), gt(unitListings.unitsBooked, 0))
        )
        .returning();

      if (!converted) {
        const [existing] = await tx
          .select({ id: unitListings.id })
          .from(unitListings)
          .where(eq(unitListings.id, unitId))
          .limit(1);
        return existing
          ? { status: "out_of_stock" as const }
          : { status: "not_found" as const };
      }
      updated = converted;
      convertedFromBooked = true;
    } else {
      const [decremented] = await tx
        .update(unitListings)
        .set({
          unitsAvailable: sql`${unitListings.unitsAvailable} - 1`,
          updatedBy: session.user.id,
          updatedAt: new Date(),
        })
        .where(
          and(eq(unitListings.id, unitId), gt(unitListings.unitsAvailable, 0))
        )
        .returning();
      updated = decremented;
    }

    if (!updated) {
      const [existing] = await tx
        .select({
          id: unitListings.id,
          unitsBooked: unitListings.unitsBooked,
        })
        .from(unitListings)
        .where(eq(unitListings.id, unitId))
        .limit(1);

      if (!existing) {
        return { status: "not_found" as const };
      }

      if ((existing.unitsBooked ?? 0) > 0) {
        const [converted] = await tx
          .update(unitListings)
          .set({
            unitsBooked: sql`${unitListings.unitsBooked} - 1`,
            updatedBy: session.user.id,
            updatedAt: new Date(),
          })
          .where(
            and(eq(unitListings.id, unitId), gt(unitListings.unitsBooked, 0))
          )
          .returning();

        if (!converted) {
          return { status: "out_of_stock" as const };
        }
        updated = converted;
        convertedFromBooked = true;
      } else {
        return { status: "out_of_stock" as const };
      }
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

    const threshold = await getLowStockThreshold(tx, session.user.id);

    const actorName = session.user.name || session.user.email || "Sales";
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
      action: "sold",
      actorId: session.user.id,
    });

    await logActivity(
      {
        entityType: "unit",
        entityId: updated.id,
        action: "sold",
        actorId: session.user.id,
        summary: convertedFromBooked
          ? `Menandai 1 unit ${soldVerbLower} (konversi dari dibooking) pada ${projectName} (${unitLabel}). Sisa stok: ${updated.unitsAvailable} unit.`
          : `Menandai 1 unit ${soldVerbLower} pada ${projectName} (${unitLabel}). Sisa stok: ${updated.unitsAvailable} unit.`,
      },
      tx
    );

    const statusSync = await syncProjectStatus(
      tx,
      updated.projectId,
      session.user.id
    );

    const isLowStock =
      statusSync.totalUnits > 0 && statusSync.totalAvailable <= threshold;

    const notifRows: CreateNotificationInput[] = [
      {
        type: "unit_sold",
        projectId: updated.projectId,
        unitListingId: updated.id,
        actorId: session.user.id,
        projectName,
        message: `${actorName} menandai unit ${unitLabel} ${soldVerbLower} pada ${projectName}. Sisa unit: ${statusSync.totalAvailable}/${statusSync.totalUnits} unit.`,
      },
    ];

    if (isLowStock) {
      notifRows.push({
        type: "low_stock",
        projectId: updated.projectId,
        unitListingId: null,
        actorId: session.user.id,
        targetUserId: session.user.id,
        projectName,
        message: buildProjectLowStockMessage(
          projectName,
          statusSync.totalAvailable,
          statusSync.totalUnits,
          threshold
        ),
      });
    }

    const insertSoldBuilder = tx.insert(notifications).values(
      notifRows.map((row) => ({
        type: row.type,
        projectId: row.projectId,
        unitListingId: row.unitListingId ?? null,
        actorId: row.actorId,
        targetUserId: row.targetUserId ?? null,
        message: row.message,
      }))
    );
    const insertedSoldIds =
      insertSoldBuilder &&
      typeof (insertSoldBuilder as { returning?: unknown }).returning ===
        "function"
        ? await insertSoldBuilder.returning({ id: notifications.id })
        : ((await insertSoldBuilder), []);

    return {
      status: "ok" as const,
      projectId: updated.projectId,
      projectName,
      totalUnits: statusSync.totalUnits,
      unit: serializeUnitListing(updated),
      projectStatus: statusSync.status,
      totalAvailable: statusSync.totalAvailable,
      lowStockTriggered: isLowStock,
      notifRows: notifRows.map((row, idx) => ({
        ...row,
        notificationId: insertedSoldIds[idx]?.id ?? null,
      })),
    };
  });

  if (txResult.status === "not_found") {
    return NextResponse.json(
      { error: "Unit tidak ditemukan." },
      { status: 404 }
    );
  }
  if (txResult.status === "out_of_stock") {
    return NextResponse.json(
      { error: "Stok unit sudah habis (0 unit tersisa)." },
      { status: 409 }
    );
  }

  await scheduleWebPushNotifications(txResult.notifRows);
  await notifyPerUserLowStock({
    projectId: txResult.projectId,
    projectName: txResult.projectName,
    actorId: session.user.id,
    totalAvailable: txResult.totalAvailable,
    totalUnits: txResult.totalUnits,
    excludeUserId: session.user.id,
  });

  return NextResponse.json({
    unit: txResult.unit,
    projectStatus: txResult.projectStatus,
    totalAvailable: txResult.totalAvailable,
    lowStockTriggered: txResult.lowStockTriggered,
  });
}

