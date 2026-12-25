import { and, asc, desc, eq, inArray, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import {
  photos,
  projectBrochures,
  projectUnitAssets,
  projects,
  unitListings,
} from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, validateUuid, zodErrorResponse } from "@/lib/api-utils";
import {
  deleteCloudinaryAsset,
  isOwnedCloudinaryUrl,
  isSafeProjectAssetPublicId,
} from "@/lib/cloudinary";
import { clearMcpReadCache } from "@/lib/mcp-cache";
import { publishRealtimeDataChange } from "@/lib/realtime-bus";
import {
  collectProjectWatermarkAssets,
  extractCloudinaryAssetPath,
  replaceUrlInBrochureConfig,
} from "@/lib/retroactive-watermark";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, must-revalidate",
  Vary: "Cookie",
} as const;

const FETCH_TIMEOUT_MS = 15_000;
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const ALLOWED_RASTER_IMAGE_MIMES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
};

const logBatchSchema = z.object({
  action: z.literal("log_batch"),
  batchCount: z.number().int().positive().max(500),
});

const replaceWatermarkAssetSchema = z.object({
  oldPublicId: z.string().trim().min(1, "Public ID foto lama wajib diisi.").max(300),
  newPublicId: z.string().trim().min(1, "Public ID foto baru wajib diisi.").max(300),
  newUrl: z
    .string()
    .trim()
    .url("URL foto baru tidak valid.")
    .refine(
      (u) => isOwnedCloudinaryUrl(u),
      "URL foto baru harus berasal dari Cloudinary resmi proyek ini."
    ),
  width: z.number().int().positive().nullable().optional(),
  height: z.number().int().positive().nullable().optional(),
  skipActivityLog: z.boolean().optional().default(false),
  batchCount: z.number().int().positive().max(500).optional(),
});

const watermarkPostSchema = z.union([logBatchSchema, replaceWatermarkAssetSchema]);

async function loadProjectAssets(projectId: string) {
  const [projectRow] = await db
    .select({
      id: projects.id,
      name: projects.name,
      siteplanUrl: projects.siteplanUrl,
      siteplanPublicId: projects.siteplanPublicId,
      siteplanWatermarked: projects.siteplanWatermarked,
    })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);

  if (!projectRow) {
    return null;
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
        isWatermarked: photos.isWatermarked,
        unitListingId: photos.unitListingId,
        width: photos.width,
        height: photos.height,
      })
      .from(photos)
      .where(
        unitIds.length > 0
          ? or(
              eq(photos.projectId, projectId),
              inArray(photos.unitListingId, unitIds)
            )
          : eq(photos.projectId, projectId)
      )
      .orderBy(desc(photos.isCover), asc(photos.sortOrder)),
    db
      .select({
        kind: projectUnitAssets.kind,
        url: projectUnitAssets.url,
        cloudinaryPublicId: projectUnitAssets.cloudinaryPublicId,
        label: projectUnitAssets.label,
        isWatermarked: projectUnitAssets.isWatermarked,
        width: projectUnitAssets.width,
        height: projectUnitAssets.height,
      })
      .from(projectUnitAssets)
      .where(eq(projectUnitAssets.projectId, projectId))
      .orderBy(asc(projectUnitAssets.createdAt)),
  ]);

  const assets = collectProjectWatermarkAssets({
    projectId: projectRow.id,
    siteplanUrl: projectRow.siteplanUrl,
    siteplanPublicId: projectRow.siteplanPublicId,
    siteplanWatermarked: projectRow.siteplanWatermarked,
    projectPhotos: projectPhotoRows,
    unitAssets: unitAssetRows,
  });

  return {
    project: {
      id: projectRow.id,
      name: projectRow.name,
    },
    assets,
  };
}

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
      { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }

  const loaded = await loadProjectAssets(projectId);
  if (!loaded) {
    return NextResponse.json(
      { error: "Perumahan tidak ditemukan." },
      { status: 404, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }

  const requestedPublicId = new URL(request.url).searchParams
    .get("publicId")
    ?.trim();
  if (requestedPublicId) {
    const asset = loaded.assets.find(
      (a) => a.cloudinaryPublicId === requestedPublicId
    );
    if (!asset) {
      return NextResponse.json(
        { error: "Aset foto tidak ditemukan pada perumahan ini." },
        { status: 404, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    if (!isOwnedCloudinaryUrl(asset.url)) {
      return NextResponse.json(
        { error: "URL gambar tidak berasal dari penyimpanan Cloudinary resmi." },
        { status: 403, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    try {
      const response = await fetch(asset.url, {
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });

      if (!response.ok) {
        return NextResponse.json(
          { error: "Gagal mengambil gambar asli dari Cloudinary." },
          { status: 502, headers: PRIVATE_NO_STORE_HEADERS }
        );
      }

      const contentType = (response.headers.get("content-type") ?? "")
        .split(";")[0]
        .trim()
        .toLowerCase();
      if (!(contentType in ALLOWED_RASTER_IMAGE_MIMES)) {
        return NextResponse.json(
          { error: "Format file gambar tidak didukung untuk watermark." },
          { status: 415, headers: PRIVATE_NO_STORE_HEADERS }
        );
      }

      const contentLength = Number(response.headers.get("content-length") ?? "0");
      if (Number.isFinite(contentLength) && contentLength > MAX_IMAGE_BYTES) {
        return NextResponse.json(
          { error: "Ukuran file gambar melebihi batas aman 25 MB." },
          { status: 413, headers: PRIVATE_NO_STORE_HEADERS }
        );
      }

      const arrayBuffer = await response.arrayBuffer();
      if (arrayBuffer.byteLength > MAX_IMAGE_BYTES) {
        return NextResponse.json(
          { error: "Ukuran file gambar melebihi batas aman 25 MB." },
          { status: 413, headers: PRIVATE_NO_STORE_HEADERS }
        );
      }

      const ext = ALLOWED_RASTER_IMAGE_MIMES[contentType] ?? "webp";
      return new NextResponse(arrayBuffer, {
        status: 200,
        headers: {
          ...PRIVATE_NO_STORE_HEADERS,
          "Content-Type": contentType,
          "X-Content-Type-Options": "nosniff",
          "X-Asset-Extension": ext,
        },
      });
    } catch {
      return NextResponse.json(
        { error: "Koneksi ke penyimpanan gambar terputus atau timeout." },
        { status: 502, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }
  }

  return NextResponse.json(loaded, { headers: PRIVATE_NO_STORE_HEADERS });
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
      { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }

  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = watermarkPostSchema.safeParse(body.data);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  if ("action" in parsed.data) {
    const [projectRow] = await db
      .select({ id: projects.id, name: projects.name })
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1);

    if (!projectRow) {
      return NextResponse.json(
        { error: "Perumahan tidak ditemukan." },
        { status: 404, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const countLabel =
      parsed.data.batchCount > 1 ? `${parsed.data.batchCount} foto` : "1 foto";
    await logActivity({
      entityType: "project",
      entityId: projectId,
      action: "update",
      actorId: session.user.id,
      summary: `Menerapkan watermark susulan pada ${countLabel} perumahan ${projectRow.name}`,
    });

    return NextResponse.json(
      { ok: true, loggedCount: parsed.data.batchCount },
      { headers: PRIVATE_NO_STORE_HEADERS }
    );
  }

  const {
    oldPublicId,
    newPublicId,
    newUrl,
    width,
    height,
    skipActivityLog,
    batchCount,
  } = parsed.data;

  if (oldPublicId === newPublicId) {
    return NextResponse.json(
      { error: "Public ID foto baru harus berbeda dari foto lama." },
      { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }

  if (
    !isSafeProjectAssetPublicId(oldPublicId) ||
    !isSafeProjectAssetPublicId(newPublicId)
  ) {
    return NextResponse.json(
      { error: "Public ID aset foto tidak diizinkan." },
      { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }

  const txResult = await db.transaction(async (tx) => {
    const [projectRow] = await tx
      .select({
        id: projects.id,
        name: projects.name,
        siteplanPublicId: projects.siteplanPublicId,
        siteplanUrl: projects.siteplanUrl,
      })
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1);

    if (!projectRow) {
      return { status: "project_not_found" as const };
    }

    const unitRows = await tx
      .select({ id: unitListings.id })
      .from(unitListings)
      .where(eq(unitListings.projectId, projectId));
    const unitIds = unitRows.map((u) => u.id);

    const matchingPhotos = await tx
      .select({ id: photos.id, url: photos.url })
      .from(photos)
      .where(
        and(
          eq(photos.cloudinaryPublicId, oldPublicId),
          unitIds.length > 0
            ? or(
                eq(photos.projectId, projectId),
                inArray(photos.unitListingId, unitIds)
              )
            : eq(photos.projectId, projectId)
        )
      );

    const matchingUnitAssets = await tx
      .select({ id: projectUnitAssets.id, url: projectUnitAssets.url })
      .from(projectUnitAssets)
      .where(
        and(
          eq(projectUnitAssets.projectId, projectId),
          eq(projectUnitAssets.cloudinaryPublicId, oldPublicId)
        )
      );

    const resolvedSiteplanPublicId =
      projectRow.siteplanPublicId?.trim() ||
      (projectRow.siteplanUrl
        ? extractCloudinaryAssetPath(projectRow.siteplanUrl)
        : null);
    const matchesSiteplan = resolvedSiteplanPublicId === oldPublicId;

    if (
      !matchesSiteplan &&
      matchingPhotos.length === 0 &&
      matchingUnitAssets.length === 0
    ) {
      return { status: "asset_not_found" as const };
    }

    const oldUrls = new Set<string>();
    if (matchesSiteplan && projectRow.siteplanUrl) {
      oldUrls.add(projectRow.siteplanUrl);
    }
    for (const p of matchingPhotos) oldUrls.add(p.url);
    for (const a of matchingUnitAssets) oldUrls.add(a.url);

    const now = new Date();
    const updatedCounts = {
      siteplan: 0,
      photos: 0,
      unitAssets: 0,
      brochures: 0,
    };

    if (matchesSiteplan) {
      await tx
        .update(projects)
        .set({
          siteplanUrl: newUrl,
          siteplanPublicId: newPublicId,
          siteplanWatermarked: true,
          updatedBy: session.user.id,
          updatedAt: now,
        })
        .where(eq(projects.id, projectId));
      updatedCounts.siteplan = 1;
    } else {
      await tx
        .update(projects)
        .set({
          updatedBy: session.user.id,
          updatedAt: now,
        })
        .where(eq(projects.id, projectId));
    }

    if (matchingPhotos.length > 0) {
      const photoIds = matchingPhotos.map((p) => p.id);
      await tx
        .update(photos)
        .set({
          cloudinaryPublicId: newPublicId,
          url: newUrl,
          ...(width !== undefined ? { width } : {}),
          ...(height !== undefined ? { height } : {}),
          isWatermarked: true,
          updatedAt: now,
        })
        .where(inArray(photos.id, photoIds));
      updatedCounts.photos = photoIds.length;
    }

    if (matchingUnitAssets.length > 0) {
      const assetIds = matchingUnitAssets.map((a) => a.id);
      await tx
        .update(projectUnitAssets)
        .set({
          cloudinaryPublicId: newPublicId,
          url: newUrl,
          ...(width !== undefined ? { width } : {}),
          ...(height !== undefined ? { height } : {}),
          isWatermarked: true,
        })
        .where(inArray(projectUnitAssets.id, assetIds));
      updatedCounts.unitAssets = assetIds.length;
    }

    const brochureRows = await tx
      .select({
        id: projectBrochures.id,
        config: projectBrochures.config,
      })
      .from(projectBrochures)
      .where(eq(projectBrochures.projectId, projectId));

    for (const brochure of brochureRows) {
      const { changed, nextConfig } = replaceUrlInBrochureConfig(
        brochure.config,
        oldUrls,
        newUrl,
        [oldPublicId]
      );
      if (changed) {
        await tx
          .update(projectBrochures)
          .set({
            config: nextConfig,
            updatedBy: session.user.id,
            updatedAt: now,
          })
          .where(eq(projectBrochures.id, brochure.id));
        updatedCounts.brochures += 1;
      }
    }

    return {
      status: "ok" as const,
      projectName: projectRow.name,
      updatedCounts,
    };
  });

  if (txResult.status === "project_not_found") {
    return NextResponse.json(
      { error: "Perumahan tidak ditemukan." },
      { status: 404, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }
  if (txResult.status === "asset_not_found") {
    return NextResponse.json(
      { error: "Aset foto lama tidak ditemukan pada perumahan ini." },
      { status: 404, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }

  // Hapus file lama di Cloudinary hanya jika tidak lagi dipakai di proyek/baris lain.
  const [stillInPhotos, stillInUnitAssets, stillInSiteplan] = await Promise.all(
    [
      db
        .select({ id: photos.id })
        .from(photos)
        .where(eq(photos.cloudinaryPublicId, oldPublicId))
        .limit(1),
      db
        .select({ id: projectUnitAssets.id })
        .from(projectUnitAssets)
        .where(eq(projectUnitAssets.cloudinaryPublicId, oldPublicId))
        .limit(1),
      db
        .select({ id: projects.id })
        .from(projects)
        .where(eq(projects.siteplanPublicId, oldPublicId))
        .limit(1),
    ]
  );

  let oldAssetDeleted = false;
  if (
    stillInPhotos.length === 0 &&
    stillInUnitAssets.length === 0 &&
    stillInSiteplan.length === 0
  ) {
    oldAssetDeleted = await deleteCloudinaryAsset(oldPublicId);
  }

  if (!skipActivityLog) {
    const countLabel = batchCount && batchCount > 1 ? `${batchCount} foto` : "1 foto";
    await logActivity({
      entityType: "project",
      entityId: projectId,
      action: "update",
      actorId: session.user.id,
      summary: `Menerapkan watermark susulan pada ${countLabel} perumahan ${txResult.projectName}`,
    });
  } else {
    clearMcpReadCache();
    publishRealtimeDataChange({
      entityType: "project",
      entityId: projectId,
      action: "update",
      actorId: session.user.id,
    });
  }

  return NextResponse.json(
    {
      ok: true,
      oldPublicId,
      newPublicId,
      newUrl,
      oldAssetDeleted,
      updatedCounts: txResult.updatedCounts,
    },
    { headers: PRIVATE_NO_STORE_HEADERS }
  );
}
