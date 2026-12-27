export type McpCardStatus = "loading" | "active" | "inactive" | "error";

export interface McpCardPresentation {
  badgeText: string;
  badgeClassName: string;
  description: string;
}

export interface SettingsBadgePresentation {
  label: string;
  className: string;
}

const MCP_INACTIVE_PRESENTATION: McpCardPresentation = {
  badgeText: "Belum Dibuat",
  badgeClassName: "bento-badge bento-badge--ink",
  description:
    "Buat URL endpoint unik beserta API key pribadi untuk dihubungkan ke agent AI atau bot WhatsApp Anda.",
};

export function resolveMcpCardPresentation({
  status,
  slug,
}: {
  status: McpCardStatus;
  slug: string | null;
}): McpCardPresentation {
  if (status === "loading") {
    return {
      badgeText: "Memuat...",
      badgeClassName: "bento-badge bento-badge--ink",
      description: "Memeriksa status jalur MCP pribadi Anda...",
    };
  }

  if (status === "error") {
    return {
      badgeText: "Gagal Memuat",
      badgeClassName: "bento-badge bento-badge--warn",
      description:
        "Tidak dapat memeriksa status jalur MCP saat ini. Muat ulang halaman atau buka menu Kelola URL & API Key MCP.",
    };
  }

  if (status === "active" && slug) {
    return {
      badgeText: "Aktif",
      badgeClassName: "bento-badge bento-badge--ok",
      description: `Endpoint pribadi /api/mcp/${slug} aktif dan membaca katalog tim secara real-time.`,
    };
  }

  return MCP_INACTIVE_PRESENTATION;
}

export function resolveGoogleSheetBadge({
  loading,
  sheetServiceReady,
  googleSheetId,
  googleSheetConfigured,
}: {
  loading: boolean;
  sheetServiceReady: boolean;
  googleSheetId: string | null;
  googleSheetConfigured: boolean;
}): SettingsBadgePresentation {
  if (loading) {
    return {
      label: "Memuat...",
      className: "bento-badge shrink-0",
    };
  }

  if (!sheetServiceReady) {
    return {
      label: "Env Server Belum Diisi",
      className: "bento-badge shrink-0 bento-badge--warn",
    };
  }

  if (googleSheetId) {
    return {
      label: "Sheet Akun Aktif",
      className: "bento-badge shrink-0 bento-badge--ok",
    };
  }

  if (googleSheetConfigured) {
    return {
      label: "Siap Ekspor (Default)",
      className: "bento-badge shrink-0 bento-badge--ok",
    };
  }

  return {
    label: "Sheet Belum Diatur",
    className: "bento-badge shrink-0 bento-badge--warn",
  };
}

export function resolveWatermarkBadge({
  loading,
  summary,
}: {
  loading: boolean;
  summary: { enabled: boolean; mode: "single" | "tiling" } | null;
}): SettingsBadgePresentation {
  if (loading) {
    return {
      label: "Memuat...",
      className: "bento-badge shrink-0",
    };
  }

  if (summary?.enabled) {
    return {
      label: `Aktif (Mode ${summary.mode === "tiling" ? "Tiling" : "Single"})`,
      className: "bento-badge shrink-0 bento-badge--ok",
    };
  }

  return {
    label: "Nonaktif",
    className: "bento-badge shrink-0 bento-badge--warn",
  };
}

