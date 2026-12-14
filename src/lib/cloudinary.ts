import crypto from "node:crypto";
export { getFullUrl, getHighResUrl, getThumbnailUrl } from "./cloudinary-urls";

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

export function createSignedUploadPayload(folder = "data-properti") {
  const config = getCloudinaryServerConfig();
  if (!config) {
    return null;
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const signature = signCloudinaryParams({ folder, timestamp }, config.apiSecret);

  return {
    cloudName: config.cloudName,
    apiKey: config.apiKey,
    timestamp,
    folder,
    signature,
  };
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

