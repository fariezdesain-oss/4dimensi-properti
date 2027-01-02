import { describe, expect, it } from "vitest";
import {
  isNavigableInternalUrl,
  isOverlayBlockingEntrance,
  OVERLAY_EXIT_FADE_MS,
  OVERLAY_HIDE_COALESCE_MS,
  resolveFetchLoadingLabel,
  resolveNavigationLoadingLabel,
  resolveOverlayDisplayPhase,
  shouldTrackFetchForGlobalLoader,
} from "./global-loader";

const ORIGIN = "https://4dimensi.app";

describe("shouldTrackFetchForGlobalLoader", () => {
  it("mengabaikan request GET/HEAD/OPTIONS", () => {
    expect(shouldTrackFetchForGlobalLoader("/api/projects", "GET", undefined, ORIGIN)).toBe(false);
    expect(shouldTrackFetchForGlobalLoader("/api/projects", "HEAD", undefined, ORIGIN)).toBe(false);
    expect(shouldTrackFetchForGlobalLoader("/api/projects", "OPTIONS", undefined, ORIGIN)).toBe(false);
  });

  it("mengecualikan seluruh endpoint upload foto, sampul, siteplan, denah, unit-assets, watermark, dan Cloudinary", () => {
    expect(
      shouldTrackFetchForGlobalLoader("https://api.cloudinary.com/v1_1/demo/image/upload", "POST", undefined, ORIGIN)
    ).toBe(false);
    expect(shouldTrackFetchForGlobalLoader("/api/upload-sign", "POST", undefined, ORIGIN)).toBe(false);
    expect(shouldTrackFetchForGlobalLoader("/api/uploads/discard", "POST", undefined, ORIGIN)).toBe(false);
    expect(shouldTrackFetchForGlobalLoader("/api/photos", "POST", undefined, ORIGIN)).toBe(false);
    expect(shouldTrackFetchForGlobalLoader("/api/photos/abc-123", "DELETE", undefined, ORIGIN)).toBe(false);
    expect(
      shouldTrackFetchForGlobalLoader("/api/projects/proj-1/unit-assets", "POST", undefined, ORIGIN)
    ).toBe(false);
    expect(
      shouldTrackFetchForGlobalLoader("/api/projects/proj-1/unit-assets/asset-1", "DELETE", undefined, ORIGIN)
    ).toBe(false);
    expect(
      shouldTrackFetchForGlobalLoader("/api/projects/proj-1/watermark-assets", "POST", undefined, ORIGIN)
    ).toBe(false);
    expect(
      shouldTrackFetchForGlobalLoader("/api/settings/watermark/logo", "POST", undefined, ORIGIN)
    ).toBe(false);
  });

  it("mengecualikan request background senyap dan header x-skip-global-loader", () => {
    expect(shouldTrackFetchForGlobalLoader("/api/public/visit", "POST", undefined, ORIGIN)).toBe(false);
    expect(
      shouldTrackFetchForGlobalLoader("/api/public/project/abc/maps-request", "POST", undefined, ORIGIN)
    ).toBe(false);
    expect(shouldTrackFetchForGlobalLoader("/api/notifications/read", "POST", undefined, ORIGIN)).toBe(false);
    expect(shouldTrackFetchForGlobalLoader("/api/push/subscribe", "POST", undefined, ORIGIN)).toBe(false);
    expect(
      shouldTrackFetchForGlobalLoader("/api/projects", "POST", { "x-skip-global-loader": "1" }, ORIGIN)
    ).toBe(false);
  });

  it("melacak mutasi API non-upload same-origin", () => {
    expect(shouldTrackFetchForGlobalLoader("/api/projects", "POST", undefined, ORIGIN)).toBe(true);
    expect(shouldTrackFetchForGlobalLoader("/api/projects/p1", "PATCH", undefined, ORIGIN)).toBe(true);
    expect(shouldTrackFetchForGlobalLoader("/api/projects/p1/units", "POST", undefined, ORIGIN)).toBe(true);
    expect(shouldTrackFetchForGlobalLoader("/api/units/u1/sold", "POST", undefined, ORIGIN)).toBe(true);
    expect(shouldTrackFetchForGlobalLoader("/api/export/google-sheet", "POST", undefined, ORIGIN)).toBe(true);
    expect(shouldTrackFetchForGlobalLoader("/api/developers/d1", "DELETE", undefined, ORIGIN)).toBe(true);
    expect(shouldTrackFetchForGlobalLoader("/api/projects/p1/brochure", "PUT", undefined, ORIGIN)).toBe(true);
  });
});

describe("loading labels", () => {
  it("memetakan label fetch dan navigasi dengan tepat", () => {
    expect(resolveFetchLoadingLabel("/api/export/google-sheet", "POST")).toBe(
      "Mengekspor ke Google Sheet..."
    );
    expect(resolveFetchLoadingLabel("/api/units/u1/sold", "POST")).toBe(
      "Memperbarui status unit..."
    );
    expect(resolveFetchLoadingLabel("/api/projects/p1", "DELETE")).toBe(
      "Menghapus properti..."
    );
    expect(resolveNavigationLoadingLabel("/brosur/b1")).toBe(
      "Menyiapkan brosur..."
    );
    expect(resolveNavigationLoadingLabel("/katalog/k1/perumahan/p1")).toBe(
      "Membuka detail properti..."
    );
    expect(resolveNavigationLoadingLabel("/katalog/k1")).toBe(
      "Membuka katalog properti..."
    );
    expect(resolveNavigationLoadingLabel("/perumahan/p1/unit")).toBe(
      "Membuka daftar unit..."
    );
    expect(resolveNavigationLoadingLabel("/perumahan/p1/foto")).toBe(
      "Membuka galeri foto..."
    );
  });
});

describe("isNavigableInternalUrl", () => {
  it("memfilter tautan internal yang valid dan menolak tautan eksternal/hash/baru", () => {
    const current = "https://4dimensi.app/";
    expect(isNavigableInternalUrl("/perumahan/123", current, { button: 0 })).toEqual({
      navigable: true,
      targetPathname: "/perumahan/123",
    });
    expect(isNavigableInternalUrl("/katalog/abc", current, { button: 0 })).toEqual({
      navigable: true,
      targetPathname: "/katalog/abc",
    });
    expect(isNavigableInternalUrl("#daftar-unit", current, { button: 0 }).navigable).toBe(false);
    expect(isNavigableInternalUrl("https://wa.me/62812", current, { button: 0 }).navigable).toBe(false);
    expect(isNavigableInternalUrl("/perumahan/123", current, { target: "_blank", button: 0 }).navigable).toBe(false);
    expect(isNavigableInternalUrl("/perumahan/123", current, { metaKey: true, button: 0 }).navigable).toBe(false);
    expect(isNavigableInternalUrl("/perumahan/123", current, { hasNoLoader: true, button: 0 }).navigable).toBe(false);
    expect(isNavigableInternalUrl("/", current, { button: 0 }).navigable).toBe(false);
  });
});

describe("overlay lifecycle & entrance sync", () => {
  it("menampilkan overlay seketika, menahan celah hand-off, dan pulih mulus saat fade-out", () => {
    expect(OVERLAY_HIDE_COALESCE_MS).toBeGreaterThan(0);
    expect(OVERLAY_EXIT_FADE_MS).toBeGreaterThan(0);
    expect(resolveOverlayDisplayPhase(true, "idle")).toBe("open");
    expect(resolveOverlayDisplayPhase(false, "coalescing")).toBe("open");
    expect(resolveOverlayDisplayPhase(false, "closing")).toBe("closing");
    expect(resolveOverlayDisplayPhase(true, "closing")).toBe("open");
    expect(resolveOverlayDisplayPhase(false, "idle")).toBe("hidden");
  });

  it("hanya menahan animasi entrance saat fase open dan langsung melepas saat closing/hidden", () => {
    expect(isOverlayBlockingEntrance("open")).toBe(true);
    expect(isOverlayBlockingEntrance("closing")).toBe(false);
    expect(isOverlayBlockingEntrance("hidden")).toBe(false);
  });
});
