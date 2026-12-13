import { and, eq, gt, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import {
  appSettings,
  notifications,
  projects,
  unitListings,
  unitSaleEvents,
} from "@/db/schema";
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
    // Update kondisional memastikan stok tidak pernah negatif saat ditekan bersamaan
    const [updated] = await tx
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
      .select({ id: projects.id, name: projects.name })
      .from(projects)
      .where(eq(projects.id, updated.projectId))
      .limit(1);

    const [thresholdSetting] = await tx
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, "low_stock_threshold"))
      .limit(1);

    const parsedThreshold = Number(thresholdSetting?.value ?? 3);
    const threshold =
      Number.isInteger(parsedThreshold) && parsedThreshold >= 1
        ? parsedThreshold
        : 3;

    const actorName = session.user.name || session.user.email || "Sales";
    const projectName = project?.name ?? "Perumahan";
    const unitLabel = updated.blockName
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
        summary: `Menandai 1 unit terjual pada ${projectName} (${unitLabel}). Sisa stok: ${updated.unitsAvailable} unit.`,
      },
      tx
    );

    const notifRows: Array<{
      type: "unit_sold" | "low_stock";
      projectId: string;
      unitListingId: string;
      actorId: string;
      message: string;
    }> = [
      {
        type: "unit_sold",
        projectId: updated.projectId,
        unitListingId: updated.id,
        actorId: session.user.id,
        message: `${actorName} menandai 1 unit terjual pada ${projectName} (${unitLabel}). Sisa stok: ${updated.unitsAvailable} unit.`,
      },
    ];

    if (updated.unitsAvailable <= threshold) {
      notifRows.push({
        type: "low_stock",
        projectId: updated.projectId,
        unitListingId: updated.id,
        actorId: session.user.id,
        message:
          updated.unitsAvailable === 0
            ? `Stok ${unitLabel} pada ${projectName} habis (0 unit tersisa).`
            : `Stok menipis: ${unitLabel} pada ${projectName} tersisa ${updated.unitsAvailable} unit (ambang ${threshold}).`,
      });
    }

    await tx.insert(notifications).values(notifRows);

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
      lowStockTriggered: updated.unitsAvailable <= threshold,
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

  return NextResponse.json({
    unit: txResult.unit,
    projectStatus: txResult.projectStatus,
    totalAvailable: txResult.totalAvailable,
    lowStockTriggered: txResult.lowStockTriggered,
  });
}

