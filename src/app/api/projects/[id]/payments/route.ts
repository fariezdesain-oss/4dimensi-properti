import { and, eq, inArray, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { paymentOptions, projects, unitListings } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, validateUuid, zodErrorResponse } from "@/lib/api-utils";
import { serializePaymentOption } from "@/lib/project-status";
import { requireApiSession } from "@/lib/session";
import { paymentOptionSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

const putPaymentsSchema = z.object({
  unitListingId: z.string().uuid("ID unit tidak valid.").nullable().optional(),
  replaceAll: z.boolean().optional().default(false),
  payments: z
    .array(paymentOptionSchema)
    .max(20, "Maksimal 20 metode pembayaran sekaligus."),
});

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

  const rows = await db
    .select()
    .from(paymentOptions)
    .where(eq(paymentOptions.projectId, projectId));

  return NextResponse.json({
    payments: rows.map(serializePaymentOption),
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

  const parsed = paymentOptionSchema.safeParse(body.data);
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
      return { status: "project_not_found" as const };
    }

    if (data.unitListingId) {
      const [unit] = await tx
        .select({ id: unitListings.id })
        .from(unitListings)
        .where(
          and(
            eq(unitListings.id, data.unitListingId),
            eq(unitListings.projectId, projectId)
          )
        )
        .limit(1);

      if (!unit) {
        return { status: "unit_not_found" as const };
      }
    }

    const [created] = await tx
      .insert(paymentOptions)
      .values({
        projectId,
        unitListingId: data.unitListingId ?? null,
        method: data.method,
        downPayment:
          data.downPayment !== null && data.downPayment !== undefined
            ? String(data.downPayment)
            : null,
        tenorMonths: data.tenorMonths ?? null,
        installmentEstimate:
          data.installmentEstimate !== null &&
          data.installmentEstimate !== undefined
            ? String(data.installmentEstimate)
            : null,
        notes: data.notes ?? null,
      })
      .returning();

    await logActivity(
      {
        entityType: "payment",
        entityId: created.id,
        action: "create",
        actorId: session.user.id,
        summary: `Menambahkan metode pembayaran ${created.method.toUpperCase()} untuk ${project.name}`,
      },
      tx
    );

    return { status: "ok" as const, payment: serializePaymentOption(created) };
  });

  if (result.status === "project_not_found") {
    return NextResponse.json(
      { error: "Perumahan tidak ditemukan." },
      { status: 404 }
    );
  }
  if (result.status === "unit_not_found") {
    return NextResponse.json(
      { error: "Unit target untuk pembayaran tidak ditemukan pada perumahan ini." },
      { status: 404 }
    );
  }

  return NextResponse.json({ payment: result.payment }, { status: 201 });
}

export async function PUT(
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

  const parsed = putPaymentsSchema.safeParse(body.data);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const { unitListingId, replaceAll, payments } = parsed.data;

  const result = await db.transaction(async (tx) => {
    const [project] = await tx
      .select({ id: projects.id, name: projects.name })
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1);

    if (!project) {
      return { status: "project_not_found" as const };
    }

    const requestedUnitIds = Array.from(
      new Set(
        [unitListingId, ...payments.map((p) => p.unitListingId)].filter(
          (value): value is string => Boolean(value)
        )
      )
    );
    if (requestedUnitIds.length > 0) {
      const foundUnits = await tx
        .select({ id: unitListings.id })
        .from(unitListings)
        .where(
          and(
            eq(unitListings.projectId, projectId),
            inArray(unitListings.id, requestedUnitIds)
          )
        );
      if (foundUnits.length !== requestedUnitIds.length) {
        return { status: "unit_not_found" as const };
      }
    }

    if (replaceAll) {
      await tx
        .delete(paymentOptions)
        .where(eq(paymentOptions.projectId, projectId));
    } else if (unitListingId) {
      await tx
        .delete(paymentOptions)
        .where(
          and(
            eq(paymentOptions.projectId, projectId),
            eq(paymentOptions.unitListingId, unitListingId)
          )
        );
    } else {
      await tx
        .delete(paymentOptions)
        .where(
          and(
            eq(paymentOptions.projectId, projectId),
            isNull(paymentOptions.unitListingId)
          )
        );
    }

    const inserted =
      payments.length > 0
        ? await tx
            .insert(paymentOptions)
            .values(
              payments.map((item) => ({
                projectId,
                unitListingId: item.unitListingId ?? unitListingId ?? null,
                method: item.method,
                downPayment:
                  item.downPayment !== null && item.downPayment !== undefined
                    ? String(item.downPayment)
                    : null,
                tenorMonths: item.tenorMonths ?? null,
                installmentEstimate:
                  item.installmentEstimate !== null &&
                  item.installmentEstimate !== undefined
                    ? String(item.installmentEstimate)
                    : null,
                notes: item.notes ?? null,
              }))
            )
            .returning()
        : [];

    await logActivity(
      {
        entityType: "payment",
        entityId: projectId,
        action: "update",
        actorId: session.user.id,
        summary: `Memperbarui ${inserted.length} metode pembayaran pada ${project.name}`,
      },
      tx
    );

    return {
      status: "ok" as const,
      payments: inserted.map(serializePaymentOption),
    };
  });

  if (result.status === "project_not_found") {
    return NextResponse.json(
      { error: "Perumahan tidak ditemukan." },
      { status: 404 }
    );
  }
  if (result.status === "unit_not_found") {
    return NextResponse.json(
      { error: "Salah satu unit yang dipilih tidak ditemukan pada perumahan ini." },
      { status: 404 }
    );
  }

  return NextResponse.json({ payments: result.payments });
}

