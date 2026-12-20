import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { appSettings } from "@/db/schema";
import { extractOwnedCloudinaryPublicId } from "@/lib/cloudinary";
import { requireApiSession } from "@/lib/session";
import {
  isValidWatermarkLogoUrl,
  parseStoredWatermarkConfig,
  WATERMARK_CLOUDINARY_FOLDER,
  WATERMARK_SETTING_KEY,
} from "@/lib/watermark-config";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const [row] = await db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, WATERMARK_SETTING_KEY))
    .limit(1);

  const config = parseStoredWatermarkConfig(row?.value ?? null);
  const logoUrl = config.logoUrl?.trim() ?? "";
  if (!logoUrl || !isValidWatermarkLogoUrl(logoUrl)) {
    return NextResponse.json(
      { error: "Logo watermark belum diatur." },
      { status: 404 }
    );
  }

  const ownedId = extractOwnedCloudinaryPublicId(
    logoUrl,
    WATERMARK_CLOUDINARY_FOLDER
  );
  if (!ownedId) {
    return NextResponse.json(
      { error: "Sumber logo watermark tidak valid." },
      { status: 403 }
    );
  }

  try {
    const upstream = await fetch(logoUrl, { cache: "no-store" });
    if (!upstream.ok) {
      return NextResponse.json(
        { error: "Gagal mengambil file logo watermark dari penyimpanan." },
        { status: 502 }
      );
    }

    const contentType =
      upstream.headers.get("content-type")?.trim() || "image/png";
    if (!contentType.startsWith("image/")) {
      return NextResponse.json(
        { error: "File logo watermark bukan gambar valid." },
        { status: 502 }
      );
    }

    const arrayBuffer = await upstream.arrayBuffer();
    return new NextResponse(arrayBuffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=300",
        Vary: "Cookie",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Koneksi ke penyimpanan logo watermark terputus." },
      { status: 502 }
    );
  }
}
