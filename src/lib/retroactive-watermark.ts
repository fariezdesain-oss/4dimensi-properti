import { getThumbnailUrl } from "@/lib/cloudinary-urls";
import type { WatermarkAssetCategory } from "@/lib/watermark-config";

export type WatermarkAssetGroup =
  | "cover_gallery"
  | "siteplan"
  | "unit_photo"
  | "floor_plan";

export interface RetroactiveWatermarkAsset {
  cloudinaryPublicId: string;
  url: string;
  thumbnailUrl: string;
  group: WatermarkAssetGroup;
  assetCategory: WatermarkAssetCategory;
  targetFolder: string;
  label: string;
  isCover: boolean;
  isWatermarked: boolean;
  width: number | null;
  height: number | null;
  sources: WatermarkAssetGroup[];
}

export interface ProjectWatermarkPhotoRow {
  url: string;
  cloudinaryPublicId: string;
  isCover: boolean;
  isWatermarked: boolean;
  unitListingId: string | null;
  width: number | null;
  height: number | null;
}

export interface ProjectWatermarkUnitAssetRow {
  kind: "unit_photo" | "floor_plan";
  url: string;
  cloudinaryPublicId: string;
  label: string | null;
  isWatermarked: boolean;
  width: number | null;
  height: number | null;
}

export interface CollectProjectWatermarkAssetsInput {
  projectId: string;
  siteplanUrl: string | null;
  siteplanPublicId: string | null;
  siteplanWatermarked: boolean;
  projectPhotos: ProjectWatermarkPhotoRow[];
  unitAssets: ProjectWatermarkUnitAssetRow[];
}

const CATEGORY_PRIORITY: Record<WatermarkAssetCategory, number> = {
  siteplan: 4,
  floor_plan: 3,
  unit_photo: 2,
  property_photo: 1,
  profile: 0,
  brochure: 0,
  watermark_logo: 0,
};

function targetFolderForGroup(
  group: WatermarkAssetGroup,
  projectId: string
): string {
  if (group === "siteplan") {
    return "data-properti/siteplans";
  }
  if (group === "unit_photo" || group === "floor_plan") {
    return `data-properti/projects/${projectId}/unit-assets`;
  }
  return `data-properti/${projectId}`;
}

export function extractCloudinaryAssetPath(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (
      parsed.protocol !== "https:" ||
      parsed.hostname !== "res.cloudinary.com"
    ) {
      return null;
    }
    const marker = "/image/upload/";
    const idx = parsed.pathname.indexOf(marker);
    if (idx === -1) return null;

    let rest = parsed.pathname.slice(idx + marker.length);
    while (/^[a-z]{1,3}_[^/]+\//i.test(rest)) {
      rest = rest.replace(/^[a-z]{1,3}_[^/]+\//i, "");
    }
    rest = rest.replace(/^v\d+\//, "");
    rest = rest.replace(/\.[^/.]+$/, "");
    return rest
      .split("/")
      .map((seg) => {
        try {
          return decodeURIComponent(seg);
        } catch {
          return seg;
        }
      })
      .join("/");
  } catch {
    return null;
  }
}

export function collectProjectWatermarkAssets(
  input: CollectProjectWatermarkAssetsInput
): RetroactiveWatermarkAsset[] {
  const byPublicId = new Map<string, RetroactiveWatermarkAsset>();

  const upsert = (entry: {
    cloudinaryPublicId: string;
    url: string;
    group: WatermarkAssetGroup;
    assetCategory: WatermarkAssetCategory;
    label: string;
    isCover: boolean;
    isWatermarked: boolean;
    width: number | null;
    height: number | null;
  }) => {
    const publicId = entry.cloudinaryPublicId.trim();
    const url = entry.url.trim();
    if (!publicId || !url) return;

    const existing = byPublicId.get(publicId);
    if (!existing) {
      byPublicId.set(publicId, {
        cloudinaryPublicId: publicId,
        url,
        thumbnailUrl: getThumbnailUrl(url),
        group: entry.group,
        assetCategory: entry.assetCategory,
        targetFolder: targetFolderForGroup(entry.group, input.projectId),
        label: entry.label,
        isCover: entry.isCover,
        isWatermarked: entry.isWatermarked,
        width: entry.width,
        height: entry.height,
        sources: [entry.group],
      });
      return;
    }

    if (!existing.sources.includes(entry.group)) {
      existing.sources.push(entry.group);
    }
    existing.isCover = existing.isCover || entry.isCover;
    existing.isWatermarked = existing.isWatermarked || entry.isWatermarked;
    existing.width = existing.width ?? entry.width;
    existing.height = existing.height ?? entry.height;

    if (
      CATEGORY_PRIORITY[entry.assetCategory] >
      CATEGORY_PRIORITY[existing.assetCategory]
    ) {
      existing.assetCategory = entry.assetCategory;
      existing.targetFolder = targetFolderForGroup(
        entry.group,
        input.projectId
      );
      if (entry.group === "siteplan" || entry.group === "floor_plan") {
        existing.group = entry.group;
        existing.label = entry.label;
      }
    } else if (entry.isCover && existing.group === "unit_photo") {
      existing.group = "cover_gallery";
    }
  };

  const resolvedSiteplanPublicId =
    input.siteplanPublicId?.trim() ||
    (input.siteplanUrl ? extractCloudinaryAssetPath(input.siteplanUrl) : null);

  if (resolvedSiteplanPublicId && input.siteplanUrl) {
    upsert({
      cloudinaryPublicId: resolvedSiteplanPublicId,
      url: input.siteplanUrl,
      group: "siteplan",
      assetCategory: "siteplan",
      label: "Siteplan Perumahan",
      isCover: false,
      isWatermarked: input.siteplanWatermarked,
      width: null,
      height: null,
    });
  }

  let coverGalleryIndex = 0;
  let legacyUnitIndex = 0;
  for (const photo of input.projectPhotos) {
    const isLegacyUnitPhoto = Boolean(photo.unitListingId) && !photo.isCover;
    if (isLegacyUnitPhoto) {
      legacyUnitIndex += 1;
    } else {
      coverGalleryIndex += 1;
    }
    upsert({
      cloudinaryPublicId: photo.cloudinaryPublicId,
      url: photo.url,
      group: isLegacyUnitPhoto ? "unit_photo" : "cover_gallery",
      assetCategory: isLegacyUnitPhoto ? "unit_photo" : "property_photo",
      label: photo.isCover
        ? "Foto Sampul"
        : isLegacyUnitPhoto
          ? `Foto Unit ${legacyUnitIndex}`
          : `Galeri ${coverGalleryIndex}`,
      isCover: photo.isCover && !photo.unitListingId,
      isWatermarked: photo.isWatermarked,
      width: photo.width,
      height: photo.height,
    });
  }

  let unitPhotoIndex = 0;
  let floorPlanIndex = 0;
  for (const asset of input.unitAssets) {
    if (asset.kind === "floor_plan") {
      floorPlanIndex += 1;
    } else {
      unitPhotoIndex += 1;
    }
    const defaultLabel =
      asset.kind === "floor_plan"
        ? `Denah ${floorPlanIndex}`
        : `Foto Unit ${unitPhotoIndex}`;
    upsert({
      cloudinaryPublicId: asset.cloudinaryPublicId,
      url: asset.url,
      group: asset.kind,
      assetCategory: asset.kind,
      label: asset.label?.trim() ? asset.label.trim() : defaultLabel,
      isCover: false,
      isWatermarked: asset.isWatermarked,
      width: asset.width,
      height: asset.height,
    });
  }

  const groupOrder: Record<WatermarkAssetGroup, number> = {
    cover_gallery: 1,
    siteplan: 2,
    unit_photo: 3,
    floor_plan: 4,
  };

  return Array.from(byPublicId.values()).sort((a, b) => {
    if (groupOrder[a.group] !== groupOrder[b.group]) {
      return groupOrder[a.group] - groupOrder[b.group];
    }
    if (a.isCover !== b.isCover) {
      return a.isCover ? -1 : 1;
    }
    return a.label.localeCompare(b.label, "id");
  });
}

export function replaceUrlInBrochureConfig(
  config: Record<string, unknown>,
  oldUrls: Iterable<string>,
  newUrl: string,
  oldPublicIds?: Iterable<string>
): { changed: boolean; nextConfig: Record<string, unknown> } {
  const urlSet = new Set(
    Array.from(oldUrls)
      .map((u) => u.trim())
      .filter(Boolean)
  );
  const publicIdSet = new Set(
    Array.from(oldPublicIds ?? [])
      .map((id) => id.trim())
      .filter(Boolean)
  );

  if (urlSet.size === 0 && publicIdSet.size === 0) {
    return { changed: false, nextConfig: config };
  }

  let changed = false;

  const walk = (value: unknown): unknown => {
    if (typeof value === "string") {
      if (urlSet.has(value)) {
        changed = true;
        return newUrl;
      }
      if (publicIdSet.size > 0 && value.startsWith("https://res.cloudinary.com/")) {
        const assetPath = extractCloudinaryAssetPath(value);
        if (assetPath && publicIdSet.has(assetPath)) {
          changed = true;
          return newUrl;
        }
      }
      return value;
    }

    if (Array.isArray(value)) {
      let arrChanged = false;
      const nextArr = value.map((item) => {
        const replaced = walk(item);
        if (replaced !== item) arrChanged = true;
        return replaced;
      });
      return arrChanged ? nextArr : value;
    }

    if (value && typeof value === "object") {
      let objChanged = false;
      const out: Record<string, unknown> = {};
      for (const [key, item] of Object.entries(
        value as Record<string, unknown>
      )) {
        const replaced = walk(item);
        if (replaced !== item) objChanged = true;
        out[key] = replaced;
      }
      return objChanged ? out : value;
    }

    return value;
  };

  const nextConfig = walk(config) as Record<string, unknown>;
  return { changed, nextConfig };
}
