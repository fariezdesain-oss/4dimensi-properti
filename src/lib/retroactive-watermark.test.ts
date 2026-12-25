import { describe, expect, it } from "vitest";
import {
  collectProjectWatermarkAssets,
  extractCloudinaryAssetPath,
  replaceUrlInBrochureConfig,
} from "./retroactive-watermark";

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";

describe("retroactive-watermark helpers", () => {
  it("menggabungkan aset duplikat lintas photos & unit_assets serta mempertahankan prioritas lossless", () => {
    const sharedId = "data-properti/projects/shared-plan";
    const sharedUrl = `https://res.cloudinary.com/demo/image/upload/v1/${sharedId}.png`;

    const assets = collectProjectWatermarkAssets({
      projectId: PROJECT_ID,
      siteplanUrl: `https://res.cloudinary.com/demo/image/upload/v1/data-properti/siteplans/sp1.png`,
      siteplanPublicId: "data-properti/siteplans/sp1",
      siteplanWatermarked: true,
      projectPhotos: [
        {
          url: "https://res.cloudinary.com/demo/image/upload/v1/data-properti/cover.webp",
          cloudinaryPublicId: "data-properti/cover",
          isCover: true,
          isWatermarked: false,
          unitListingId: null,
          width: 1600,
          height: 1000,
        },
        {
          url: sharedUrl,
          cloudinaryPublicId: sharedId,
          isCover: false,
          isWatermarked: false,
          unitListingId: null,
          width: 1200,
          height: 900,
        },
      ],
      unitAssets: [
        {
          kind: "floor_plan",
          url: sharedUrl,
          cloudinaryPublicId: sharedId,
          label: "Denah Tipe 36",
          isWatermarked: true,
          width: 1200,
          height: 900,
        },
        {
          kind: "unit_photo",
          url: "https://res.cloudinary.com/demo/image/upload/v1/data-properti/unit1.webp",
          cloudinaryPublicId: "data-properti/unit1",
          label: "Tampak Depan",
          isWatermarked: false,
          width: null,
          height: null,
        },
      ],
    });

    expect(assets).toHaveLength(4);

    const shared = assets.find((a) => a.cloudinaryPublicId === sharedId);
    expect(shared).toBeDefined();
    expect(shared?.group).toBe("floor_plan");
    expect(shared?.assetCategory).toBe("floor_plan");
    expect(shared?.isWatermarked).toBe(true);
    expect(shared?.targetFolder).toBe(
      `data-properti/projects/${PROJECT_ID}/unit-assets`
    );
    expect(shared?.sources).toContain("cover_gallery");
    expect(shared?.sources).toContain("floor_plan");

    const siteplan = assets.find(
      (a) => a.cloudinaryPublicId === "data-properti/siteplans/sp1"
    );
    expect(siteplan?.targetFolder).toBe("data-properti/siteplans");
    expect(siteplan?.assetCategory).toBe("siteplan");
  });

  it("tetap mendeteksi siteplan lama saat siteplanPublicId kosong melalui URL Cloudinary", () => {
    const assets = collectProjectWatermarkAssets({
      projectId: PROJECT_ID,
      siteplanUrl:
        "https://res.cloudinary.com/demo/image/upload/v1700/data-properti/siteplans/legacy-sp.png",
      siteplanPublicId: null,
      siteplanWatermarked: false,
      projectPhotos: [],
      unitAssets: [],
    });

    expect(assets).toHaveLength(1);
    expect(assets[0]?.cloudinaryPublicId).toBe(
      "data-properti/siteplans/legacy-sp"
    );
    expect(assets[0]?.group).toBe("siteplan");
    expect(assets[0]?.assetCategory).toBe("siteplan");
  });

  it("mengekstrak canonical path Cloudinary tanpa transformasi atau versi", () => {
    expect(
      extractCloudinaryAssetPath(
        "https://res.cloudinary.com/demo/image/upload/w_800,q_auto,f_auto/v170000/data-properti/covers/abc.webp"
      )
    ).toBe("data-properti/covers/abc");
    expect(extractCloudinaryAssetPath("https://example.com/a.jpg")).toBeNull();
  });

  it("mengganti URL lama dan varian transformasi Cloudinary di konfigurasi brosur", () => {
    const oldId = "data-properti/covers/lama";
    const oldUrl = `https://res.cloudinary.com/demo/image/upload/v1/${oldId}.jpg`;
    const oldTransformed = `https://res.cloudinary.com/demo/image/upload/w_1200,q_auto/v1/${oldId}.jpg`;
    const newUrl =
      "https://res.cloudinary.com/demo/image/upload/v2/data-properti/covers/baru.webp";

    const unchanged = replaceUrlInBrochureConfig(
      { assets: { heroPhotoUrl: "https://res.cloudinary.com/demo/image/upload/v1/other.jpg" } },
      [oldUrl],
      newUrl,
      [oldId]
    );
    expect(unchanged.changed).toBe(false);

    const updated = replaceUrlInBrochureConfig(
      {
        assets: {
          heroPhotoUrl: oldUrl,
          gallery: [
            { url: oldTransformed, label: "Foto 1" },
            { url: "https://res.cloudinary.com/demo/image/upload/v1/keep.jpg", label: "Foto 2" },
          ],
        },
      },
      [oldUrl],
      newUrl,
      [oldId]
    );
    expect(updated.changed).toBe(true);
    expect((updated.nextConfig.assets as { heroPhotoUrl: string }).heroPhotoUrl).toBe(newUrl);
    expect(
      (updated.nextConfig.assets as { gallery: Array<{ url: string }> }).gallery[0]?.url
    ).toBe(newUrl);
    expect(
      (updated.nextConfig.assets as { gallery: Array<{ url: string }> }).gallery[1]?.url
    ).toBe("https://res.cloudinary.com/demo/image/upload/v1/keep.jpg");
  });
});
