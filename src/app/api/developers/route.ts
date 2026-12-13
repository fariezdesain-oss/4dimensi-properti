import { asc, count, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { developers, projects } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, zodErrorResponse } from "@/lib/api-utils";
import { requireApiSession } from "@/lib/session";
import { developerSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { errorResponse } = await requireApiSession(request.headers);
  if (errorResponse) return errorResponse;

  const rows = await db
    .select({
      id: developers.id,
      name: developers.name,
      contactName: developers.contactName,
      phone: developers.phone,
      notes: developers.notes,
      createdAt: developers.createdAt,
      updatedAt: developers.updatedAt,
      projectCount: count(projects.id),
    })
    .from(developers)
    .leftJoin(projects, eq(projects.developerId, developers.id))
    .groupBy(developers.id)
    .orderBy(asc(developers.name));

  return NextResponse.json({
    developers: rows.map((row) => ({
      ...row,
      projectCount: Number(row.projectCount ?? 0),
    })),
  });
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
    { developer: { ...created, projectCount: 0 } },
    { status: 201 }
  );
}

