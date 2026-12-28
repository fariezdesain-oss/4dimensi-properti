import { asc, desc, eq, isNotNull, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { developers, projects, unitListings } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, zodErrorResponse } from "@/lib/api-utils";
import type { DeveloperProjectSummary } from "@/lib/developers-view";
import { normalizePropertyType } from "@/lib/property-type";
import { requireApiSession } from "@/lib/session";
import { developerSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { errorResponse } = await requireApiSession(request.headers);
  if (errorResponse) return errorResponse;

  const [devRows, projectRows] = await Promise.all([
    db
      .select({
        id: developers.id,
        name: developers.name,
        contactName: developers.contactName,
        phone: developers.phone,
        notes: developers.notes,
        createdAt: developers.createdAt,
        updatedAt: developers.updatedAt,
      })
      .from(developers)
      .orderBy(asc(developers.name)),
    db
      .select({
        id: projects.id,
        developerId: projects.developerId,
        name: projects.name,
        area: projects.area,
        propertyType: projects.propertyType,
        housingType: projects.housingType,
        status: projects.status,
        unitsAvailable: sql<number>`coalesce(sum(${unitListings.unitsAvailable}), 0)`,
        unitsBooked: sql<number>`coalesce(sum(${unitListings.unitsBooked}), 0)`,
        unitsTotal: sql<number>`coalesce(sum(${unitListings.unitsTotal}), 0)`,
      })
      .from(projects)
      .leftJoin(unitListings, eq(unitListings.projectId, projects.id))
      .where(isNotNull(projects.developerId))
      .groupBy(projects.id)
      .orderBy(desc(projects.updatedAt), asc(projects.name)),
  ]);

  const projectsByDeveloper = new Map<string, DeveloperProjectSummary[]>();
  for (const row of projectRows) {
    if (!row.developerId) continue;
    const list = projectsByDeveloper.get(row.developerId) ?? [];
    list.push({
      id: row.id,
      name: row.name,
      area: row.area,
      propertyType: normalizePropertyType(row.propertyType),
      housingType: row.housingType,
      status: row.status,
      unitsAvailable: Number(row.unitsAvailable ?? 0),
      unitsBooked: Number(row.unitsBooked ?? 0),
      unitsTotal: Number(row.unitsTotal ?? 0),
    });
    projectsByDeveloper.set(row.developerId, list);
  }

  return NextResponse.json(
    {
      developers: devRows.map((row) => {
        const devProjects = projectsByDeveloper.get(row.id) ?? [];
        const totalUnitsAvailable = devProjects.reduce(
          (sum, proj) => sum + proj.unitsAvailable,
          0
        );
        const totalUnits = devProjects.reduce(
          (sum, proj) => sum + proj.unitsTotal,
          0
        );
        return {
          ...row,
          projectCount: devProjects.length,
          totalUnitsAvailable,
          totalUnits,
          projects: devProjects,
        };
      }),
    },
    {
      headers: {
        "Cache-Control": "private, no-store, must-revalidate",
        Vary: "Cookie",
      },
    }
  );
}

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse) return errorResponse;

  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = developerSchema.safeParse(body.data);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const [created] = await db.transaction(async (tx) => {
    const [dev] = await tx
      .insert(developers)
      .values({
        name: parsed.data.name,
        contactName: parsed.data.contactName ?? null,
        phone: parsed.data.phone ?? null,
        notes: parsed.data.notes ?? null,
        createdBy: session.user.id,
      })
      .returning();

    await logActivity(
      {
        entityType: "developer",
        entityId: dev.id,
        action: "create",
        actorId: session.user.id,
        summary: `Menambahkan developer "${dev.name}"`,
      },
      tx
    );

    return [dev];
  });

  return NextResponse.json(
    {
      developer: {
        ...created,
        projectCount: 0,
        totalUnitsAvailable: 0,
        totalUnits: 0,
        projects: [],
      },
    },
    { status: 201 }
  );
}

