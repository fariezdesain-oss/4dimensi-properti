import { describe, expect, it } from "vitest";
import { hashOwnerFolderSegment } from "@/lib/cloudinary";
import {
  extractOwnedBrochureCloudinaryPublicIds,
  findUnusedBrochureCloudinaryPublicIds,
} from "./cloudinary-assets";

describe("brochure cloudinary-assets helpers", () => {
  const ownerA = "user-alpha";
  const ownerB = "user-beta";
  const hashA = hashOwnerFolderSegment(ownerA);
  const hashB = hashOwnerFolderSegment(ownerB);

  const urlFor = (publicId: string, transform = "") =>
    `https://res.cloudinary.com/demo-cloud/image/upload/${transform}v1700000000/${publicId}.webp`;

  it("extracts owned brochure Cloudinary public IDs from brand, assets, galleryItems, and legacy galleryUrls", () => {
    const logoId = `data-properti/brosur/${hashA}/logo-1`;
    const heroId = `data-properti/brosur/${hashA}/hero-1`;
    const floorplanId = `data-properti/brosur/${hashA}/floorplan-1`;
    const galleryItemId = `data-properti/brosur/${hashA}/gallery-1`;
    const legacyGalleryId = `data-properti/brosur/${hashA}/legacy-1`;
    const otherUserId = `data-properti/brosur/${hashB}/logo-other`;
    const projectGalleryId = "data-properti/foto-1";

    const config = {
      brand: {
        logoUrl: urlFor(logoId, "w_600,q_auto,f_auto/"),
      },
      assets: {
        heroPhotoUrl: urlFor(heroId),
        floorplanUrl: urlFor(floorplanId),
        galleryItems: [
          { url: urlFor(galleryItemId), label: "Tampak Depan" },
          { url: urlFor(logoId), label: "Duplikat Logo" },
          { url: urlFor(otherUserId), label: "Milik User Lain" },
          { url: urlFor(projectGalleryId), label: "Galeri Proyek" },
          { url: "https://example.com/external.png", label: "Eksternal" },
        ],
        galleryUrls: [urlFor(legacyGalleryId), urlFor(heroId)],
      },
    };

    const result = extractOwnedBrochureCloudinaryPublicIds(config, ownerA);
    expect(result).toHaveLength(5);
    expect(new Set(result)).toEqual(
      new Set([logoId, heroId, floorplanId, galleryItemId, legacyGalleryId])
    );
  });

  it("returns empty array for null, invalid, or non-object configs", () => {
    expect(extractOwnedBrochureCloudinaryPublicIds(null, ownerA)).toEqual([]);
    expect(extractOwnedBrochureCloudinaryPublicIds(undefined, ownerA)).toEqual([]);
    expect(extractOwnedBrochureCloudinaryPublicIds("invalid", ownerA)).toEqual([]);
    expect(extractOwnedBrochureCloudinaryPublicIds([], ownerA)).toEqual([]);
    expect(extractOwnedBrochureCloudinaryPublicIds({}, ownerA)).toEqual([]);
  });

  it("finds only candidate public IDs not referenced in remaining brochures of the same owner", () => {
    const sharedLogoId = `data-properti/brosur/${hashA}/shared-logo`;
    const unusedHeroId = `data-properti/brosur/${hashA}/unused-hero`;
    const ownerBAssetId = `data-properti/brosur/${hashB}/owner-b-asset`;
    const ownerBSameNameInA = `data-properti/brosur/${hashA}/shared-only-in-b`;

    const candidatesByOwner = new Map<string, Set<string>>([
      [ownerA, new Set([sharedLogoId, unusedHeroId, ownerBSameNameInA])],
      [ownerB, new Set([ownerBAssetId])],
    ]);

    const remainingBrochures = [
      {
        ownerId: ownerA,
        config: {
          brand: { logoUrl: urlFor(sharedLogoId) },
          assets: { galleryItems: [] },
        },
      },
      {
        ownerId: ownerB,
        config: {
          brand: { logoUrl: urlFor(ownerBSameNameInA) },
          assets: { galleryItems: [] },
        },
      },
    ];

    const unused = findUnusedBrochureCloudinaryPublicIds(
      candidatesByOwner,
      remainingBrochures
    );

    expect(new Set(unused)).toEqual(
      new Set([unusedHeroId, ownerBSameNameInA, ownerBAssetId])
    );
  });
});

