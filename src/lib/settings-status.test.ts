import { describe, expect, it } from "vitest";
import {
  resolveGoogleSheetBadge,
  resolveMcpCardPresentation,
  resolveWatermarkBadge,
} from "./settings-status";

describe("settings-status presentation helpers", () => {
  describe("resolveMcpCardPresentation", () => {
    it("returns loading state without showing Belum Dibuat", () => {
      expect(
        resolveMcpCardPresentation({ status: "loading", slug: null })
      ).toEqual({
        badgeText: "Memuat...",
        badgeClassName: "bento-badge bento-badge--ink",
        description: "Memeriksa status jalur MCP pribadi Anda...",
      });
    });

    it("returns active state with endpoint slug", () => {
      expect(
        resolveMcpCardPresentation({ status: "active", slug: "prazo-9adaf7" })
      ).toEqual({
        badgeText: "Aktif",
        badgeClassName: "bento-badge bento-badge--ok",
        description:
          "Endpoint pribadi /api/mcp/prazo-9adaf7 aktif dan membaca katalog tim secara real-time.",
      });
    });

    it("returns inactive state when server confirms no active connection", () => {
      expect(
        resolveMcpCardPresentation({ status: "inactive", slug: null })
      ).toEqual({
        badgeText: "Belum Dibuat",
        badgeClassName: "bento-badge bento-badge--ink",
        description:
          "Buat URL endpoint unik beserta API key pribadi untuk dihubungkan ke agent AI atau bot WhatsApp Anda.",
      });
    });

    it("returns error state instead of Belum Dibuat when lookup fails", () => {
      expect(
        resolveMcpCardPresentation({ status: "error", slug: null })
      ).toEqual({
        badgeText: "Gagal Memuat",
        badgeClassName: "bento-badge bento-badge--warn",
        description:
          "Tidak dapat memeriksa status jalur MCP saat ini. Muat ulang halaman atau buka menu Kelola URL & API Key MCP.",
      });
    });

    it("safely falls back to inactive if status is active but slug is null", () => {
      expect(
        resolveMcpCardPresentation({ status: "active", slug: null })
      ).toEqual({
        badgeText: "Belum Dibuat",
        badgeClassName: "bento-badge bento-badge--ink",
        description:
          "Buat URL endpoint unik beserta API key pribadi untuk dihubungkan ke agent AI atau bot WhatsApp Anda.",
      });
    });
  });

  describe("resolveGoogleSheetBadge", () => {
    it("shows neutral Memuat... badge while loading", () => {
      expect(
        resolveGoogleSheetBadge({
          loading: true,
          sheetServiceReady: false,
          googleSheetId: null,
          googleSheetConfigured: false,
        })
      ).toEqual({
        label: "Memuat...",
        className: "bento-badge shrink-0",
      });
    });

    it("warns when server env is missing after loading completes", () => {
      expect(
        resolveGoogleSheetBadge({
          loading: false,
          sheetServiceReady: false,
          googleSheetId: null,
          googleSheetConfigured: false,
        })
      ).toEqual({
        label: "Env Server Belum Diisi",
        className: "bento-badge shrink-0 bento-badge--warn",
      });
    });

    it("shows Sheet Akun Aktif when user linked their own sheet", () => {
      expect(
        resolveGoogleSheetBadge({
          loading: false,
          sheetServiceReady: true,
          googleSheetId: "abc",
          googleSheetConfigured: true,
        })
      ).toEqual({
        label: "Sheet Akun Aktif",
        className: "bento-badge shrink-0 bento-badge--ok",
      });
    });

    it("shows Siap Ekspor (Default) when default sheet is configured", () => {
      expect(
        resolveGoogleSheetBadge({
          loading: false,
          sheetServiceReady: true,
          googleSheetId: null,
          googleSheetConfigured: true,
        })
      ).toEqual({
        label: "Siap Ekspor (Default)",
        className: "bento-badge shrink-0 bento-badge--ok",
      });
    });

    it("shows Sheet Belum Diatur when service is ready without a sheet", () => {
      expect(
        resolveGoogleSheetBadge({
          loading: false,
          sheetServiceReady: true,
          googleSheetId: null,
          googleSheetConfigured: false,
        })
      ).toEqual({
        label: "Sheet Belum Diatur",
        className: "bento-badge shrink-0 bento-badge--warn",
      });
    });
  });

  describe("resolveWatermarkBadge", () => {
    it("shows neutral Memuat... badge while loading", () => {
      expect(
        resolveWatermarkBadge({ loading: true, summary: null })
      ).toEqual({
        label: "Memuat...",
        className: "bento-badge shrink-0",
      });
    });

    it("shows Aktif (Mode Tiling) when enabled with tiling mode", () => {
      expect(
        resolveWatermarkBadge({
          loading: false,
          summary: { enabled: true, mode: "tiling" },
        })
      ).toEqual({
        label: "Aktif (Mode Tiling)",
        className: "bento-badge shrink-0 bento-badge--ok",
      });
    });

    it("shows Aktif (Mode Single) when enabled with single mode", () => {
      expect(
        resolveWatermarkBadge({
          loading: false,
          summary: { enabled: true, mode: "single" },
        })
      ).toEqual({
        label: "Aktif (Mode Single)",
        className: "bento-badge shrink-0 bento-badge--ok",
      });
    });

    it("shows Nonaktif with warning badge when disabled", () => {
      expect(
        resolveWatermarkBadge({
          loading: false,
          summary: { enabled: false, mode: "single" },
        })
      ).toEqual({
        label: "Nonaktif",
        className: "bento-badge shrink-0 bento-badge--warn",
      });
    });
  });
});

