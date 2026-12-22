import { asc, desc, eq, inArray, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import {
  photos,
  projectUnitAssets,
  projects,
  unitListings,
} from "@/db/schema";
import { validateUuid } from "@/lib/api-utils";
import { isOwnedCloudinaryUrl } from "@/lib/cloudinary";
import {
  collectUniqueProjectImageCandidates,
  slugifyFilenameSegment,
} from "@/lib/project-image-bundle";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const FETCH_TIMEOUT_MS = 10_000;
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const ALLOWED_RASTER_IMAGE_MIMES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
};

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

  const [projectRow] = await db
    .select({
      id: projects.id,
      name: projects.name,
      siteplanUrl: projects.siteplanUrl,
      siteplanPublicId: projects.siteplanPublicId,
    })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);

  if (!projectRow) {
    return NextResponse.json(
      { error: "Perumahan tidak ditemukan." },
      { status: 404 }
    );
  }

  const unitRows = await db
    .select({ id: unitListings.id })
    .from(unitListings)
    .where(eq(unitListings.projectId, projectId));
  const unitIds = unitRows.map((u) => u.id);

  const [projectPhotoRows, unitAssetRows] = await Promise.all([
    db
      .select({
        url: photos.url,
        cloudinaryPublicId: photos.cloudinaryPublicId,
        isCover: photos.isCover,
        unitListingId: photos.unitListingId,
      })
      .from(photos)
      .where(
        unitIds.length > 0
          ? or(eq(photos.projectId, projectId), inArray(photos.unitListingId, unitIds))
          : eq(photos.projectId, projectId)
      )
      .orderBy(desc(photos.isCover), asc(photos.sortOrder)),
    db
      .select({
        kind: projectUnitAssets.kind,
        url: projectUnitAssets.url,
        cloudinaryPublicId: projectUnitAssets.cloudinaryPublicId,
        label: projectUnitAssets.label,
      })
      .from(projectUnitAssets)
      .where(eq(projectUnitAssets.projectId, projectId))
      .orderBy(asc(projectUnitAssets.createdAt)),
  ]);

  const { candidates, skippedUrlDuplicates } = collectUniqueProjectImageCandidates({
    siteplanUrl: projectRow.siteplanUrl,
    siteplanPublicId: projectRow.siteplanPublicId,
    projectPhotos: projectPhotoRows,
    unitAssets: unitAssetRows,
  });

  // Single-image verified proxy mode (fallback when browser CORS fetch fails)
  const requestedUrl = new URL(request.url).searchParams.get("url");
  if (requestedUrl) {
    const allowedCandidate = candidates.find((c) => c.url === requestedUrl);
    if (!allowedCandidate) {
      return NextResponse.json(
        { error: "URL gambar tidak termasuk dalam daftar aset perumahan ini." },
        { status: 403 }
      );
    }

    if (!isOwnedCloudinaryUrl(allowedCandidate.url)) {
      return NextResponse.json(
        { error: "URL gambar tidak berasal dari penyimpanan Cloudinary resmi." },
        { status: 403 }
      );
    }

    try {
      const response = await fetch(allowedCandidate.url, {
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });

      if (!response.ok) {
        return NextResponse.json(
          { error: "Gagal mengambil gambar dari server penyimpanan." },
          { status: 502 }
        );
      }

      const rawContentType = response.headers.get("content-type") ?? "";
      const mimeType = rawContentType.split(";")[0]?.trim().toLowerCase() ?? "";
      const fileExt = ALLOWED_RASTER_IMAGE_MIMES[mimeType];
      if (!fileExt) {
        return NextResponse.json(
          { error: "Respons bukan file gambar raster yang diizinkan." },
          { status: 502 }
        );
      }

      const contentLengthHeader = response.headers.get("content-length");
      if (contentLengthHeader) {
        const expectedLength = Number(contentLengthHeader);
        if (Number.isFinite(expectedLength) && expectedLength > MAX_IMAGE_BYTES) {
          return NextResponse.json(
            { error: "Ukuran gambar melebihi batas maksimum." },
            { status: 413 }
          );
        }
      }

      const arrayBuffer = await response.arrayBuffer();
      if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > MAX_IMAGE_BYTES) {
        return NextResponse.json(
          { error: "File gambar kosong atau terlalu besar." },
          { status: 502 }
        );
      }

      const safeDownloadName = `${slugifyFilenameSegment(
        allowedCandidate.label || projectRow.name,
        "gambar"
      )}.${fileExt}`;

      return new NextResponse(Buffer.from(arrayBuffer), {
        status: 200,
        headers: {
          "Content-Type": mimeType,
          "Content-Disposition": `attachment; filename="${safeDownloadName}"`,
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "no-store",
        },
      });
    } catch {
      return NextResponse.json(
        { error: "Koneksi ke server penyimpanan gambar terputus." },
        { status: 502 }
      );
    }
  }

  // Manifest mode (returns deduplicated list of image files to download directly)
  if (candidates.length === 0) {
    return NextResponse.json(
      {
        error:
          "Belum ada gambar perumahan, unit, siteplan, atau denah untuk diunduh.",
      },
      { status: 404 }
    );
  }

  const projectSlug = slugifyFilenameSegment(projectRow.name, "perumahan");

  return NextResponse.json(
    {
      projectName: projectRow.name,
      projectSlug,
      items: candidates.map((c) => ({
        category: c.category,
        url: c.url,
        label: c.label ?? null,
        isCover: Boolean(c.isCover),
      })),
      skippedUrlDuplicates,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
