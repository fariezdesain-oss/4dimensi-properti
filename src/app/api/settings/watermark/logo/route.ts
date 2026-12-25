import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { appSettings } from "@/db/schema";
import {
  extractOwnedCloudinaryPublicId,
  getUserWatermarkCloudinaryFolder,
  isOwnedCloudinaryUrl,
} from "@/lib/cloudinary";
import { requireApiSession } from "@/lib/session";
import {
  getUserWatermarkSettingKey,
  isValidWatermarkLogoUrl,
  parseStoredWatermarkConfig,
} from "@/lib/watermark-config";

export const dynamic = "force-dynamic";

const ALLOWED_WATERMARK_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/avif",
  "image/gif",
]);

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const [row] = await db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, getUserWatermarkSettingKey(session.user.id)))
    .limit(1);

  const config = parseStoredWatermarkConfig(row?.value ?? null);
  const logoUrl = config.logoUrl?.trim() ?? "";
  if (!logoUrl || !isValidWatermarkLogoUrl(logoUrl)) {
    return NextResponse.json(
      { error: "Logo watermark belum diatur." },
      { status: 404 }
    );
  }

  if (!isOwnedCloudinaryUrl(logoUrl)) {
    return NextResponse.json(
      { error: "Sumber logo watermark bukan dari Cloudinary resmi." },
      { status: 403 }
    );
  }

  const ownedId = extractOwnedCloudinaryPublicId(
    logoUrl,
    getUserWatermarkCloudinaryFolder(session.user.id)
  );
  if (!ownedId) {
    return NextResponse.json(
      { error: "Sumber logo watermark tidak valid." },
      { status: 403 }
    );
  }

  try {
    const upstream = await fetch(logoUrl, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8_000),
    });
    if (!upstream.ok) {
      return NextResponse.json(
        { error: "Gagal mengambil file logo watermark dari penyimpanan." },
        { status: 502 }
      );
    }

    const rawContentType = upstream.headers.get("content-type") ?? "";
    const mimeType = rawContentType.split(";")[0]?.trim().toLowerCase() ?? "";
    if (!ALLOWED_WATERMARK_MIMES.has(mimeType)) {
      return NextResponse.json(
        { error: "File logo watermark harus berupa gambar raster yang valid." },
        { status: 415 }
      );
    }

    const arrayBuffer = await upstream.arrayBuffer();
    return new NextResponse(arrayBuffer, {
      status: 200,
      headers: {
        "Content-Type": mimeType,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store, must-revalidate",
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
