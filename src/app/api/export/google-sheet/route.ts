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
  getUserGoogleSheetKey,
  getUserLastExportKey,
  GoogleSheetConfigError,
  pushRowsToGoogleSheet,
} from "@/lib/google-sheets";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  if (!process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim()) {
    return NextResponse.json(
      {
        error:
          "Ekspor Google Sheet belum dikonfigurasi. Lengkapi variabel GOOGLE_SERVICE_ACCOUNT_JSON dan GOOGLE_SHEET_ID di .env server.",
      },
      { status: 503 }
    );
  }

  let userSheetId: string | null = null;
  if (typeof db.select === "function") {
    const [sheetRow] = await db
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, getUserGoogleSheetKey(session.user.id)))
      .limit(1);
    userSheetId = sheetRow?.value?.trim() || null;
  }

  let credentials;
  try {
    credentials = getGoogleSheetCredentials(userSheetId);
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
        propertyType: projects.propertyType,
        housingType: projects.housingType,
        status: projects.status,
        mapsUrl: projects.mapsUrl,
        hideMaps: projects.hideMaps,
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
        rentPeriod: unitListings.rentPeriod,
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
      mapsUrl: p.hideMaps ? null : p.mapsUrl,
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

    const lastExportKey = getUserLastExportKey(session.user.id);
    const [savedMeta] = await db
      .insert(appSettings)
      .values({
        key: lastExportKey,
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

    return NextResponse.json(
      {
        ok: true,
        sheetId: credentials.sheetId,
        exportedProjects: projectRows.length,
        exportedRows: result.updatedRows - 1,
        exportedAt,
        actorName,
      },
      {
        headers: {
          "Cache-Control": "private, no-store, must-revalidate",
          Vary: "Cookie",
        },
      }
    );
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

