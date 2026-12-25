"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import {
  Building2,
  Check,
  Clock,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  KeyRound,
  Loader2,
  LogOut,
  Pencil,
  Save,
  Smartphone,
  Stamp,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { RevealCard, RevealSection } from "@/components/motion";
import { NotificationPreferencesCard } from "@/components/pwa/NotificationPreferencesCard";
import { AdminUsersPanel } from "@/components/settings/AdminUsersPanel";
import { ProfileEditModal } from "@/components/settings/ProfileEditModal";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import { authClient } from "@/lib/auth-client";
import { detachCurrentDevicePushSubscription } from "@/lib/push-client";
import { clearAppRuntimeCaches } from "@/lib/pwa-cache";
import { getAvatarUrl } from "@/lib/cloudinary-urls";
import { formatDateTimeId } from "@/lib/format";
import { formatIndonesianPhoneDisplay } from "@/lib/public-catalog-layouts";
import { emitRealtimeDataUpdate } from "@/lib/use-realtime-sync";
import { OFFLINE_MUTATION_MESSAGE, useOnlineStatus } from "@/lib/use-online-status";
import { lowStockThresholdSchema } from "@/lib/validators";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface SettingsApiResponse {
  lowStockThreshold: number;
  lastGoogleSheetExport: string | null;
  pushConfigured: boolean;
  googleSheetId: string | null;
  googleSheetServiceAccountEmail: string | null;
  googleSheetServiceAccountReady: boolean;
  googleSheetConfigured: boolean;
  watermark?: {
    enabled: boolean;
    mode: "single" | "tiling";
    hasLogo: boolean;
    logoUrl: string | null;
  };
  brochureFeatureEnabled?: boolean;
}

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SL";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

function formatLastExportLabel(raw: string | null): string {
  if (!raw) return "Belum pernah diekspor ke Google Sheet";
  try {
    const parsed = JSON.parse(raw) as {
      exportedAt?: string;
      actorName?: string;
    };
    if (parsed.exportedAt) {
      return `${formatDateTimeId(parsed.exportedAt)}${
        parsed.actorName ? ` oleh ${parsed.actorName}` : ""
      }`;
    }
  } catch {
    // Gunakan string mentah jika format lama
  }
  return raw;
}

export default function PengaturanPage() {
  const router = useRouter();
  const isOnline = useOnlineStatus();
  const { data: session, refetch: refetchSession } = authClient.useSession();

  const [profileOverride, setProfileOverride] = useState<{
    name: string;
    phone: string | null;
    image: string | null;
  } | null>(null);
  const [avatarFailedSrc, setAvatarFailedSrc] = useState<string | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  const sessionPhone =
    typeof (session?.user as { phone?: string | null } | undefined)?.phone ===
    "string"
      ? (session?.user as { phone?: string | null }).phone ?? null
      : null;

  const sessionRole =
    typeof (session?.user as { role?: string | null } | undefined)?.role ===
    "string"
      ? (session?.user as { role?: string | null }).role ?? null
      : null;

  const userName =
    profileOverride?.name ?? session?.user?.name ?? "Tim Sales Properti";
  const userPhone =
    profileOverride !== null ? profileOverride.phone : sessionPhone;
  const userImage =
    profileOverride !== null
      ? profileOverride.image
      : (session?.user?.image ?? null);
  const userEmail = session?.user?.email ?? "Memuat email akun...";

  const [mcpSlug, setMcpSlug] = useState<string | null>(null);
  const [thresholdInput, setThresholdInput] = useState("3");
  const [savedThreshold, setSavedThreshold] = useState(3);
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [savingThreshold, setSavingThreshold] = useState(false);
  const [thresholdMsg, setThresholdMsg] = useState<string | null>(null);
  const [thresholdErr, setThresholdErr] = useState<string | null>(null);

  const [exporting, setExporting] = useState(false);
  const [googleSheetConfigured, setGoogleSheetConfigured] = useState(false);
  const [googleSheetId, setGoogleSheetId] = useState<string | null>(null);
  const [sheetInput, setSheetInput] = useState("");
  const [savingSheet, setSavingSheet] = useState(false);
  const [sheetServiceEmail, setSheetServiceEmail] = useState<string | null>(null);
  const [sheetServiceReady, setSheetServiceReady] = useState(false);
  const [copiedBotEmail, setCopiedBotEmail] = useState(false);
  const [lastExportText, setLastExportText] = useState(
    "Memuat status ekspor terakhir..."
  );
  const [watermarkSummary, setWatermarkSummary] = useState<{
    enabled: boolean;
    mode: "single" | "tiling";
    hasLogo: boolean;
    logoUrl: string | null;
  } | null>(null);
  const [exportMsg, setExportMsg] = useState<string | null>(null);
  const [exportErr, setExportErr] = useState<string | null>(null);
  const [brochureFeatureEnabled, setBrochureFeatureEnabled] = useState(true);
  const [savingBrochureFeature, setSavingBrochureFeature] = useState(false);
  const [brochureFeatureMsg, setBrochureFeatureMsg] = useState<string | null>(
    null
  );
  const [brochureFeatureErr, setBrochureFeatureErr] = useState<string | null>(
    null
  );

  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installNote, setInstallNote] = useState<string | null>(null);

  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadSettingsAndMcp() {
      setLoadingSettings(true);
      try {
        const [settingsRes, mcpRes, profileRes] = await Promise.all([
          fetch("/api/settings", { cache: "no-store" }),
          fetch("/api/mcp-connection", { cache: "no-store" }),
          fetch("/api/profile", { cache: "no-store" }),
        ]);

        if (!cancelled && profileRes.ok) {
          const profileData = (await profileRes.json()) as {
            user?: {
              name?: string;
              image?: string | null;
              phone?: string | null;
            };
          };
          if (profileData.user?.name) {
            setProfileOverride({
              name: profileData.user.name,
              image: profileData.user.image ?? null,
              phone: profileData.user.phone ?? null,
            });
          }
        }

        if (!cancelled && settingsRes.ok) {
          const data = (await settingsRes.json()) as SettingsApiResponse;
          setSavedThreshold(data.lowStockThreshold);
          setThresholdInput(String(data.lowStockThreshold));
          setGoogleSheetConfigured(Boolean(data.googleSheetConfigured));
          setGoogleSheetId(data.googleSheetId ?? null);
          setSheetInput(
            data.googleSheetId
              ? `https://docs.google.com/spreadsheets/d/${data.googleSheetId}/edit`
              : ""
          );
          setSheetServiceEmail(data.googleSheetServiceAccountEmail ?? null);
          setSheetServiceReady(Boolean(data.googleSheetServiceAccountReady));
          setLastExportText(formatLastExportLabel(data.lastGoogleSheetExport));
          if (data.watermark) {
            setWatermarkSummary(data.watermark);
          }
          if (typeof data.brochureFeatureEnabled === "boolean") {
            setBrochureFeatureEnabled(data.brochureFeatureEnabled);
          }
        }

        if (!cancelled && mcpRes.ok) {
          const mcpData = (await mcpRes.json()) as {
            connection?: { slug: string; revokedAt: string | null } | null;
          };
          if (mcpData.connection && !mcpData.connection.revokedAt) {
            setMcpSlug(mcpData.connection.slug);
          }
        }
      } catch {
        if (!cancelled) {
          setLastExportText("Tidak dapat memuat status saat offline");
        }
      } finally {
        if (!cancelled) setLoadingSettings(false);
      }
    }

    void loadSettingsAndMcp();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    function handleBeforeInstallPrompt(event: Event) {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    }
    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
    };
  }, []);

  async function handleThresholdSubmit(event: FormEvent) {
    event.preventDefault();
    setThresholdMsg(null);
    setThresholdErr(null);

    if (!isOnline) {
      setThresholdErr(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    const parsed = lowStockThresholdSchema.safeParse({
      lowStockThreshold: thresholdInput,
    });
    if (!parsed.success) {
      setThresholdErr(
        parsed.error.issues[0]?.message ??
          "Ambang stok menipis harus angka bulat 1 sampai 100."
      );
      return;
    }

    setSavingThreshold(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lowStockThreshold: parsed.data.lowStockThreshold }),
      });
      const data = (await res.json()) as Partial<SettingsApiResponse> & {
        error?: string;
      };
      if (!res.ok || typeof data.lowStockThreshold !== "number") {
        setThresholdErr(data.error ?? "Gagal menyimpan ambang stok menipis.");
        return;
      }
      setSavedThreshold(data.lowStockThreshold);
      setThresholdInput(String(data.lowStockThreshold));
      emitRealtimeDataUpdate();
      setThresholdMsg(
        `Ambang stok menipis disimpan (<= ${data.lowStockThreshold} unit).`
      );
    } catch {
      setThresholdErr(
        "Koneksi terputus saat menyimpan ambang stok. Input Anda tetap aman."
      );
    } finally {
      setSavingThreshold(false);
    }
  }

  async function handleToggleBrochureFeature() {
    setBrochureFeatureMsg(null);
    setBrochureFeatureErr(null);

    if (!isOnline) {
      setBrochureFeatureErr(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    const nextEnabled = !brochureFeatureEnabled;
    setSavingBrochureFeature(true);
    try {
      const res = await fetch("/api/settings/brochure", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        enabled?: boolean;
        error?: string;
      };
      if (!res.ok || typeof data.enabled !== "boolean") {
        setBrochureFeatureErr(
          data.error ?? "Gagal mengubah status fitur brosur. Coba lagi."
        );
        return;
      }
      setBrochureFeatureEnabled(data.enabled);
      setBrochureFeatureMsg(
        data.enabled
          ? "Fitur brosur diaktifkan untuk akun dan seluruh link publik Anda."
          : "Fitur brosur dinonaktifkan untuk akun dan seluruh link publik Anda. Desain tersimpan tetap aman."
      );
      emitRealtimeDataUpdate();
    } catch {
      setBrochureFeatureErr(
        "Koneksi terputus saat menyimpan pengaturan brosur. Coba lagi saat online."
      );
    } finally {
      setSavingBrochureFeature(false);
    }
  }

  async function handleExportSheet() {
    setExportMsg(null);
    setExportErr(null);

    if (!isOnline) {
      setExportErr(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    setExporting(true);
    try {
      const res = await fetch("/api/export/google-sheet", {
        method: "POST",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        exportedProjects?: number;
        exportedRows?: number;
        exportedAt?: string;
        actorName?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setExportErr(
          data.error ??
            "Gagal mengekspor ke Google Sheet. Pastikan kredensial sudah diatur."
        );
        return;
      }
      setLastExportText(
        `${formatDateTimeId(data.exportedAt ?? new Date())} oleh ${
          data.actorName ?? userName
        }`
      );
      setExportMsg(
        `Ekspor satu arah selesai: ${data.exportedProjects ?? 0} perumahan (${
          data.exportedRows ?? 0
        } baris unit) terkirim ke Google Sheet.`
      );
    } catch {
      setExportErr(
        "Koneksi terputus saat mengekspor ke Google Sheet. Coba ulang saat online."
      );
    } finally {
      setExporting(false);
    }
  }

  async function handleSaveSheet(event: FormEvent) {
    event.preventDefault();
    setExportMsg(null);
    setExportErr(null);

    if (!isOnline) {
      setExportErr(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    setSavingSheet(true);
    try {
      const res = await fetch("/api/settings/google-sheet", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sheetUrlOrId: sheetInput.trim() || null }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        googleSheetId?: string | null;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setExportErr(
          data.error ?? "Gagal menyimpan tautan Google Sheet akun ini."
        );
        return;
      }
      const nextId = data.googleSheetId ?? null;
      setGoogleSheetId(nextId);
      setSheetInput(
        nextId ? `https://docs.google.com/spreadsheets/d/${nextId}/edit` : ""
      );
      setGoogleSheetConfigured(Boolean(sheetServiceReady && nextId));
      setExportMsg(
        nextId
          ? "Tautan Google Sheet akun berhasil disimpan. Sekarang Anda bisa mengekspor langsung ke Sheet tersebut."
          : "Tautan Google Sheet pribadi dihapus dari akun."
      );
    } catch {
      setExportErr(
        "Koneksi terputus saat menyimpan tautan Google Sheet."
      );
    } finally {
      setSavingSheet(false);
    }
  }

  async function handleCopyBotEmail() {
    if (!sheetServiceEmail) return;
    try {
      await navigator.clipboard.writeText(sheetServiceEmail);
      setCopiedBotEmail(true);
      window.setTimeout(() => setCopiedBotEmail(false), 2000);
    } catch {
      setExportErr("Gagal menyalin email bot. Silakan salin manual.");
    }
  }

  async function handleInstallPwa() {
    if (!installPrompt) {
      setInstallNote(
        "Di Chrome Android buka menu titik tiga lalu pilih Tambahkan ke Layar Utama. Di Safari iOS ketuk ikon Bagikan lalu pilih Add to Home Screen."
      );
      return;
    }
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setInstallNote("Aplikasi 4Dimensi Properti dipasang ke layar utama.");
    }
    setInstallPrompt(null);
  }

  async function handleConfirmLogout() {
    setLoggingOut(true);
    try {
      await detachCurrentDevicePushSubscription();
      await clearAppRuntimeCaches();
      await authClient.signOut();
      router.replace("/masuk");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <AppShell
      title="Pengaturan"
      subtitle="Profil akun sales, jalur MCP pribadi, ambang notifikasi stok, dan ekspor Google Sheet"
      actions={
        <button
          type="button"
          onClick={() => setLogoutOpen(true)}
          className="vk-btn vk-btn--danger w-full justify-center lg:w-auto"
        >
          <LogOut aria-hidden="true" />
          <span>Keluar Akun</span>
        </button>
      }
    >
      {profileMsg ? (
        <div className="bento-banner bento-banner--ok mb-3" role="status">
          <span>{profileMsg}</span>
        </div>
      ) : null}

      <RevealSection className="bento-grid">
        <RevealCard className="bento-tile bento-tile--ink bento-span-5 !p-0" spotlight>
          <button
            type="button"
            onClick={() => {
              setProfileMsg(null);
              setProfileModalOpen(true);
            }}
            className="flex h-full w-full flex-col gap-3 rounded-[inherit] border-0 bg-transparent p-4 sm:p-5 text-left text-inherit cursor-pointer transition hover:ring-2 hover:ring-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/45"
            aria-label="Edit nama dan foto profil akun sales"
          >
            <div className="flex w-full items-center justify-between gap-2">
              <span className="bento-badge bento-badge--ink">
                Akun Sales Aktif
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11.5px] font-semibold text-white/90">
                <Pencil size={12} aria-hidden="true" />
                <span>Ubah Profil</span>
              </span>
            </div>
            <div className="flex items-center gap-3.5">
              <div
                className="flex h-13 w-13 shrink-0 items-center justify-center overflow-hidden rounded-2xl text-xl font-extrabold text-white"
                style={{
                  backgroundColor: "var(--vk-color-primary)",
                  fontFamily: "var(--vk-font-display)",
                }}
              >
                {userImage && avatarFailedSrc !== userImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={getAvatarUrl(userImage)}
                    alt={`Foto profil ${userName}`}
                    onError={() => setAvatarFailedSrc(userImage)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span aria-hidden="true">{getInitials(userName)}</span>
                )}
              </div>
              <div className="min-w-0">
                <h2 className="bento-tile-title truncate text-xl text-white">
                  {userName}
                </h2>
                <p className="bento-muted truncate">{userEmail}</p>
                <p className="bento-muted truncate !text-[12.5px] mt-0.5">
                  {formatIndonesianPhoneDisplay(userPhone) ??
                    "Nomor kontak belum diisi"}
                </p>
              </div>
            </div>
            <p className="bento-muted mt-auto">
              Sesi dikelola aman oleh Better Auth. Nama Anda tercatat otomatis
              setiap kali menginput perumahan atau menandai unit terjual.
            </p>
          </button>
        </RevealCard>

        <RevealCard className="bento-tile bento-tile--primary bento-span-7" spotlight>
          <div className="bento-tile-head">
            <span className="bento-badge bento-badge--ink">Integrasi Agent AI</span>
            <span className="bento-badge bento-badge--ok">
              {mcpSlug ? "Aktif" : "Belum Dibuat"}
            </span>
          </div>
          <h2 className="bento-tile-title text-xl text-white sm:text-2xl">
            Jalur MCP Pribadi Anda
          </h2>
          <p className="bento-muted">
            {mcpSlug
              ? `Endpoint pribadi /api/mcp/${mcpSlug} aktif dan membaca katalog tim secara real-time.`
              : "Buat URL endpoint unik beserta API key pribadi untuk dihubungkan ke agent AI atau bot WhatsApp Anda."}
          </p>
          <div className="mt-auto flex flex-wrap gap-2">
            <Link
              href="/pengaturan/mcp"
              className="vk-btn vk-btn--ink vk-btn--lg w-full sm:w-auto"
            >
              <KeyRound aria-hidden="true" />
              <span>Kelola URL &amp; API Key MCP</span>
            </Link>
          </div>
        </RevealCard>

        <AdminUsersPanel
          userEmail={session?.user?.email ?? null}
          userRole={sessionRole}
        />

        <RevealCard className="bento-tile bento-span-12" spotlight>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3 min-w-0">
              {watermarkSummary?.hasLogo && watermarkSummary.logoUrl ? (
                <div
                  className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border p-1.5"
                  style={{
                    borderColor: "var(--vk-color-border)",
                    backgroundColor: "var(--vk-color-surface-alt)",
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={watermarkSummary.logoUrl}
                    alt="Logo watermark tim"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
              ) : (
                <div
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border"
                  style={{
                    borderColor: "var(--vk-color-border)",
                    backgroundColor: "var(--vk-color-primary-soft)",
                    color: "var(--vk-color-primary-text)",
                  }}
                >
                  <Stamp size={20} aria-hidden="true" />
                </div>
              )}
              <div className="min-w-0 flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="bento-tile-title">Watermark Foto Otomatis</h2>
                  <span
                    className={`bento-badge shrink-0 ${
                      watermarkSummary?.enabled
                        ? "bento-badge--ok"
                        : "bento-badge--warn"
                    }`}
                  >
                    {loadingSettings
                      ? "Memuat..."
                      : watermarkSummary?.enabled
                        ? `Aktif (Mode ${
                            watermarkSummary.mode === "tiling"
                              ? "Tiling"
                              : "Single"
                          })`
                        : "Nonaktif"}
                  </span>
                </div>
                <p className="bento-muted" style={{ margin: 0 }}>
                  Pengaturan logo dan watermark pribadi khusus untuk akun Anda
                  (tidak memengaruhi akun sales lain). Diterapkan permanen pada
                  foto baru yang Anda unggah.
                </p>
              </div>
            </div>
            <Link
              href="/pengaturan/watermark"
              className="vk-btn vk-btn--primary vk-btn--lg w-full sm:w-auto shrink-0"
            >
              <Stamp aria-hidden="true" />
              <span>Atur Watermark Foto</span>
            </Link>
          </div>
        </RevealCard>

        <RevealCard className="bento-tile bento-span-12" spotlight>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border"
                style={{
                  borderColor: "var(--vk-color-border)",
                  backgroundColor: "var(--vk-color-primary-soft)",
                  color: "var(--vk-color-primary-text)",
                }}
              >
                <FileText size={20} aria-hidden="true" />
              </div>
              <div className="min-w-0 flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="bento-tile-title">Fitur Brosur Akun Anda</h2>
                  <span
                    className={`bento-badge shrink-0 ${
                      brochureFeatureEnabled
                        ? "bento-badge--ok"
                        : "bento-badge--warn"
                    }`}
                  >
                    {loadingSettings
                      ? "Memuat..."
                      : brochureFeatureEnabled
                        ? "Aktif"
                        : "Nonaktif"}
                  </span>
                </div>
                <p className="bento-muted" style={{ margin: 0 }}>
                  Aktifkan atau nonaktifkan tombol Brosur khusus untuk akun Anda
                  (berlaku di aplikasi dan seluruh link publik milik Anda). Tidak
                  memengaruhi akun sales lain dan tidak menghapus desain brosur
                  yang sudah tersimpan.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={brochureFeatureEnabled}
              disabled={loadingSettings || savingBrochureFeature}
              onClick={() => void handleToggleBrochureFeature()}
              className={`vk-btn vk-btn--lg w-full sm:w-auto shrink-0 justify-center ${
                brochureFeatureEnabled ? "" : "vk-btn--primary"
              }`}
            >
              {savingBrochureFeature ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : (
                <FileText aria-hidden="true" />
              )}
              <span>
                {savingBrochureFeature
                  ? "Menyimpan..."
                  : brochureFeatureEnabled
                    ? "Nonaktifkan Brosur"
                    : "Aktifkan Brosur"}
              </span>
            </button>
          </div>
          {brochureFeatureMsg ? (
            <div
              className="bento-banner bento-banner--ok"
              data-state="success"
              role="status"
            >
              <span>{brochureFeatureMsg}</span>
            </div>
          ) : null}
          {brochureFeatureErr ? (
            <div
              className="bento-banner bento-banner--err"
              data-state="error"
              role="alert"
            >
              <span>{brochureFeatureErr}</span>
            </div>
          ) : null}
        </RevealCard>

        <div className="bento-span-12 grid grid-cols-1 gap-3.5 lg:grid-cols-2 lg:items-start">
          <div className="flex flex-col gap-3.5">
            <RevealCard className="bento-tile" spotlight>
              <h2 className="bento-tile-title">Ambang Notifikasi Stok Menipis</h2>
              <p className="bento-muted">
                Tentukan batas total sisa unit per perumahan untuk memicu peringatan
                di pusat notifikasi (saat ini: &lt;= {savedThreshold} unit).
              </p>

              <form
                onSubmit={handleThresholdSubmit}
                className="flex flex-col gap-2.5 sm:flex-row sm:items-end sm:gap-3"
              >
                <div className="bento-field min-w-0 flex-1 sm:min-w-[160px]">
                  <label className="bento-label" htmlFor="ambang-stok">
                    Batas Sisa Unit
                  </label>
                  <input
                    id="ambang-stok"
                    name="low_stock_threshold"
                    type="number"
                    min={1}
                    max={100}
                    value={thresholdInput}
                    disabled={loadingSettings}
                    onChange={(e) => setThresholdInput(e.target.value)}
                    className="bento-input bento-num"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingThreshold || loadingSettings}
                  className="vk-btn vk-btn--primary vk-btn--lg w-full sm:w-auto"
                >
                  <Save aria-hidden="true" />
                  <span>{savingThreshold ? "Menyimpan..." : "Simpan Ambang"}</span>
                </button>
              </form>

              {thresholdMsg ? (
                <div
                  className="bento-banner bento-banner--ok"
                  data-state="success"
                  role="status"
                >
                  <span>{thresholdMsg}</span>
                </div>
              ) : null}

              {thresholdErr ? (
                <div
                  className="bento-banner bento-banner--err"
                  data-state="error"
                  role="alert"
                >
                  <span>{thresholdErr}</span>
                </div>
              ) : null}
            </RevealCard>

            <RevealCard className="bento-tile" spotlight>
              <div className="bento-tile-head flex-wrap items-center gap-2">
                <h2 className="bento-tile-title">Ekspor Google Sheet (Satu Arah)</h2>
                <span
                  className={`bento-badge shrink-0 ${
                    !sheetServiceReady
                      ? "bento-badge--warn"
                      : googleSheetId
                        ? "bento-badge--ok"
                        : googleSheetConfigured
                          ? "bento-badge--ok"
                          : "bento-badge--warn"
                  }`}
                >
                  {!sheetServiceReady
                    ? "Env Server Belum Diisi"
                    : googleSheetId
                      ? "Sheet Akun Aktif"
                      : googleSheetConfigured
                        ? "Siap Ekspor (Default)"
                        : "Sheet Belum Diatur"}
                </span>
              </div>
              <p className="bento-muted">
                Setiap akun sales maupun admin dapat menautkan Google Sheet
                masing-masing untuk menerima salinan katalog terbaru tanpa kontak
                developer pribadi.
              </p>

              {sheetServiceEmail ? (
                <div className="rounded-xl border border-black/10 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] p-3 flex flex-col gap-2">
                  <p className="text-[12px] text-[#575049] dark:text-[#C5BFB6]">
                    <strong>Langkah 1:</strong> Bagikan Google Sheet Anda ke email
                    bot ini sebagai <strong>Editor</strong>.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="text-[11.5px] px-2 py-1 rounded-lg bg-black/5 dark:bg-white/10 break-all flex-1 min-w-0">
                      {sheetServiceEmail}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopyBotEmail()}
                      className="vk-btn shrink-0 !min-h-[34px] !px-2.5 !text-[12px]"
                    >
                      {copiedBotEmail ? (
                        <Check aria-hidden="true" />
                      ) : (
                        <Copy aria-hidden="true" />
                      )}
                      <span>{copiedBotEmail ? "Disalin" : "Salin"}</span>
                    </button>
                  </div>
                </div>
              ) : null}

              <form onSubmit={(e) => void handleSaveSheet(e)} className="flex flex-col gap-2">
                <label
                  htmlFor="user-google-sheet"
                  className="text-[12.5px] font-semibold"
                >
                  Tautan atau ID Google Sheet Akun Anda
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="user-google-sheet"
                    type="text"
                    value={sheetInput}
                    onChange={(e) => setSheetInput(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    className="bento-input flex-1 min-w-0"
                  />
                  <button
                    type="submit"
                    disabled={savingSheet}
                    className="vk-btn vk-btn--lg shrink-0"
                  >
                    <Save aria-hidden="true" />
                    <span>{savingSheet ? "Menyimpan..." : "Simpan Sheet"}</span>
                  </button>
                </div>
              </form>

              <div className="bento-meta-item">
                <span className="bento-meta-label">Status Ekspor Terakhir</span>
                <span className="bento-meta-val">{lastExportText}</span>
              </div>

              <div className="flex flex-wrap justify-end sm:justify-start gap-2">
                {googleSheetId ? (
                  <a
                    href={`https://docs.google.com/spreadsheets/d/${encodeURIComponent(googleSheetId)}/edit`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="vk-btn vk-btn--lg"
                  >
                    <ExternalLink aria-hidden="true" />
                    <span>Buka Sheet</span>
                  </a>
                ) : null}
                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => void handleExportSheet()}
                  className="vk-btn vk-btn--ink vk-btn--lg flex-1 sm:flex-none"
                >
                  <FileSpreadsheet aria-hidden="true" />
                  <span>
                    {exporting ? "Mengekspor Data..." : "Ekspor ke Google Sheet"}
                  </span>
                </button>
              </div>

              {exporting ? (
                <div
                  className="bento-banner bento-banner--info"
                  data-state="loading"
                  role="status"
                >
                  <span>Menyinkronkan daftar perumahan dan unit ke Google Sheet...</span>
                </div>
              ) : null}

              {exportMsg ? (
                <div
                  className="bento-banner bento-banner--ok"
                  data-state="success"
                  role="status"
                >
                  <span>{exportMsg}</span>
                </div>
              ) : null}

              {exportErr ? (
                <div
                  className="bento-banner bento-banner--err"
                  data-state="error"
                  role="alert"
                >
                  <span>{exportErr}</span>
                </div>
              ) : null}
            </RevealCard>
          </div>

          <div className="flex flex-col gap-3.5">
            <RevealCard className="bento-tile bento-tile--soft" spotlight>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex flex-col gap-1">
                  <h2 className="bento-tile-title">Aplikasi PWA &amp; Mode Baca Offline</h2>
                  <p className="bento-muted">
                    Pasang aplikasi ke layar utama HP agar cepat dibuka satu tangan.
                    Katalog yang sudah dimuat tetap bisa dibaca saat sinyal lemah.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleInstallPwa}
                  className="vk-btn vk-btn--lg w-full sm:w-auto shrink-0"
                >
                  <Smartphone aria-hidden="true" />
                  <span>Pasang ke Layar Utama</span>
                </button>
              </div>

              {installNote ? (
                <div className="bento-banner bento-banner--ok" role="status">
                  <span>{installNote}</span>
                </div>
              ) : null}

              <div
                className="pt-3 mt-1"
                style={{ borderTop: "1px solid var(--vk-color-border)" }}
              >
                <NotificationPreferencesCard compact />
              </div>
            </RevealCard>

            <RevealCard className="bento-tile" spotlight>
              <h2 className="bento-tile-title">Kelola Data &amp; Aktivitas Tim</h2>
              <p className="bento-muted">
                Akses cepat ke daftar developer properti dan riwayat konfirmasi terjual
                tim sales.
              </p>
              <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                <Link
                  href="/developer"
                  className="vk-btn vk-btn--lg !px-2.5 sm:!px-4 text-center"
                >
                  <Building2 aria-hidden="true" className="shrink-0" />
                  <span>Daftar Developer</span>
                </Link>
                <Link
                  href="/riwayat"
                  className="vk-btn vk-btn--lg !px-2.5 sm:!px-4 text-center"
                >
                  <Clock aria-hidden="true" className="shrink-0" />
                  <span>Riwayat Aktivitas</span>
                </Link>
              </div>
            </RevealCard>
          </div>
        </div>
      </RevealSection>

      <AccessibleModal
        open={logoutOpen}
        onClose={() => {
          if (!loggingOut) setLogoutOpen(false);
        }}
        title="Keluar dari Akun Sales?"
      >
        <p className="bento-muted">
          Sesi Anda di perangkat ini akan diakhiri. Jalur MCP pribadi Anda tetap
          berjalan normal untuk agent AI.
        </p>
        <div className="vk-modal-actions" style={{ flexWrap: "wrap" }}>
          <button
            type="button"
            disabled={loggingOut}
            onClick={() => setLogoutOpen(false)}
            className="vk-btn vk-btn--lg"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={loggingOut}
            onClick={handleConfirmLogout}
            className="vk-btn vk-btn--danger vk-btn--lg"
          >
            {loggingOut ? "Keluar..." : "Ya, Keluar"}
          </button>
        </div>
      </AccessibleModal>

      <ProfileEditModal
        open={profileModalOpen}
        initialName={userName}
        initialPhone={userPhone}
        initialImage={userImage}
        email={userEmail}
        onClose={() => setProfileModalOpen(false)}
        onSaved={(updated) => {
          setProfileOverride(updated);
          setAvatarFailedSrc(null);
          setProfileMsg(
            "Profil dan nomor kontak diperbarui serta otomatis tersinkron ke semua tampilan publik."
          );
          void refetchSession();
          router.refresh();
        }}
      />
    </AppShell>
  );
}
