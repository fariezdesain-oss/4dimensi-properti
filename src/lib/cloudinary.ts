import crypto from "node:crypto";
export {
  getFullUrl,
  getHighResUrl,
  getOriginalCrispUrl,
  getThumbnailUrl,
} from "./cloudinary-urls";

export interface CloudinaryServerConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export function getCloudinaryServerConfig(): CloudinaryServerConfig | null {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

  if (!cloudName || !apiKey || !apiSecret) {
    return null;
  }

  return { cloudName, apiKey, apiSecret };
}

/**
 * Menghasilkan tanda tangan SHA-1 resmi Cloudinary dari parameter yang diurutkan alfabetis.
 */
export function signCloudinaryParams(
  params: Record<string, string | number | undefined | null>,
  apiSecret: string
): string {
  const serialized = Object.entries(params)
    .filter(
      ([key, value]) =>
        key !== "file" &&
        key !== "cloud_name" &&
        key !== "resource_type" &&
        key !== "api_key" &&
        value !== undefined &&
        value !== null &&
        String(value).trim() !== ""
    )
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("&");

  return crypto
    .createHash("sha1")
    .update(`${serialized}${apiSecret}`)
    .digest("hex");
}

export const ALLOWED_UPLOAD_FORMATS = "jpg,jpeg,png,webp,avif";

const PRIVATE_PROJECT_ASSET_PREFIXES = [
  "data-properti/profil/",
  "data-properti/brosur/",
  "data-properti/watermark/",
] as const;

const SAFE_PUBLIC_ID_RE = /^[a-zA-Z0-9/_-]+$/;

export function createSignedUploadPayload(folder = "data-properti") {
  const config = getCloudinaryServerConfig();
  if (!config) {
    return null;
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const signature = signCloudinaryParams(
    { allowed_formats: ALLOWED_UPLOAD_FORMATS, folder, timestamp },
    config.apiSecret
  );

  return {
    cloudName: config.cloudName,
    apiKey: config.apiKey,
    timestamp,
    folder,
    allowedFormats: ALLOWED_UPLOAD_FORMATS,
    signature,
  };
}

export function isOwnedCloudinaryUrl(rawUrl: string | null | undefined): boolean {
  const trimmed = (rawUrl ?? "").trim();
  if (!trimmed) return false;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== "https:" || parsed.hostname !== "res.cloudinary.com") {
    return false;
  }
  if (parsed.username || parsed.password) return false;

  const configuredCloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  if (configuredCloudName) {
    const expectedPrefix = `/${encodeURIComponent(configuredCloudName)}/image/upload/`;
    const rawPrefix = `/${configuredCloudName}/image/upload/`;
    return (
      parsed.pathname.startsWith(expectedPrefix) ||
      parsed.pathname.startsWith(rawPrefix)
    );
  }

  return parsed.pathname.includes("/image/upload/");
}

export function isSafeProjectAssetPublicId(
  publicId: string | null | undefined
): boolean {
  const trimmed = (publicId ?? "").trim();
  if (
    !trimmed ||
    trimmed.length <= "data-properti/".length ||
    trimmed.length > 300 ||
    !trimmed.startsWith("data-properti/") ||
    trimmed.includes("..") ||
    !SAFE_PUBLIC_ID_RE.test(trimmed)
  ) {
    return false;
  }

  return !PRIVATE_PROJECT_ASSET_PREFIXES.some((prefix) =>
    trimmed.startsWith(prefix)
  );
}

export function hashOwnerFolderSegment(userId: string): string {
  return crypto.createHash("sha256").update(userId).digest("hex").slice(0, 12);
}

export function getUserWatermarkCloudinaryFolder(userId: string): string {
  return `data-properti/watermark/${hashOwnerFolderSegment(userId)}`;
}

export function extractOwnedCloudinaryPublicId(
  url: string | null | undefined,
  expectedFolderPrefix: string
): string | null {
  const trimmed = (url ?? "").trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" || parsed.hostname !== "res.cloudinary.com") {
    return null;
  }
  if (parsed.username || parsed.password) return null;

  const configuredCloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  if (configuredCloudName) {
    const expectedPrefix = `/${encodeURIComponent(configuredCloudName)}/image/upload/`;
    const rawPrefix = `/${configuredCloudName}/image/upload/`;
    if (
      !parsed.pathname.startsWith(expectedPrefix) &&
      !parsed.pathname.startsWith(rawPrefix)
    ) {
      return null;
    }
  }

  const marker = "/image/upload/";
  const idx = parsed.pathname.indexOf(marker);
  if (idx === -1) return null;

  let rest = parsed.pathname.slice(idx + marker.length);
  // Hapus segmen transformasi Cloudinary (mis. w_256,h_256,c_fill,g_face,q_auto,f_auto/)
  while (/^[a-z]{1,3}_[^/]+\//i.test(rest)) {
    rest = rest.replace(/^[a-z]{1,3}_[^/]+\//i, "");
  }
  // Hapus segmen versi opsional (mis. v1700000000/)
  rest = rest.replace(/^v\d+\//, "");
  // Hapus ekstensi file
  rest = rest.replace(/\.[^/.]+$/, "");

  const decoded = rest
    .split("/")
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    })
    .join("/");

  const normalizedPrefix = expectedFolderPrefix.endsWith("/")
    ? expectedFolderPrefix
    : `${expectedFolderPrefix}/`;
  if (!decoded.startsWith(normalizedPrefix) || decoded.length <= normalizedPrefix.length) {
    return null;
  }

  return decoded;
}

export async function deleteCloudinaryAsset(publicId: string): Promise<boolean> {
  const config = getCloudinaryServerConfig();
  if (!config || !publicId || publicId.startsWith("draft-")) {
    return false;
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const signature = signCloudinaryParams(
    { public_id: publicId, timestamp },
    config.apiSecret
  );

  const form = new URLSearchParams();
  form.set("public_id", publicId);
  form.set("timestamp", String(timestamp));
  form.set("api_key", config.apiKey);
  form.set("signature", signature);

  try {
    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudName)}/image/destroy`,
      {
        method: "POST",
        body: form,
      }
    );
    return res.ok;
  } catch {
    return false;
  }
}

