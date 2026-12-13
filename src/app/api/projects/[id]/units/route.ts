import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { projects, unitListings } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, validateUuid, zodErrorResponse } from "@/lib/api-utils";
import { serializeUnitListing, syncProjectStatus } from "@/lib/project-status";
import { requireApiSession } from "@/lib/session";
import { unitListingSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { errorResponse } = await requireApiSession(request.headers);
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const projectId = validateUuid(id);
  if (!projectId) {
    return NextResponse.json(
      { error: "ID perumahan tidak valid." },
      { status: 400 }
    );
  }

  const [project] = await db
    .select({ id: projects.id, name: projects.name, status: projects.status })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);

  if (!project) {
    return NextResponse.json(
      { error: "Perumahan tidak ditemukan." },
      { status: 404 }
    );
  }

  const rows = await db
    .select()
    .from(unitListings)
    .where(eq(unitListings.projectId, projectId))
    .orderBy(asc(unitListings.blockName), asc(unitListings.typeName));

  return NextResponse.json({
    project,
    units: rows.map(serializeUnitListing),
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const { id } = await context.params;
  const projectId = validateUuid(id);
  if (!projectId) {
    return NextResponse.json(
      { error: "ID perumahan tidak valid." },
      { status: 400 }
    );
  }

  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = unitListingSchema.safeParse(body.data);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const data = parsed.data;

  const result = await db.transaction(async (tx) => {
    const [project] = await tx
      .select({ id: projects.id, name: projects.name })
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1);

    if (!project) {
      return { notFound: true as const };
    }

    const [created] = await tx
      .insert(unitListings)
      .values({
        projectId,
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
        createdBy: session.user.id,
        updatedBy: session.user.id,
      })
      .returning();

    const statusSync = await syncProjectStatus(tx, projectId, session.user.id);

    const unitLabel = created.blockName
      ? `${created.blockName} · Tipe ${created.typeName}`
      : `Tipe ${created.typeName}`;

    await logActivity(
      {
        entityType: "unit",
        entityId: created.id,
        action: "create",
        actorId: session.user.id,
        summary: `Menambahkan unit ${unitLabel} pada ${project.name} (${created.unitsAvailable}/${created.unitsTotal} tersedia)`,
      },
      tx
    );

    return {
      notFound: false as const,
      unit: serializeUnitListing(created),
      projectStatus: statusSync.status,
      totalAvailable: statusSync.totalAvailable,
    };
  });

  if (result.notFound) {
    return NextResponse.json(
      { error: "Perumahan tidak ditemukan." },
      { status: 404 }
    );
  }

  return NextResponse.json(
    {
      unit: result.unit,
      projectStatus: result.projectStatus,
      totalAvailable: result.totalAvailable,
    },
    { status: 201 }
  );
}

