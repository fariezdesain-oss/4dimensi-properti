import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import {
  developers,
  paymentOptions,
  photos,
  projects,
  unitListings,
} from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, zodErrorResponse } from "@/lib/api-utils";
import { isSafeProjectAssetPublicId } from "@/lib/cloudinary";
import { clearMcpReadCache } from "@/lib/mcp-cache";
import { createAndPushNotifications } from "@/lib/notifications";
import {
  computeProjectStatus,
  serializePaymentOption,
  serializeUnitListing,
} from "@/lib/project-status";
import {
  getAllowedPaymentMethods,
  normalizePropertyType,
  sanitizeUnitFieldsForPropertyType,
} from "@/lib/property-type";
import { requireApiSession } from "@/lib/session";
import { wizardSubmitSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = wizardSubmitSchema.safeParse(body.data);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const { project: projectData, units, payments, coverPhoto } = parsed.data;

  if (
    coverPhoto &&
    !coverPhoto.cloudinaryPublicId.startsWith("draft-") &&
    !isSafeProjectAssetPublicId(coverPhoto.cloudinaryPublicId)
  ) {
    return NextResponse.json(
      { error: "ID aset foto tidak diizinkan." },
      { status: 400 }
    );
  }
  for (const unit of units) {
    if (
      unit.photo &&
      !unit.photo.cloudinaryPublicId.startsWith("draft-") &&
      !isSafeProjectAssetPublicId(unit.photo.cloudinaryPublicId)
    ) {
      return NextResponse.json(
        { error: "ID aset foto tidak diizinkan." },
        { status: 400 }
      );
    }
  }

  const txResult = await db.transaction(async (tx) => {
    if (projectData.developerId) {
      const [developer] = await tx
        .select({ id: developers.id, name: developers.name })
        .from(developers)
        .where(eq(developers.id, projectData.developerId))
        .limit(1);

      if (!developer) {
        return { status: "developer_not_found" as const };
      }
    }

    const totalAvailable = units.reduce(
      (sum, item) => sum + item.unitsAvailable,
      0
    );
    const totalUnits = units.reduce((sum, item) => sum + item.unitsTotal, 0);
    const computedStatus = computeProjectStatus(totalAvailable, totalUnits);

    const propertyType = normalizePropertyType(projectData.propertyType);
    const resolvedHousingType =
      propertyType === "perumahan" ? projectData.housingType : "komersil";
    const allowedMethods = getAllowedPaymentMethods(propertyType);
    const filteredPayments = payments.filter((pay) =>
      allowedMethods.includes(pay.method)
    );
    const resolvedPaymentNotes =
      payments.find((p) => typeof p.notes === "string" && p.notes.trim())
        ?.notes?.trim() ?? null;

    const [createdProject] = await tx
      .insert(projects)
      .values({
        name: projectData.name,
        developerId: projectData.developerId ?? null,
        area: projectData.area,
        address: projectData.address ?? null,
        mapsUrl: projectData.mapsUrl ?? null,
        hideMaps: projectData.hideMaps ?? false,
        propertyType,
        housingType: resolvedHousingType,
        status: computedStatus,
        description: projectData.description ?? null,
        paymentNotes: resolvedPaymentNotes,
        createdBy: session.user.id,
        updatedBy: session.user.id,
      })
      .returning();

    const insertedUnits = await tx
      .insert(unitListings)
      .values(
        units.map((unit) => {
          const sanitized = sanitizeUnitFieldsForPropertyType(
            propertyType,
            unit
          );
          return {
            projectId: createdProject.id,
            blockName: unit.blockName ?? null,
            typeName: unit.typeName,
            buildingStatus: sanitized.buildingStatus,
            unitsTotal: unit.unitsTotal,
            unitsAvailable: unit.unitsAvailable,
            price:
              unit.price !== null && unit.price !== undefined
                ? String(unit.price)
                : null,
            rentPeriod: sanitized.rentPeriod,
            landArea: sanitized.landArea,
            buildingArea: sanitized.buildingArea,
            bedrooms: sanitized.bedrooms,
            bathrooms: sanitized.bathrooms,
            notes: unit.notes ?? null,
            createdBy: session.user.id,
            updatedBy: session.user.id,
          };
        })
      )
      .returning();

    const insertedPayments =
      filteredPayments.length > 0
        ? await tx
            .insert(paymentOptions)
            .values(
              filteredPayments.map((pay) => {
                const targetUnit =
                  pay.unitIndex !== null &&
                  pay.unitIndex !== undefined &&
                  insertedUnits[pay.unitIndex]
                    ? insertedUnits[pay.unitIndex].id
                    : null;

                return {
                  projectId: createdProject.id,
                  unitListingId: targetUnit,
                  method: pay.method,
                  downPayment:
                    pay.downPayment !== null && pay.downPayment !== undefined
                      ? String(pay.downPayment)
                      : null,
                  tenorMonths: pay.tenorMonths ?? null,
                  installmentEstimate:
                    pay.installmentEstimate !== null &&
                    pay.installmentEstimate !== undefined
                      ? String(pay.installmentEstimate)
                      : null,
                  notes: pay.notes ?? null,
                };
              })
            )
            .returning()
        : [];

    let savedCoverPhoto: typeof photos.$inferSelect | null = null;
    if (coverPhoto && !coverPhoto.cloudinaryPublicId.startsWith("draft-")) {
      const [photoRow] = await tx
        .insert(photos)
        .values({
          projectId: createdProject.id,
          cloudinaryPublicId: coverPhoto.cloudinaryPublicId,
          url: coverPhoto.url,
          width: coverPhoto.width ?? null,
          height: coverPhoto.height ?? null,
          sortOrder: 0,
          isCover: true,
          isWatermarked: Boolean(coverPhoto.isWatermarked),
          uploadedBy: session.user.id,
        })
        .returning();

      savedCoverPhoto = photoRow;
      await tx
        .update(projects)
        .set({ coverPhotoId: photoRow.id })
        .where(eq(projects.id, createdProject.id));
    }

    const unitPhotosToInsert = units
      .map((u, idx) => {
        const targetUnit = insertedUnits[idx];
        if (!u.photo || !targetUnit || u.photo.cloudinaryPublicId.startsWith("draft-")) {
          return null;
        }
        return {
          projectId: createdProject.id,
          unitListingId: targetUnit.id,
          cloudinaryPublicId: u.photo.cloudinaryPublicId,
          url: u.photo.url,
          width: u.photo.width ?? null,
          height: u.photo.height ?? null,
          sortOrder: idx + 1,
          isCover: true,
          isWatermarked: Boolean(u.photo.isWatermarked),
          uploadedBy: session.user.id,
        };
      })
      .filter((row): row is NonNullable<typeof row> => row !== null);

    if (unitPhotosToInsert.length > 0) {
      await tx.insert(photos).values(unitPhotosToInsert);
    }

    await logActivity(
      {
        entityType: "project",
        entityId: createdProject.id,
        action: "create",
        actorId: session.user.id,
        summary: `Menambahkan properti ${createdProject.name} (${insertedUnits.length} kelompok unit, ${totalAvailable} unit tersedia)`,
      },
      tx
    );

    return {
      status: "ok" as const,
      project: {
        ...createdProject,
        coverPhotoId: savedCoverPhoto?.id ?? null,
      },
      units: insertedUnits.map(serializeUnitListing),
      payments: insertedPayments.map(serializePaymentOption),
    };
  });

  if (txResult.status === "developer_not_found") {
    return NextResponse.json(
      { error: "Developer yang dipilih tidak ditemukan." },
      { status: 404 }
    );
  }

  clearMcpReadCache();
  await createAndPushNotifications([
    {
      type: "project_create",
      projectId: txResult.project.id,
      unitListingId: null,
      actorId: session.user.id,
      projectName: txResult.project.name,
      message: `${session.user.name || session.user.email || "Sales"} menambahkan properti baru: ${txResult.project.name} (${txResult.project.area}).`,
    },
  ]);

  return NextResponse.json(
    {
      project: txResult.project,
      units: txResult.units,
      payments: txResult.payments,
    },
    { status: 201 }
  );
}

