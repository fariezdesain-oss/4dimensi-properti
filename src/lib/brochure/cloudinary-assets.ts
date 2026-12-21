import {
  extractOwnedCloudinaryPublicId,
  hashOwnerFolderSegment,
} from "@/lib/cloudinary";

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

/**
 * Mengekstrak public_id Cloudinary milik user tertentu dari folder brosur
 * (`data-properti/brosur/<hash>/`) yang direferensikan di konfigurasi brosur.
 */
export function extractOwnedBrochureCloudinaryPublicIds(
  config: unknown,
  ownerId: string
): string[] {
  const root = asRecord(config);
  if (!root || !ownerId) {
    return [];
  }

  const ownedPrefix = `data-properti/brosur/${hashOwnerFolderSegment(ownerId)}/`;
  const found = new Set<string>();

  const collect = (value: unknown) => {
    if (typeof value !== "string") return;
    const publicId = extractOwnedCloudinaryPublicId(value, ownedPrefix);
    if (publicId) {
      found.add(publicId);
    }
  };

  const brand = asRecord(root.brand);
  if (brand) {
    collect(brand.logoUrl);
  }

  const assets = asRecord(root.assets);
  if (assets) {
    collect(assets.heroPhotoUrl);
    collect(assets.floorplanUrl);

    if (Array.isArray(assets.galleryItems)) {
      for (const item of assets.galleryItems) {
        const record = asRecord(item);
        if (record) {
          collect(record.url);
        }
      }
    }

    if (Array.isArray(assets.galleryUrls)) {
      for (const url of assets.galleryUrls) {
        collect(url);
      }
    }
  }

  return Array.from(found);
}

/**
 * Mengembalikan daftar public_id brosur kandidat yang sudah tidak lagi
 * direferensikan pada satu pun brosur tersisa milik owner yang sama.
 */
export function findUnusedBrochureCloudinaryPublicIds(
  candidatesByOwner: Map<string, Set<string>>,
  remainingBrochures: Array<{ ownerId: string; config: unknown }>
): string[] {
  const stillReferencedByOwner = new Map<string, Set<string>>();

  for (const row of remainingBrochures) {
    if (!candidatesByOwner.has(row.ownerId)) continue;
    const referenced = extractOwnedBrochureCloudinaryPublicIds(
      row.config,
      row.ownerId
    );
    if (referenced.length === 0) continue;

    let set = stillReferencedByOwner.get(row.ownerId);
    if (!set) {
      set = new Set<string>();
      stillReferencedByOwner.set(row.ownerId, set);
    }
    for (const publicId of referenced) {
      set.add(publicId);
    }
  }

  const unused = new Set<string>();
  for (const [ownerId, candidates] of candidatesByOwner) {
    const referenced = stillReferencedByOwner.get(ownerId);
    for (const publicId of candidates) {
      if (!referenced?.has(publicId)) {
        unused.add(publicId);
      }
    }
  }

  return Array.from(unused);
}

