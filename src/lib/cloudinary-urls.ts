function encodePublicId(publicId: string): string {
  return publicId
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function buildTransformedUrl(
  publicIdOrUrl: string,
  transform: string,
  cloudName?: string
): string {
  const trimmed = publicIdOrUrl.trim();
  if (!trimmed) return "";

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    const marker = "/image/upload/";
    const idx = trimmed.indexOf(marker);
    if (idx !== -1 && trimmed.includes("res.cloudinary.com")) {
      const before = trimmed.slice(0, idx + marker.length);
      const after = trimmed.slice(idx + marker.length);
      // Hapus segmen transformasi lama jika sudah ada sebelum v1234/ atau public_id
      const cleanedAfter = after.replace(/^[a-z]_[^/]+\//i, "");
      return `${before}${transform}/${cleanedAfter}`;
    }
    return trimmed;
  }

  const resolvedCloudName =
    cloudName?.trim() || process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME?.trim() || "";
  if (!resolvedCloudName) {
    return trimmed;
  }

  return `https://res.cloudinary.com/${encodeURIComponent(resolvedCloudName)}/image/upload/${transform}/${encodePublicId(trimmed)}`;
}

/**
 * URL thumbnail hemat kuota (lebar 600 px, q_auto, f_auto; target ~150 KB untuk chat AI & daftar kartu).
 */
export function getThumbnailUrl(
  publicIdOrUrl: string,
  cloudName?: string
): string {
  return buildTransformedUrl(publicIdOrUrl, "w_600,q_auto,f_auto", cloudName);
}

/**
 * URL ukuran penuh (lebar 1200 px, q_auto, f_auto untuk detail & kompatibilitas agent AI).
 */
export function getFullUrl(
  publicIdOrUrl: string,
  cloudName?: string
): string {
  return buildTransformedUrl(publicIdOrUrl, "w_1200,q_auto,f_auto", cloudName);
}

/**
 * URL resolusi tinggi bersih (hingga lebar 2048 px tanpa upscale, q_auto:best) untuk halaman detail, galeri, dan brosur cetak.
 */
export function getHighResUrl(
  publicIdOrUrl: string,
  cloudName?: string
): string {
  return buildTransformedUrl(
    publicIdOrUrl,
    "w_2048,c_limit,q_auto:best,f_auto",
    cloudName
  );
}

/**
 * URL resolusi natif penuh tanpa downscale (q_auto:best,f_auto) agar teks kecil pada siteplan & denah tetap tajam saat di-zoom.
 */
export function getOriginalCrispUrl(
  publicIdOrUrl: string,
  cloudName?: string
): string {
  return buildTransformedUrl(
    publicIdOrUrl,
    "q_auto:best,f_auto",
    cloudName
  );
}

/**
 * URL unduhan foto resolusi tinggi tanpa f_auto (menghindari AVIF agar kompatibel
 * dengan Windows Photos, Galeri Android, iOS Photos, dan WhatsApp).
 */
export function getDownloadPhotoUrl(
  publicIdOrUrl: string,
  cloudName?: string
): string {
  return buildTransformedUrl(
    publicIdOrUrl,
    "w_2048,c_limit,q_auto:best",
    cloudName
  );
}

/**
 * URL unduhan siteplan & denah resolusi penuh tanpa f_auto (tanpa downscale & tanpa AVIF).
 */
export function getDownloadCrispUrl(
  publicIdOrUrl: string,
  cloudName?: string
): string {
  return buildTransformedUrl(publicIdOrUrl, "q_auto:best", cloudName);
}

/**
 * URL logo transparan (lebar maksimal 1024 px tanpa konversi ke JPEG) agar kanal alfa PNG/WebP tetap utuh.
 */
export function getLogoAssetUrl(
  publicIdOrUrl: string,
  cloudName?: string
): string {
  return buildTransformedUrl(
    publicIdOrUrl,
    "w_1024,c_limit,q_auto:best",
    cloudName
  );
}

/**
 * URL foto profil kotak (256x256 px) dengan crop otomatis berfokus pada wajah.
 */
export function getAvatarUrl(
  publicIdOrUrl: string,
  cloudName?: string
): string {
  return buildTransformedUrl(
    publicIdOrUrl,
    "w_256,h_256,c_fill,g_face,q_auto,f_auto",
    cloudName
  );
}

