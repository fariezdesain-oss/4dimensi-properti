import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { projectUnitAssets, unitListingAssets } from "@/db/schema";
import {
  getHighResUrl,
  getOriginalCrispUrl,
  getThumbnailUrl,
} from "@/lib/cloudinary-urls";
import type { UnitMediaItem } from "@/lib/unit-assets";

export interface UnitAssetsBundle {
  unitPhotos: UnitMediaItem[];
  floorPlans: UnitMediaItem[];
}

export async function loadUnitAssetsMapForProject(
  projectId: string
): Promise<Map<string, UnitAssetsBundle>> {
  const rows = await db
    .select({
      relationId: unitListingAssets.id,
      unitListingId: unitListingAssets.unitListingId,
      sortOrder: unitListingAssets.sortOrder,
      assetId: projectUnitAssets.id,
      kind: projectUnitAssets.kind,
      label: projectUnitAssets.label,
      url: projectUnitAssets.url,
    })
    .from(unitListingAssets)
    .innerJoin(
      projectUnitAssets,
      eq(unitListingAssets.assetId, projectUnitAssets.id)
    )
    .where(eq(projectUnitAssets.projectId, projectId))
    .orderBy(asc(unitListingAssets.sortOrder), asc(projectUnitAssets.createdAt));

  const map = new Map<string, UnitAssetsBundle>();

  for (const row of rows) {
    let bucket = map.get(row.unitListingId);
    if (!bucket) {
      bucket = { unitPhotos: [], floorPlans: [] };
      map.set(row.unitListingId, bucket);
    }

    const item: UnitMediaItem = {
      id: row.relationId,
      assetId: row.assetId,
      kind: row.kind,
      label: row.label,
      thumbnailUrl: getThumbnailUrl(row.url),
      fullUrl:
        row.kind === "floor_plan"
          ? getOriginalCrispUrl(row.url)
          : getHighResUrl(row.url),
    };

    if (row.kind === "floor_plan") {
      bucket.floorPlans.push(item);
    } else {
      bucket.unitPhotos.push(item);
    }
  }

  return map;
}
