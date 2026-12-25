import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  appSettings,
  photos,
  projectBrochures,
  projectUnitAssets,
  projects,
  user,
} from "@/db/schema";
import { extractOwnedBrochureCloudinaryPublicIds } from "@/lib/brochure/cloudinary-assets";
import {
  deleteCloudinaryAsset,
  extractOwnedCloudinaryPublicId,
  getUserWatermarkCloudinaryFolder,
  hashOwnerFolderSegment,
  isSafeProjectAssetPublicId,
} from "@/lib/cloudinary";
import {
  getUserWatermarkSettingKey,
  parseStoredWatermarkConfig,
  WATERMARK_CLOUDINARY_FOLDER,
} from "@/lib/watermark-config";

const PUBLIC_ID_PREFIX = "data-properti/";
const PRIVATE_PROFILE_PREFIX = "data-properti/profil/";
const PRIVATE_BROCHURE_PREFIX = "data-properti/brosur/";
const WATERMARK_PREFIX = `${WATERMARK_CLOUDINARY_FOLDER}/`;
const VALID_PUBLIC_ID_RE = /^[a-zA-Z0-9/_-]+$/;

export function isAllowedDiscardPublicId(
  publicId: string,
  userId: string
): boolean {
  const trimmed = publicId.trim();
  if (
    !trimmed ||
    trimmed.length <= PUBLIC_ID_PREFIX.length ||
    trimmed.length > 300 ||
    !trimmed.startsWith(PUBLIC_ID_PREFIX) ||
    trimmed.includes("..") ||
    !VALID_PUBLIC_ID_RE.test(trimmed)
  ) {
    return false;
  }

  if (trimmed.startsWith(PRIVATE_PROFILE_PREFIX)) {
    const ownedPrefix = `${PRIVATE_PROFILE_PREFIX}${hashOwnerFolderSegment(userId)}/`;
    return trimmed.startsWith(ownedPrefix) && trimmed.length > ownedPrefix.length;
  }

  if (trimmed.startsWith(PRIVATE_BROCHURE_PREFIX)) {
    const ownedPrefix = `${PRIVATE_BROCHURE_PREFIX}${hashOwnerFolderSegment(userId)}/`;
    return trimmed.startsWith(ownedPrefix) && trimmed.length > ownedPrefix.length;
  }

  if (trimmed.startsWith(WATERMARK_PREFIX)) {
    const ownedPrefix = `${getUserWatermarkCloudinaryFolder(userId)}/`;
    return trimmed.startsWith(ownedPrefix) && trimmed.length > ownedPrefix.length;
  }

  return true;
}

export async function discardUnreferencedCloudinaryAssets(
  rawPublicIds: string[],
  userId: string
): Promise<{ deleted: string[]; skipped: string[] }> {
  const uniqueIds = Array.from(
    new Set(rawPublicIds.map((id) => id.trim()).filter(Boolean))
  );

  const allowed: string[] = [];
  const skipped: string[] = [];

  for (const id of uniqueIds) {
    if (isAllowedDiscardPublicId(id, userId)) {
      allowed.push(id);
    } else {
      skipped.push(id);
    }
  }

  if (allowed.length === 0) {
    return { deleted: [], skipped };
  }

  const checkProfile = allowed.some((id) =>
    id.startsWith(PRIVATE_PROFILE_PREFIX)
  );
  const checkWatermark = allowed.some((id) => id.startsWith(WATERMARK_PREFIX));
  const checkBrochures = allowed.some((id) =>
    id.startsWith(PRIVATE_BROCHURE_PREFIX)
  );

  const [
    photoRows,
    projectRows,
    unitAssetRows,
    userRows,
    watermarkSettingRows,
    brochureRows,
  ] = await Promise.all([
    db
      .select({ id: photos.cloudinaryPublicId })
      .from(photos)
      .where(inArray(photos.cloudinaryPublicId, allowed)),
    db
      .select({ id: projects.siteplanPublicId })
      .from(projects)
      .where(inArray(projects.siteplanPublicId, allowed)),
    db
      .select({ id: projectUnitAssets.cloudinaryPublicId })
      .from(projectUnitAssets)
      .where(inArray(projectUnitAssets.cloudinaryPublicId, allowed)),
    checkProfile
      ? db
          .select({ image: user.image })
          .from(user)
          .where(eq(user.id, userId))
      : Promise.resolve([]),
    checkWatermark
      ? db
          .select({ value: appSettings.value })
          .from(appSettings)
          .where(eq(appSettings.key, getUserWatermarkSettingKey(userId)))
          .limit(1)
      : Promise.resolve([]),
    checkBrochures
      ? db
          .select({
            ownerId: projectBrochures.ownerId,
            config: projectBrochures.config,
          })
          .from(projectBrochures)
          .where(eq(projectBrochures.ownerId, userId))
      : Promise.resolve([]),
  ]);

  const referenced = new Set<string>();

  for (const row of photoRows) {
    if (row.id) referenced.add(row.id);
  }
  for (const row of projectRows) {
    if (row.id) referenced.add(row.id);
  }
  for (const row of unitAssetRows) {
    if (row.id) referenced.add(row.id);
  }

  if (checkProfile) {
    const ownedProfilePrefix = `${PRIVATE_PROFILE_PREFIX}${hashOwnerFolderSegment(userId)}/`;
    for (const row of userRows) {
      const publicId = extractOwnedCloudinaryPublicId(
        row.image,
        ownedProfilePrefix
      );
      if (publicId) referenced.add(publicId);
    }
  }

  if (checkWatermark) {
    const ownedWatermarkFolder = getUserWatermarkCloudinaryFolder(userId);
    const config = parseStoredWatermarkConfig(
      watermarkSettingRows[0]?.value ?? null
    );
    if (config.logoPublicId) {
      referenced.add(config.logoPublicId);
    }
    const extracted = extractOwnedCloudinaryPublicId(
      config.logoUrl,
      ownedWatermarkFolder
    );
    if (extracted) referenced.add(extracted);
  }

  if (checkBrochures) {
    for (const row of brochureRows) {
      for (const publicId of extractOwnedBrochureCloudinaryPublicIds(
        row.config,
        row.ownerId
      )) {
        referenced.add(publicId);
      }
    }
  }

  const toDelete: string[] = [];
  for (const id of allowed) {
    if (referenced.has(id)) {
      skipped.push(id);
    } else {
      toDelete.push(id);
    }
  }

  if (toDelete.length > 0) {
    await Promise.allSettled(toDelete.map((id) => deleteCloudinaryAsset(id)));
  }

  return { deleted: toDelete, skipped };
}

export async function deleteUnreferencedProjectCloudinaryAssets(
  rawPublicIds: string[],
  options?: { excludePublicIds?: string[] }
): Promise<void> {
  const excluded = new Set(
    (options?.excludePublicIds ?? []).map((id) => id.trim()).filter(Boolean)
  );
  const candidates = Array.from(
    new Set(rawPublicIds.map((id) => id.trim()).filter(Boolean))
  ).filter((id) => !excluded.has(id) && isSafeProjectAssetPublicId(id));

  if (candidates.length === 0) {
    return;
  }

  const [photoRows, unitAssetRows, siteplanRows] = await Promise.all([
    db
      .select({ id: photos.cloudinaryPublicId })
      .from(photos)
      .where(inArray(photos.cloudinaryPublicId, candidates)),
    db
      .select({ id: projectUnitAssets.cloudinaryPublicId })
      .from(projectUnitAssets)
      .where(inArray(projectUnitAssets.cloudinaryPublicId, candidates)),
    db
      .select({ id: projects.siteplanPublicId })
      .from(projects)
      .where(inArray(projects.siteplanPublicId, candidates)),
  ]);

  const referenced = new Set<string>();
  for (const row of photoRows) {
    if (row.id) referenced.add(row.id);
  }
  for (const row of unitAssetRows) {
    if (row.id) referenced.add(row.id);
  }
  for (const row of siteplanRows) {
    if (row.id) referenced.add(row.id);
  }

  const toDelete = candidates.filter((id) => !referenced.has(id));
  if (toDelete.length > 0) {
    await Promise.allSettled(toDelete.map((id) => deleteCloudinaryAsset(id)));
  }
}

