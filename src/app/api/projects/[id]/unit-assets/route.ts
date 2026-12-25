import { asc, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { projectUnitAssets, projects, unitListings } from "@/db/schema";
import { parseJsonBody, validateUuid, zodErrorResponse } from "@/lib/api-utils";
import { isSafeProjectAssetPublicId } from "@/lib/cloudinary";
import { getHighResUrl, getThumbnailUrl } from "@/lib/cloudinary-urls";
import { requireApiSession } from "@/lib/session";
import {
  buildExistingUnitCodesByBlock,
  normalizeBlockKey,
} from "@/lib/unit-assets";
import { projectUnitAssetCreateSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, must-revalidate",
  Vary: "Cookie",
} as const;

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
    .select({ id: projects.id, name: projects.name, area: projects.area })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);

  if (!project) {
    return NextResponse.json(
      { error: "Perumahan tidak ditemukan." },
      { status: 404 }
    );
  }

  const [assetRows, blockRows] = await Promise.all([
    db
      .select()
      .from(projectUnitAssets)
      .where(eq(projectUnitAssets.projectId, projectId))
      .orderBy(desc(projectUnitAssets.createdAt)),
    db
      .select({
        blockName: unitListings.blockName,
        unitCode: unitListings.unitCode,
      })
      .from(unitListings)
      .where(eq(unitListings.projectId, projectId))
      .orderBy(asc(unitListings.blockName)),
  ]);

  const seenBlockKeys = new Set<string>();
  const existingBlocks: string[] = [];
  for (const row of blockRows) {
    const raw = (row.blockName ?? "").trim().replace(/\s+/g, " ");
    const key = normalizeBlockKey(raw);
    if (key && !seenBlockKeys.has(key)) {
      seenBlockKeys.add(key);
      existingBlocks.push(raw);
    }
  }
  existingBlocks.sort((a, b) =>
    a.localeCompare(b, "id", { numeric: true, sensitivity: "base" })
  );

  const existingUnitCodesByBlock = buildExistingUnitCodesByBlock(blockRows);

  const serializeAsset = (row: (typeof assetRows)[number]) => ({
    id: row.id,
    projectId: row.projectId,
    kind: row.kind,
    label: row.label,
    url: row.url,
    thumbnailUrl: getThumbnailUrl(row.url),
    fullUrl: getHighResUrl(row.url),
    width: row.width,
    height: row.height,
    createdAt: row.createdAt.toISOString(),
  });

  const unitPhotos = assetRows
    .filter((row) => row.kind === "unit_photo")
    .map(serializeAsset);
  const floorPlans = assetRows
    .filter((row) => row.kind === "floor_plan")
    .map(serializeAsset);

  return NextResponse.json(
    {
      project,
      existingBlocks,
      existingUnitCodesByBlock,
      unitPhotos,
      floorPlans,
    },
    { headers: PRIVATE_NO_STORE_HEADERS }
  );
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

  const parsed = projectUnitAssetCreateSchema.safeParse(body.data);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  if (!isSafeProjectAssetPublicId(parsed.data.cloudinaryPublicId)) {
    return NextResponse.json(
      { error: "ID aset foto tidak diizinkan untuk pustaka unit." },
      { status: 400 }
    );
  }

  const [project] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);

  if (!project) {
    return NextResponse.json(
      { error: "Perumahan tidak ditemukan." },
      { status: 404 }
    );
  }

  const [created] = await db
    .insert(projectUnitAssets)
    .values({
      projectId,
      kind: parsed.data.kind,
      label: parsed.data.label ?? null,
      cloudinaryPublicId: parsed.data.cloudinaryPublicId,
      url: parsed.data.url,
      width: parsed.data.width ?? null,
      height: parsed.data.height ?? null,
      isWatermarked: Boolean(parsed.data.isWatermarked),
      uploadedBy: session.user.id,
    })
    .returning();

  return NextResponse.json(
    {
      asset: {
        id: created.id,
        projectId: created.projectId,
        kind: created.kind,
        label: created.label,
        url: created.url,
        thumbnailUrl: getThumbnailUrl(created.url),
        fullUrl: getHighResUrl(created.url),
        width: created.width,
        height: created.height,
        createdAt: created.createdAt.toISOString(),
      },
    },
    { status: 201, headers: PRIVATE_NO_STORE_HEADERS }
  );
}
