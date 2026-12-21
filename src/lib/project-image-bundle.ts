import {
  getDownloadCrispUrl,
  getDownloadPhotoUrl,
} from "@/lib/cloudinary-urls";
import { extractCanonicalPhotoKey } from "@/lib/unit-assets";

export type ProjectImageCategory =
  | "siteplan"
  | "project_photo"
  | "unit_photo"
  | "floor_plan";

export interface ProjectImageCandidate {
  category: ProjectImageCategory;
  url: string;
  cloudinaryPublicId?: string | null;
  label?: string | null;
  isCover?: boolean;
}

export interface ProjectImageBundleInput {
  siteplanUrl: string | null;
  siteplanPublicId?: string | null;
  projectPhotos: Array<{
    url: string;
    cloudinaryPublicId?: string | null;
    isCover?: boolean;
    unitListingId?: string | null;
  }>;
  unitAssets: Array<{
    kind: "unit_photo" | "floor_plan";
    url: string;
    cloudinaryPublicId?: string | null;
    label?: string | null;
  }>;
}

export interface FlatImageFilenameOptions {
  projectSlug: string;
  category: ProjectImageCategory;
  sequence: number;
  label?: string | null;
  isCover?: boolean;
  ext: string;
  usedNames: Set<string>;
}

const VALID_IMAGE_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp", "avif", "gif"]);

export function slugifyFilenameSegment(
  value: string | null | undefined,
  fallback: string
): string {
  const cleaned = (value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");

  return cleaned || fallback;
}

function isPrivateOrLocalHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local")
  ) {
    return true;
  }

  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }

  if (host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80:")) {
    return true;
  }

  return false;
}

export function isAllowedImageDownloadUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return false;
    if (isPrivateOrLocalHost(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

export function resolveImageExtension(
  contentType: string | null,
  url: string
): string {
  const normalizedType = (contentType ?? "").split(";", 1)[0].trim().toLowerCase();
  switch (normalizedType) {
    case "image/jpeg":
    case "image/jpg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/avif":
      return "avif";
    case "image/gif":
      return "gif";
    default:
      break;
  }

  try {
    const pathname = new URL(url).pathname;
    const match = pathname.match(/\.([a-z0-9]{3,4})$/i);
    if (match && match[1]) {
      const ext = match[1].toLowerCase();
      if (VALID_IMAGE_EXTENSIONS.has(ext)) {
        return ext === "jpeg" ? "jpg" : ext;
      }
    }
  } catch {
    // fallback below
  }

  return "jpg";
}

function normalizePublicId(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

export function collectUniqueProjectImageCandidates(
  input: ProjectImageBundleInput
): {
  candidates: ProjectImageCandidate[];
  skippedUrlDuplicates: number;
} {
  const rawCandidates: ProjectImageCandidate[] = [];

  if (input.siteplanUrl?.trim()) {
    rawCandidates.push({
      category: "siteplan",
      url: getDownloadCrispUrl(input.siteplanUrl),
      cloudinaryPublicId: input.siteplanPublicId ?? null,
      label: "siteplan",
    });
  }

  const sortedPhotos = [...input.projectPhotos].sort((a, b) => {
    const coverDiff = Number(Boolean(b.isCover)) - Number(Boolean(a.isCover));
    if (coverDiff !== 0) return coverDiff;
    return Number(Boolean(a.unitListingId)) - Number(Boolean(b.unitListingId));
  });

  for (const photo of sortedPhotos) {
    if (!photo.url?.trim()) continue;
    rawCandidates.push({
      category: photo.unitListingId ? "unit_photo" : "project_photo",
      url: getDownloadPhotoUrl(photo.url),
      cloudinaryPublicId: photo.cloudinaryPublicId ?? null,
      label: photo.isCover
        ? "cover"
        : photo.unitListingId
          ? "foto-unit"
          : "foto-perumahan",
      isCover: Boolean(photo.isCover),
    });
  }

  for (const asset of input.unitAssets) {
    if (asset.kind !== "unit_photo" || !asset.url?.trim()) continue;
    rawCandidates.push({
      category: "unit_photo",
      url: getDownloadPhotoUrl(asset.url),
      cloudinaryPublicId: asset.cloudinaryPublicId ?? null,
      label: asset.label ?? "foto-unit",
    });
  }

  for (const asset of input.unitAssets) {
    if (asset.kind !== "floor_plan" || !asset.url?.trim()) continue;
    rawCandidates.push({
      category: "floor_plan",
      url: getDownloadCrispUrl(asset.url),
      cloudinaryPublicId: asset.cloudinaryPublicId ?? null,
      label: asset.label ?? "denah",
    });
  }

  const candidates: ProjectImageCandidate[] = [];
  const seenPublicIds = new Set<string>();
  const seenCanonicalUrls = new Set<string>();
  let skippedUrlDuplicates = 0;

  for (const candidate of rawCandidates) {
    if (!isAllowedImageDownloadUrl(candidate.url)) {
      continue;
    }

    const publicIdKey = normalizePublicId(candidate.cloudinaryPublicId);
    const urlKey = extractCanonicalPhotoKey(candidate.url);

    if (
      (publicIdKey && seenPublicIds.has(publicIdKey)) ||
      (urlKey && seenCanonicalUrls.has(urlKey))
    ) {
      skippedUrlDuplicates += 1;
      continue;
    }

    if (publicIdKey) seenPublicIds.add(publicIdKey);
    if (urlKey) seenCanonicalUrls.add(urlKey);
    candidates.push(candidate);
  }

  return { candidates, skippedUrlDuplicates };
}

/**
 * Computes a binary fingerprint safe for both browsers and Node.js.
 * Uses Web Crypto SHA-256 when available, with a deterministic dual-FNV-1a fallback
 * for non-HTTPS local LAN environments where crypto.subtle is unavailable.
 */
export async function hashImageBytes(bytes: Uint8Array): Promise<string> {
  if (globalThis.crypto?.subtle?.digest) {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const digest = await globalThis.crypto.subtle.digest("SHA-256", copy);
    const digestBytes = new Uint8Array(digest);
    let hex = "";
    for (let i = 0; i < digestBytes.length; i += 1) {
      hex += digestBytes[i].toString(16).padStart(2, "0");
    }
    return hex;
  }

  let h1 = 0x811c9dc5 >>> 0;
  let h2 = 0x01000193 >>> 0;
  for (let i = 0; i < bytes.length; i += 1) {
    h1 ^= bytes[i];
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= bytes[bytes.length - 1 - i];
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `fnv:${bytes.byteLength}:${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}

export function buildFlatImageFilename(options: FlatImageFilenameOptions): string {
  const safeProject = slugifyFilenameSegment(options.projectSlug, "perumahan");
  const safeExt = options.ext.replace(/^\.+/, "").toLowerCase() || "jpg";
  const seq = String(options.sequence).padStart(2, "0");

  let baseName: string;
  if (options.category === "siteplan") {
    baseName =
      options.sequence === 1
        ? `${safeProject}-siteplan`
        : `${safeProject}-siteplan-${seq}`;
  } else if (options.category === "project_photo") {
    baseName = `${safeProject}-foto-${seq}${options.isCover ? "-cover" : ""}`;
  } else if (options.category === "unit_photo") {
    const labelSlug = slugifyFilenameSegment(options.label, "");
    baseName =
      labelSlug && labelSlug !== "foto-unit"
        ? `${safeProject}-unit-${seq}-${labelSlug}`
        : `${safeProject}-unit-${seq}`;
  } else {
    const labelSlug = slugifyFilenameSegment(options.label, "");
    baseName =
      labelSlug && labelSlug !== "denah"
        ? `${safeProject}-denah-${seq}-${labelSlug}`
        : `${safeProject}-denah-${seq}`;
  }

  let finalName = `${baseName}.${safeExt}`;
  let collisionIdx = 2;
  while (options.usedNames.has(finalName)) {
    finalName = `${baseName}-${collisionIdx}.${safeExt}`;
    collisionIdx += 1;
  }
  options.usedNames.add(finalName);

  return finalName;
}

export function isMobileOrPwaDownloadContext(win?: Window): boolean {
  const target =
    win ?? (typeof window === "undefined" ? undefined : window);
  if (!target) {
    return false;
  }

  const navStandalone = (
    target.navigator as (Navigator & { standalone?: boolean }) | undefined
  )?.standalone;
  if (navStandalone === true) {
    return true;
  }

  if (typeof target.matchMedia !== "function") {
    return false;
  }

  return (
    target.matchMedia("(display-mode: standalone)").matches ||
    target.matchMedia("(pointer: coarse)").matches ||
    target.matchMedia("(max-width: 767px)").matches
  );
}

export function canNativeShareFiles(files: File[], nav?: Navigator): boolean {
  const targetNav =
    nav ?? (typeof navigator === "undefined" ? undefined : navigator);
  if (!targetNav || files.length === 0) {
    return false;
  }
  if (
    typeof targetNav.share !== "function" ||
    typeof targetNav.canShare !== "function"
  ) {
    return false;
  }

  try {
    return targetNav.canShare({ files });
  } catch {
    return false;
  }
}

export function triggerBrowserFileDownload(blob: Blob, filename: string): void {
  const downloadUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = downloadUrl;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();

  window.setTimeout(() => {
    link.remove();
  }, 1_000);
  window.setTimeout(() => {
    URL.revokeObjectURL(downloadUrl);
  }, 60_000);
}
