import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import {
  appSettings,
  developers,
  paymentOptions,
  projects,
  unitListings,
} from "@/db/schema";
import { logActivity } from "@/lib/activity";
import {
  buildGoogleSheetRows,
  getGoogleSheetCredentials,
  GoogleSheetConfigError,
  pushRowsToGoogleSheet,
} from "@/lib/google-sheets";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const LAST_EXPORT_KEY = "last_google_sheet_export";

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  let credentials;
  try {
    credentials = getGoogleSheetCredentials();
  } catch (err) {
    if (err instanceof GoogleSheetConfigError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.status }
      );
    }
    throw err;
  }

  const [projectRows, unitRows, paymentRows] = await Promise.all([
    db
      .select({
        id: projects.id,
        name: projects.name,
        developerName: developers.name,
        area: projects.area,
        address: projects.address,
        housingType: projects.housingType,
        status: projects.status,
        mapsUrl: projects.mapsUrl,
      })
      .from(projects)
      .leftJoin(developers, eq(projects.developerId, developers.id))
      .orderBy(asc(projects.name)),
    db
      .select({
        projectId: unitListings.projectId,
        blockName: unitListings.blockName,
        typeName: unitListings.typeName,
        buildingStatus: unitListings.buildingStatus,
        unitsTotal: unitListings.unitsTotal,
        unitsAvailable: unitListings.unitsAvailable,
        price: unitListings.price,
      })
      .from(unitListings)
      .orderBy(asc(unitListings.blockName), asc(unitListings.typeName)),
    db
      .select({
        projectId: paymentOptions.projectId,
        method: paymentOptions.method,
        downPayment: paymentOptions.downPayment,
        tenorMonths: paymentOptions.tenorMonths,
      })
      .from(paymentOptions),
  ]);

  const rows = buildGoogleSheetRows(
    projectRows.map((p) => ({
      ...p,
      developerName: p.developerName ?? "-",
    })),
    unitRows.map((u) => ({
      ...u,
      price: u.price !== null ? Number(u.price) : null,
    })),
    paymentRows.map((pay) => ({
      ...pay,
      downPayment: pay.downPayment !== null ? Number(pay.downPayment) : null,
    }))
  );

  try {
    const result = await pushRowsToGoogleSheet(credentials, rows);
    const exportedAt = new Date().toISOString();
    const actorName = session.user.name || session.user.email || "Sales";
    const stampValue = JSON.stringify({ exportedAt, actorName });

    const [savedMeta] = await db
      .insert(appSettings)
      .values({
        key: LAST_EXPORT_KEY,
        value: stampValue,
      })
      .onConflictDoUpdate({
        target: appSettings.key,
        set: {
          value: stampValue,
          updatedAt: new Date(),
        },
      })
      .returning({ id: appSettings.id });

    await logActivity({
      entityType: "export",
      entityId: savedMeta.id,
      action: "create",
      actorId: session.user.id,
      summary: `Ekspor satu arah ${projectRows.length} perumahan (${result.updatedRows - 1} baris unit) ke Google Sheet.`,
    });

    return NextResponse.json({
      ok: true,
      exportedProjects: projectRows.length,
      exportedRows: result.updatedRows - 1,
      exportedAt,
      actorName,
    });
  } catch (err) {
    if (err instanceof GoogleSheetConfigError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.status }
      );
    }
    return NextResponse.json(
      {
        error:
          "Terjadi gangguan saat mengirim data ke Google Sheet. Periksa koneksi server dan coba lagi.",
      },
      { status: 502 }
    );
  }
}

