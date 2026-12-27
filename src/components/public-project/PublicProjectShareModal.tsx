"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Info,
  Link2,
  MapPin,
  MapPinOff,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { PublicLayoutWireframe } from "@/components/public-project/PublicLayoutWireframe";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import {
  isStandalonePwa,
  openInExternalBrowser,
  shouldPreopenBlankWindow,
} from "@/lib/external-browser";
import type { UserProjectShareItem } from "@/lib/public-project";
import {
  DEFAULT_PUBLIC_LAYOUT_ID,
  getPublicDetailShareUrl,
  normalizePublicLayoutId,
  PUBLIC_PROJECT_LAYOUTS,
  type PublicProjectLayoutId,
} from "@/lib/public-project-layouts";
import {
  OFFLINE_MUTATION_MESSAGE,
  useOnlineStatus,
} from "@/lib/use-online-status";
import { emitRealtimeDataUpdate } from "@/lib/use-realtime-sync";

interface PublicProjectShareModalProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  projectName: string;
  hasMapsUrl: boolean;
  onOpenEditProject?: () => void;
}

interface DetailReadinessPopupState {
  title: string;
  description: string;
  missingMaps: boolean;
  missingBrochure: boolean;
}

interface ListProjectSharesPayload {
  shares?: UserProjectShareItem[];
  defaults?: {
    layoutId: PublicProjectLayoutId;
    salesName: string | null;
    whatsappNumber: string | null;
    projectHideMaps: boolean;
    brochureId: string | null;
  };
  currentUserName?: string | null;
  error?: string;
}

interface SingleProjectSharePayload {
  share?: UserProjectShareItem;
  error?: string;
}

const LAYOUT_META_BY_ID = new Map(
  PUBLIC_PROJECT_LAYOUTS.map((layout) => [layout.id, layout])
);

function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export function PublicProjectShareModal({
  open,
  onClose,
  projectId,
  projectName,
  hasMapsUrl,
  onOpenEditProject,
}: PublicProjectShareModalProps) {
  const isOnline = useOnlineStatus();

  const [viewMode, setViewMode] = useState<"list" | "form">("list");
  const [editingShareId, setEditingShareId] = useState<string | null>(null);

  const [loadingList, setLoadingList] = useState(false);
  const [shares, setShares] = useState<UserProjectShareItem[]>([]);
  const [ownerName, setOwnerName] = useState<string | null>(null);
  const [defaults, setDefaults] = useState<{
    layoutId: PublicProjectLayoutId;
    salesName: string | null;
    whatsappNumber: string | null;
    projectHideMaps: boolean;
    brochureId: string | null;
  }>({
    layoutId: DEFAULT_PUBLIC_LAYOUT_ID,
    salesName: null,
    whatsappNumber: null,
    projectHideMaps: true,
    brochureId: null,
  });

  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [togglingBrochureId, setTogglingBrochureId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [savingRenameId, setSavingRenameId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [readinessPopup, setReadinessPopup] =
    useState<DetailReadinessPopupState | null>(null);

  // State form buat / ubah link
  const [label, setLabel] = useState("");
  const [layoutId, setLayoutId] = useState<PublicProjectLayoutId>(
    DEFAULT_PUBLIC_LAYOUT_ID
  );
  const [salesName, setSalesName] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [hideMaps, setHideMaps] = useState(true);
  const [showBrochure, setShowBrochure] = useState(false);

  useEffect(() => {
    if (!open || !projectId) {
      const resetTimer = window.setTimeout(() => {
        setShares([]);
        setOwnerName(null);
        setReadinessPopup(null);
      }, 0);
      return () => {
        window.clearTimeout(resetTimer);
      };
    }
    let cancelled = false;

    const timer = window.setTimeout(() => {
      setViewMode("list");
      setEditingShareId(null);
      setRenamingId(null);
      setRenameDraft("");
      setConfirmDeleteId(null);
      setCopiedId(null);
      setErrorMsg(null);
      setStatusMsg(null);
      setLoadingList(true);

      void (async () => {
        try {
          const res = await fetch(`/api/projects/${projectId}/public-share`, {
            cache: "no-store",
          });
          const data = (await res.json().catch(() => ({}))) as ListProjectSharesPayload;
          if (!cancelled && res.ok) {
            setShares(Array.isArray(data.shares) ? data.shares : []);
            setOwnerName(data.currentUserName ?? data.defaults?.salesName ?? null);
            setDefaults({
              layoutId: data.defaults?.layoutId ?? DEFAULT_PUBLIC_LAYOUT_ID,
              salesName:
                data.defaults?.salesName ?? data.currentUserName ?? null,
              whatsappNumber: data.defaults?.whatsappNumber ?? null,
              projectHideMaps: Boolean(data.defaults?.projectHideMaps),
              brochureId: data.defaults?.brochureId ?? null,
            });
          } else if (!cancelled) {
            setErrorMsg(
              data.error ?? "Gagal memuat daftar tautan detail publik."
            );
          }
        } catch {
          if (!cancelled) {
            setErrorMsg(
              "Tidak dapat terhubung ke server. Periksa koneksi internet Anda."
            );
          }
        } finally {
          if (!cancelled) setLoadingList(false);
        }
      })();
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, projectId]);

  function openCreateForm() {
    setErrorMsg(null);
    setStatusMsg(null);
    setRenamingId(null);
    setConfirmDeleteId(null);
    setEditingShareId(null);
    setLabel("");
    setLayoutId(defaults.layoutId);
    setSalesName(defaults.salesName ?? "");
    setWhatsappNumber(defaults.whatsappNumber ?? "");
    // Default aman: sembunyikan Maps (pop-up sales) dan nonaktifkan brosur per link
    setHideMaps(true);
    setShowBrochure(false);
    setViewMode("form");
  }

  function openEditForm(item: UserProjectShareItem) {
    setErrorMsg(null);
    setStatusMsg(null);
    setRenamingId(null);
    setConfirmDeleteId(null);
    setEditingShareId(item.shareId);
    setLabel(item.label ?? "");
    setLayoutId(normalizePublicLayoutId(item.layoutId));
    setSalesName(item.salesName ?? defaults.salesName ?? "");
    setWhatsappNumber(item.whatsappNumber ?? defaults.whatsappNumber ?? "");
    setHideMaps(
      !hasMapsUrl
        ? true
        : typeof item.hideMaps === "boolean"
          ? item.hideMaps
          : defaults.projectHideMaps
    );
    setShowBrochure(Boolean(item.showBrochure));
    setViewMode("form");
  }

  function backToList() {
    setErrorMsg(null);
    setEditingShareId(null);
    setViewMode("list");
  }

  function startRename(item: UserProjectShareItem) {
    setErrorMsg(null);
    setStatusMsg(null);
    setConfirmDeleteId(null);
    setRenamingId(item.shareId);
    setRenameDraft(item.label ?? "");
  }

  function cancelRename() {
    if (savingRenameId) return;
    setRenamingId(null);
    setRenameDraft("");
  }

  async function submitRename(item: UserProjectShareItem) {
    setErrorMsg(null);
    setStatusMsg(null);

    if (!isOnline) {
      setErrorMsg(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    const cleanLabel = renameDraft.trim() || null;
    setSavingRenameId(item.shareId);
    try {
      const res = await fetch(
        `/api/projects/${projectId}/public-share/${item.shareId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ label: cleanLabel }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as SingleProjectSharePayload;
      if (!res.ok || !data.share) {
        setErrorMsg(data.error ?? "Gagal menyimpan nama link.");
        return;
      }

      setShares((prev) =>
        prev.map((row) =>
          row.shareId === item.shareId ? data.share! : row
        )
      );
      setRenamingId(null);
      setRenameDraft("");
      setStatusMsg(
        cleanLabel
          ? `Nama link disimpan sebagai "${cleanLabel}".`
          : "Nama link telah dikosongkan."
      );
    } catch {
      setErrorMsg(
        "Koneksi terputus saat menyimpan nama link. Coba lagi saat online."
      );
    } finally {
      setSavingRenameId(null);
    }
  }

  function openReadinessPopup(missingMaps: boolean, missingBrochure: boolean) {
    if (missingMaps && missingBrochure) {
      setReadinessPopup({
        title: "Google Maps & Brosur Belum Lengkap",
        description: `Link Google Maps dan brosur untuk ${projectName} belum tersedia pada akun Anda. Lengkapi terlebih dahulu sebelum mengaktifkan keduanya.`,
        missingMaps: true,
        missingBrochure: true,
      });
      return;
    }
    if (missingMaps) {
      setReadinessPopup({
        title: "Google Maps Belum Diinput",
        description: `Link Google Maps untuk ${projectName} belum diinput. Silakan tambahkan tautan Maps di menu Ubah Data Perumahan terlebih dahulu.`,
        missingMaps: true,
        missingBrochure: false,
      });
      return;
    }
    setReadinessPopup({
      title: "Brosur Belum Dibuat",
      description: `Brosur untuk ${projectName} belum dibuat pada akun Anda. Silakan susun dan simpan brosur di Studio Brosur terlebih dahulu.`,
      missingMaps: false,
      missingBrochure: true,
    });
  }

  function handleSelectShowMaps() {
    if (!hasMapsUrl) {
      openReadinessPopup(true, false);
      return;
    }
    setHideMaps(false);
  }

  function handleSelectShowBrochure() {
    if (!defaults.brochureId) {
      openReadinessPopup(false, true);
      return;
    }
    setShowBrochure(true);
  }

  async function handleToggleMaps(item: UserProjectShareItem) {
    setErrorMsg(null);
    setStatusMsg(null);

    if (!isOnline) {
      setErrorMsg(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    if (!hasMapsUrl) {
      openReadinessPopup(true, false);
      return;
    }

    const currentHideMaps =
      typeof item.hideMaps === "boolean"
        ? item.hideMaps
        : defaults.projectHideMaps;
    const nextHideMaps = !currentHideMaps;
    setTogglingId(item.shareId);
    try {
      const res = await fetch(
        `/api/projects/${projectId}/public-share/${item.shareId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ hideMaps: nextHideMaps, isActive: true }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as SingleProjectSharePayload;
      if (!res.ok || !data.share) {
        setErrorMsg(data.error ?? "Gagal mengubah pengaturan Google Maps.");
        return;
      }

      setShares((prev) =>
        prev.map((row) =>
          row.shareId === item.shareId ? data.share! : row
        )
      );
      const displayName = item.label?.trim() || "Detail Publik";
      setStatusMsg(
        nextHideMaps
          ? `Google Maps pada "${displayName}" disembunyikan (pop-up sales).`
          : `Google Maps pada "${displayName}" ditampilkan langsung ke klien.`
      );
      emitRealtimeDataUpdate();
    } catch {
      setErrorMsg("Koneksi terputus saat mengubah pengaturan Google Maps.");
    } finally {
      setTogglingId(null);
    }
  }

  async function handleToggleBrochure(item: UserProjectShareItem) {
    setErrorMsg(null);
    setStatusMsg(null);

    if (!isOnline) {
      setErrorMsg(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    const nextShowBrochure = !Boolean(item.showBrochure);
    if (nextShowBrochure && !defaults.brochureId) {
      openReadinessPopup(false, true);
      return;
    }
    setTogglingBrochureId(item.shareId);
    try {
      const res = await fetch(
        `/api/projects/${projectId}/public-share/${item.shareId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ showBrochure: nextShowBrochure }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as SingleProjectSharePayload;
      if (!res.ok || !data.share) {
        setErrorMsg(data.error ?? "Gagal mengubah pengaturan brosur.");
        return;
      }

      setShares((prev) =>
        prev.map((row) =>
          row.shareId === item.shareId ? data.share! : row
        )
      );
      const displayName = item.label?.trim() || "Detail Publik";
      setStatusMsg(
        nextShowBrochure
          ? `Fitur brosur pada "${displayName}" diaktifkan untuk link ini.`
          : `Fitur brosur pada "${displayName}" disembunyikan dari link ini.`
      );
      emitRealtimeDataUpdate();
    } catch {
      setErrorMsg("Koneksi terputus saat mengubah pengaturan brosur.");
    } finally {
      setTogglingBrochureId(null);
    }
  }

  async function saveShare(openAfterSave: boolean) {
    setErrorMsg(null);
    setStatusMsg(null);

    if (!isOnline) {
      setErrorMsg(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    const missingMaps = !hideMaps && !hasMapsUrl;
    const missingBrochure = showBrochure && !defaults.brochureId;
    if (missingMaps || missingBrochure) {
      openReadinessPopup(missingMaps, missingBrochure);
      return;
    }

    const popup =
      openAfterSave && shouldPreopenBlankWindow()
        ? window.open("about:blank", "_blank")
        : null;

    setSaving(true);
    try {
      const isEditing = editingShareId !== null;
      const endpoint = isEditing
        ? `/api/projects/${projectId}/public-share/${editingShareId}`
        : `/api/projects/${projectId}/public-share`;

      const res = await fetch(endpoint, {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: label.trim() || null,
          layoutId,
          salesName: salesName.trim() || null,
          whatsappNumber: whatsappNumber.trim() || null,
          hideMaps,
          showBrochure,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as SingleProjectSharePayload;
      if (!res.ok || !data.share?.shareId) {
        if (popup) popup.close();
        setErrorMsg(data.error ?? "Gagal menyimpan tautan detail publik.");
        return;
      }

      const saved = data.share;
      setShares((prev) => {
        if (isEditing) {
          return [
            saved,
            ...prev.filter((row) => row.shareId !== saved.shareId),
          ];
        }
        return [saved, ...prev];
      });
      setDefaults((prev) => ({
        ...prev,
        salesName: saved.salesName ?? prev.salesName,
        whatsappNumber: saved.whatsappNumber ?? prev.whatsappNumber,
      }));

      const displayName = saved.label?.trim() || "Detail Publik";
      setStatusMsg(
        isEditing
          ? `Tautan "${displayName}" diperbarui tanpa memengaruhi link lain.`
          : `Tautan baru "${displayName}" dibuat. Link lama Anda tetap utuh.`
      );
      setEditingShareId(null);
      setViewMode("list");
      emitRealtimeDataUpdate();

      if (openAfterSave && saved.isActive) {
        openInExternalBrowser(getPublicDetailShareUrl(saved.shareId), {
          preopenedWindow: popup,
        });
      } else if (popup) {
        popup.close();
      }
    } catch {
      if (popup) popup.close();
      setErrorMsg(
        "Koneksi terputus saat menyimpan tautan. Coba lagi saat online."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteShare(item: UserProjectShareItem) {
    setErrorMsg(null);
    setStatusMsg(null);

    if (!isOnline) {
      setErrorMsg(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    setDeletingId(item.shareId);
    try {
      const res = await fetch(
        `/api/projects/${projectId}/public-share/${item.shareId}`,
        { method: "DELETE" }
      );
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "Gagal menghapus tautan detail publik.");
        return;
      }

      setShares((prev) => prev.filter((row) => row.shareId !== item.shareId));
      setConfirmDeleteId(null);
      const displayName = item.label?.trim() || "Detail Publik";
      setStatusMsg(
        `Tautan "${displayName}" telah dihapus permanen dan tidak bisa dibuka klien lagi.`
      );
    } catch {
      setErrorMsg("Koneksi terputus saat menghapus tautan.");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleCopyUrl(shareId: string) {
    const url = getPublicDetailShareUrl(shareId);
    setErrorMsg(null);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(shareId);
      setStatusMsg("Tautan detail publik disalin ke papan klip.");
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === shareId ? null : prev));
      }, 2200);
    } catch {
      setStatusMsg("Salin tautan secara manual dari kotak URL di kartu.");
    }
  }

  const isEditing = editingShareId !== null;
  const modalTitle =
    viewMode === "list"
      ? `Link Publik: ${projectName}`
      : isEditing
        ? "Ubah Link Detail Publik"
        : "Buat Link Detail Baru";

  return (
    <>
    <AccessibleModal
      open={open}
      onClose={() => {
        if (
          !readinessPopup &&
          !saving &&
          !deletingId &&
          !togglingId &&
          !togglingBrochureId &&
          !savingRenameId
        ) {
          onClose();
        }
      }}
      title={modalTitle}
      maxWidth="760px"
      compactMobile
      closeOnBackdropClick={false}
      footer={
        viewMode === "list" ? (
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span className="bento-hint !text-[12px]" style={{ margin: 0 }}>
              {shares.length > 0
                ? `${shares.length} link detail privat${ownerName ? ` (akun ${ownerName})` : " milik akun Anda"}`
                : `Belum ada link detail${ownerName ? ` (akun ${ownerName})` : ""}`}
            </span>
            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={onClose}
                className="vk-btn vk-btn--lg justify-center"
              >
                Tutup
              </button>
              <button
                type="button"
                disabled={loadingList || Boolean(deletingId)}
                onClick={openCreateForm}
                className="vk-btn vk-btn--primary vk-btn--lg justify-center"
              >
                <Plus size={16} aria-hidden="true" />
                <span>Buat Link</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:justify-between">
            <button
              type="button"
              disabled={saving}
              onClick={backToList}
              className="vk-btn vk-btn--lg justify-center !min-h-[40px] !px-3 !text-[13px] sm:!min-h-[44px] sm:!px-4 sm:!text-sm"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Daftar Link</span>
            </button>
            <div className="contents sm:flex sm:flex-wrap sm:items-center sm:gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveShare(false)}
                className="vk-btn vk-btn--lg justify-center !min-h-[40px] !px-3 !text-[13px] sm:!min-h-[44px] sm:!px-4 sm:!text-sm"
              >
                {saving
                  ? "Menyimpan..."
                  : isEditing
                    ? "Simpan Perubahan"
                    : "Simpan Link"}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveShare(true)}
                className="vk-btn vk-btn--primary vk-btn--lg col-span-2 w-full justify-center !min-h-[42px] !px-3 !text-[13.5px] sm:col-span-1 sm:w-auto sm:!min-h-[44px] sm:!px-4 sm:!text-sm"
              >
                <ExternalLink size={16} aria-hidden="true" />
                <span>{saving ? "Menyimpan..." : "Simpan & Buka"}</span>
              </button>
            </div>
          </div>
        )
      }
    >
      <div className="flex flex-col gap-4">
        {errorMsg ? (
          <div className="bento-banner bento-banner--err" role="alert">
            <span>{errorMsg}</span>
          </div>
        ) : null}

        {statusMsg ? (
          <div className="bento-banner bento-banner--ok" role="status">
            <span>{statusMsg}</span>
          </div>
        ) : null}

        {viewMode === "list" ? (
          <>
            <div className="rounded-xl border border-[#C6E3D5] bg-[#ECF6F1] px-3 py-2 sm:px-3.5 sm:py-2.5 text-[12px] sm:text-[12.5px] leading-snug sm:leading-relaxed text-[#134E3A] dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200 flex items-start gap-2">
              <Info
                size={15}
                className="mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <p className="m-0">
                Setiap link berdiri sendiri: gaya tampilan, akses{" "}
                <strong>Google Maps</strong>, dan tombol <strong>Brosur</strong>{" "}
                tidak saling memengaruhi antar link maupun tampilan internal
                Anda.
              </p>
            </div>

            {loadingList ? (
              <div
                className="rounded-xl border p-6 text-center"
                style={{
                  borderColor: "var(--vk-color-border)",
                  backgroundColor: "var(--vk-color-surface-alt)",
                }}
                role="status"
                data-state="loading"
              >
                <p className="bento-muted !text-[13.5px]" style={{ margin: 0 }}>
                  Memuat daftar link detail publik...
                </p>
              </div>
            ) : shares.length === 0 ? (
              <div
                className="rounded-xl border border-dashed p-6 sm:p-8 flex flex-col items-center text-center gap-3"
                style={{
                  borderColor: "var(--vk-color-border)",
                  backgroundColor: "var(--vk-color-surface-alt)",
                }}
                data-state="empty"
              >
                <div
                  className="h-12 w-12 rounded-full flex items-center justify-center border"
                  style={{
                    borderColor: "var(--vk-color-border)",
                    backgroundColor: "var(--vk-color-surface)",
                    color: "var(--vk-color-primary-text)",
                  }}
                >
                  <Link2 size={22} aria-hidden="true" />
                </div>
                <div className="max-w-[420px]">
                  <h3
                    className="font-semibold text-[15px]"
                    style={{ color: "var(--vk-color-text)", margin: 0 }}
                  >
                    Belum Ada Link Detail Publik
                  </h3>
                  <p
                    className="bento-hint !text-[13px] mt-1"
                    style={{ margin: 0 }}
                  >
                    Buat link khusus untuk tiap klien, misalnya satu link dengan
                    Maps terkunci dan satu link dengan Maps terbuka untuk survei.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openCreateForm}
                  className="vk-btn vk-btn--primary vk-btn--lg mt-1"
                >
                  <Plus size={16} aria-hidden="true" />
                  <span>Buat Link Pertama</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5 sm:gap-3">
                {shares.map((item) => {
                  const layoutMeta = LAYOUT_META_BY_ID.get(item.layoutId);
                  const shareUrl = getPublicDetailShareUrl(item.shareId);
                  const displayName = item.label?.trim() || "Detail Publik";
                  const effectiveHideMaps =
                    typeof item.hideMaps === "boolean"
                      ? item.hideMaps
                      : defaults.projectHideMaps;
                  const itemShowBrochure = Boolean(item.showBrochure);
                  const isConfirmingDelete = confirmDeleteId === item.shareId;
                  const isDeleting = deletingId === item.shareId;
                  const isToggling = togglingId === item.shareId;
                  const isTogglingBrochure =
                    togglingBrochureId === item.shareId;
                  const isRenaming = renamingId === item.shareId;
                  const isSavingRename = savingRenameId === item.shareId;
                  const isCopied = copiedId === item.shareId;

                  return (
                    <article
                      key={item.shareId}
                      className="rounded-xl border p-3 sm:p-4 flex flex-col gap-2.5 sm:gap-3"
                      style={{
                        borderColor: "var(--vk-color-border)",
                        backgroundColor: "var(--vk-color-surface)",
                      }}
                    >
                      <div className="flex flex-col gap-1.5 min-w-0">
                        {isRenaming ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              void submitRename(item);
                            }}
                            className="flex flex-col gap-2 sm:flex-row sm:items-center"
                          >
                            <label
                              htmlFor={`rename-proj-link-${item.shareId}`}
                              className="sr-only"
                            >
                              Nama link detail
                            </label>
                            <input
                              id={`rename-proj-link-${item.shareId}`}
                              type="text"
                              autoFocus
                              maxLength={100}
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Escape") {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  e.nativeEvent.stopImmediatePropagation();
                                  cancelRename();
                                }
                              }}
                              placeholder="Misal: Survei Pak Budi, Lead IG..."
                              className="bento-input w-full sm:flex-1 !min-h-[38px]"
                            />
                            <div className="grid grid-cols-2 gap-1.5 sm:flex sm:shrink-0">
                              <button
                                type="submit"
                                disabled={isSavingRename}
                                className="vk-btn vk-btn--primary !min-h-[38px] !px-3 !text-[12.5px] justify-center"
                              >
                                {isSavingRename ? "Menyimpan..." : "Simpan"}
                              </button>
                              <button
                                type="button"
                                disabled={isSavingRename}
                                onClick={cancelRename}
                                className="vk-btn !min-h-[38px] !px-3 !text-[12.5px] justify-center"
                              >
                                Batal
                              </button>
                            </div>
                          </form>
                        ) : (
                          <div className="flex items-center justify-between gap-2 min-w-0">
                            <h3
                              className="font-semibold text-[14.5px] sm:text-[15px] leading-snug truncate"
                              style={{
                                color: "var(--vk-color-text)",
                                margin: 0,
                              }}
                            >
                              {displayName}
                            </h3>
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => startRename(item)}
                                className={
                                  item.label?.trim()
                                    ? "inline-flex shrink-0 min-h-[28px] items-center gap-1 rounded-full border border-black/15 dark:border-white/20 bg-transparent px-2.5 text-[11.5px] font-medium text-[#4A4640] dark:text-[#D5CFC6] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                                    : "inline-flex shrink-0 min-h-[28px] items-center gap-1 rounded-full border border-[#D9B866] dark:border-amber-700/70 bg-[#FEF3C7] dark:bg-[#3B2A0C] px-2.5 text-[11.5px] font-semibold text-[#7C4A03] dark:text-[#FDE68A] hover:brightness-95 cursor-pointer"
                                }
                              >
                                <Pencil size={11.5} aria-hidden="true" />
                                <span>
                                  {item.label?.trim()
                                    ? "Ganti Nama"
                                    : "+ Beri Nama"}
                                </span>
                              </button>
                              {!isConfirmingDelete ? (
                                <button
                                  type="button"
                                  aria-label={`Hapus link ${displayName}`}
                                  onClick={() => {
                                    setErrorMsg(null);
                                    setStatusMsg(null);
                                    setConfirmDeleteId(item.shareId);
                                  }}
                                  className="inline-flex sm:hidden shrink-0 min-h-[28px] items-center gap-1 rounded-full border border-red-200 dark:border-red-900/70 bg-[#FEF2F2] dark:bg-[#2A1414] px-2.5 text-[11.5px] font-medium text-[#991B1B] dark:text-[#FCA5A5] hover:brightness-95 cursor-pointer"
                                >
                                  <Trash2 size={11.5} aria-hidden="true" />
                                  <span>Hapus</span>
                                </button>
                              ) : null}
                            </div>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="bento-badge !min-h-[20px] !px-2 !py-0 !text-[11px]">
                            Gaya {layoutMeta?.code ?? "A"}
                            {layoutMeta ? ` · ${layoutMeta.name}` : ""}
                          </span>
                          {!hasMapsUrl ? (
                            <span className="bento-badge bento-badge--warn !min-h-[20px] !px-2 !py-0 !text-[11px] inline-flex items-center gap-1">
                              <MapPinOff size={11} aria-hidden="true" />
                              <span>Maps Belum Diinput</span>
                            </span>
                          ) : effectiveHideMaps ? (
                            <span className="bento-badge !min-h-[20px] !px-2 !py-0 !text-[11px] inline-flex items-center gap-1">
                              <MapPinOff size={11} aria-hidden="true" />
                              <span>Maps Terkunci</span>
                            </span>
                          ) : (
                            <span className="inline-flex min-h-[20px] items-center gap-1 rounded-full border border-[#D9B866] dark:border-amber-700/70 bg-[#FEF3C7] dark:bg-[#3B2A0C] px-2 text-[11px] font-semibold text-[#7C4A03] dark:text-[#FDE68A]">
                              <MapPin size={11} aria-hidden="true" />
                              <span>Maps Terbuka</span>
                            </span>
                          )}
                          <span
                            className={`bento-badge !min-h-[20px] !px-2 !py-0 !text-[11px] ${
                              itemShowBrochure
                                ? "bento-badge--ok"
                                : "bento-badge--warn"
                            }`}
                          >
                            {itemShowBrochure
                              ? "Brosur Aktif"
                              : "Brosur Nonaktif"}
                          </span>
                        </div>

                        {item.updatedAt ? (
                          <p
                            className="bento-hint !text-[11.5px] leading-snug"
                            style={{ margin: 0 }}
                          >
                            Diperbarui {formatShortDate(item.updatedAt)}
                          </p>
                        ) : null}
                      </div>

                      <code
                        title={shareUrl}
                        className="block truncate rounded-lg border border-black/10 dark:border-white/10 bg-[#F7F6F2] dark:bg-black/30 px-2.5 py-1.5 sm:py-2 text-[11.5px] sm:text-[12px]"
                      >
                        {shareUrl}
                      </code>

                      {isConfirmingDelete ? (
                        <div className="rounded-lg border border-red-200 bg-[#FEF2F2] px-3 py-2.5 text-[#7F1D1D] dark:border-red-900/70 dark:bg-[#2A1414] dark:text-[#FECACA] flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <span className="text-[12px] sm:text-[12.5px] font-medium leading-snug">
                            Hapus permanen link ini? Klien tidak akan bisa
                            membukanya lagi.
                          </span>
                          <div className="grid grid-cols-2 gap-1.5 sm:flex sm:items-center sm:gap-2 sm:shrink-0">
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteId(null)}
                              className="vk-btn !min-h-[38px] !px-3 !text-[12.5px] justify-center"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => void handleDeleteShare(item)}
                              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-[#991B1B] bg-[#B91C1C] px-3 text-[12.5px] font-semibold text-white hover:bg-[#991B1B] disabled:opacity-60 cursor-pointer"
                            >
                              <Trash2 size={14} aria-hidden="true" />
                              <span>
                                {isDeleting ? "Menghapus..." : "Ya, Hapus"}
                              </span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap sm:items-center sm:gap-2">
                          <a
                            href={`/publik/${item.shareId}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => {
                              if (isStandalonePwa()) {
                                e.preventDefault();
                                openInExternalBrowser(
                                  getPublicDetailShareUrl(item.shareId)
                                );
                              }
                            }}
                            className="order-2 sm:order-none vk-btn vk-btn--primary !min-h-[38px] sm:!min-h-[40px] !px-3 !text-[12.5px] justify-center"
                          >
                            <ExternalLink size={14} aria-hidden="true" />
                            <span>Buka</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => void handleCopyUrl(item.shareId)}
                            className="order-5 col-span-2 sm:col-span-1 sm:order-none vk-btn !min-h-[38px] sm:!min-h-[40px] !px-3 !text-[12.5px] justify-center"
                          >
                            {isCopied ? (
                              <Check size={14} aria-hidden="true" />
                            ) : (
                              <Copy size={14} aria-hidden="true" />
                            )}
                            <span>{isCopied ? "Tersalin" : "Salin"}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditForm(item)}
                            className="order-4 sm:order-none vk-btn !min-h-[38px] sm:!min-h-[40px] !px-3 !text-[12.5px] justify-center"
                          >
                            <Pencil size={14} aria-hidden="true" />
                            <span>Ubah</span>
                          </button>
                          <button
                            type="button"
                            disabled={isToggling}
                            onClick={() => void handleToggleMaps(item)}
                            className="order-1 sm:order-none vk-btn !min-h-[38px] sm:!min-h-[40px] !px-3 !text-[12.5px] justify-center"
                          >
                            {!hasMapsUrl || effectiveHideMaps ? (
                              <MapPin size={14} aria-hidden="true" />
                            ) : (
                              <MapPinOff size={14} aria-hidden="true" />
                            )}
                            <span>
                              {isToggling
                                ? "Memproses..."
                                : hasMapsUrl && !effectiveHideMaps
                                  ? "Kunci Maps"
                                  : "Buka Maps"}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={isTogglingBrochure}
                            onClick={() => void handleToggleBrochure(item)}
                            className="order-3 sm:order-none vk-btn !min-h-[38px] sm:!min-h-[40px] !px-3 !text-[12.5px] justify-center"
                          >
                            <FileText size={14} aria-hidden="true" />
                            <span>
                              {isTogglingBrochure
                                ? "Memproses..."
                                : itemShowBrochure
                                  ? "Tutup Brosur"
                                  : "Buka Brosur"}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setErrorMsg(null);
                              setStatusMsg(null);
                              setConfirmDeleteId(item.shareId);
                            }}
                            className="hidden sm:inline-flex sm:order-none vk-btn !min-h-[38px] sm:!min-h-[40px] !px-3 !text-[12.5px] !text-[#991B1B] dark:!text-[#FCA5A5] justify-center sm:ml-auto"
                          >
                            <Trash2 size={14} aria-hidden="true" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="rounded-xl border border-[#C6E3D5] bg-[#ECF6F1] px-3 py-2 text-[12px] sm:text-[12.5px] leading-snug text-[#134E3A] dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200 flex items-start gap-2">
              <Info
                size={15}
                className="mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <p className="m-0">
                {isEditing
                  ? "Perubahan hanya berlaku untuk link ini. Link lain yang sudah Anda buat tidak ikut berubah."
                  : "Link ini disimpan sebagai tautan baru yang terpisah. Link lama Anda tetap utuh dengan gaya dan pengaturan Maps masing-masing."}
              </p>
            </div>

            <div className="bento-field">
              <label className="bento-label" htmlFor="proj-share-label">
                1. Nama Link (Biar Mudah Diingat)
              </label>
              <input
                id="proj-share-label"
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Misal: Survei Pak Budi - Maps Aktif, Lead IG..."
                maxLength={100}
                className="bento-input"
              />
              <span className="bento-hint !text-[11.5px]" style={{ margin: 0 }}>
                Terserah Anda mau kasih nama apa agar mudah diingat. Hanya
                terlihat oleh Anda, tidak tampil di halaman klien.
              </span>
            </div>

            <div className="bento-field">
              <span className="bento-label">
                2. Pilih Gaya Tampilan (6 Pilihan A sampai F)
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {PUBLIC_PROJECT_LAYOUTS.map((layout) => {
                  const active = layoutId === layout.id;
                  return (
                    <button
                      key={layout.id}
                      type="button"
                      onClick={() => setLayoutId(layout.id)}
                      className={`rounded-xl p-2 text-left border cursor-pointer flex flex-col gap-1.5 transition ${
                        active
                          ? "border-[#134E3A] bg-[#134E3A]/[0.08] ring-2 ring-[#134E3A] dark:border-[#6EE7B7] dark:bg-emerald-950/60 dark:ring-2 dark:ring-[#6EE7B7]"
                          : "border-black/10 hover:border-black/25 dark:border-white/15 dark:bg-white/[0.02] dark:hover:border-white/35"
                      }`}
                      aria-pressed={active}
                    >
                      <PublicLayoutWireframe layoutId={layout.id} />
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[11.5px] font-semibold truncate">
                          {layout.code} · {layout.name}
                        </span>
                        {active ? (
                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#134E3A] px-1.5 py-0.5 text-[10px] font-bold text-white dark:bg-[#6EE7B7] dark:text-[#0B1F16]">
                            <Check size={10} strokeWidth={3} aria-hidden="true" />
                            <span>Dipilih</span>
                          </span>
                        ) : null}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="bento-field">
              <span className="bento-label">
                3. Tampilan Google Maps (Khusus Link Ini)
              </span>
              <div
                className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-2"
                role="group"
                aria-label="Pengaturan visibilitas Google Maps untuk link ini"
              >
                <button
                  type="button"
                  className="bento-chip justify-center !min-h-[40px]"
                  aria-pressed={hideMaps}
                  onClick={() => setHideMaps(true)}
                >
                  <MapPinOff size={14} aria-hidden="true" />
                  <span>Sembunyikan (Pop-up Sales)</span>
                </button>
                <button
                  type="button"
                  className="bento-chip justify-center !min-h-[40px]"
                  aria-pressed={!hideMaps}
                  onClick={handleSelectShowMaps}
                >
                  <MapPin size={14} aria-hidden="true" />
                  <span>Tampilkan Langsung</span>
                </button>
              </div>
              <span className="bento-hint !text-[11.5px]" style={{ margin: 0 }}>
                {!hasMapsUrl
                  ? "Link Google Maps belum diinput untuk perumahan ini. Tambahkan tautan di Ubah Data Perumahan sebelum mengaktifkan."
                  : hideMaps
                    ? "Aman untuk promosi umum: klik tombol Maps memunculkan pop-up kontak Anda."
                    : "Khusus klien survei: klik tombol Maps langsung membuka Google Maps. Anda bisa menonaktifkan link ini kapan saja."}
              </span>
            </div>

            <div className="bento-field">
              <span className="bento-label">
                4. Tampilan Brosur (Khusus Link Ini)
              </span>
              <div
                className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-2"
                role="group"
                aria-label="Pengaturan visibilitas brosur untuk link detail ini"
              >
                <button
                  type="button"
                  className="bento-chip justify-center !min-h-[40px]"
                  aria-pressed={!showBrochure}
                  onClick={() => setShowBrochure(false)}
                >
                  <FileText size={14} aria-hidden="true" />
                  <span>Sembunyikan Brosur</span>
                </button>
                <button
                  type="button"
                  className="bento-chip justify-center !min-h-[40px]"
                  aria-pressed={showBrochure}
                  onClick={handleSelectShowBrochure}
                >
                  <FileText size={14} aria-hidden="true" />
                  <span>Tampilkan Brosur</span>
                </button>
              </div>
              <span className="bento-hint !text-[11.5px]" style={{ margin: 0 }}>
                {!defaults.brochureId
                  ? "Anda belum membuat brosur untuk perumahan ini pada akun Anda. Susun dan simpan di Studio Brosur terlebih dahulu."
                  : showBrochure
                    ? "Tombol Brosur tampil dan dapat dibuka oleh klien dari link ini."
                    : "Default nonaktif: tombol Brosur disembunyikan dari link ini dan tautan brosur dari link ini diblokir. Tidak memengaruhi link lain."}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="bento-field">
                <label className="bento-label" htmlFor="proj-share-sales-name">
                  5. Nama Sales
                </label>
                <input
                  id="proj-share-sales-name"
                  className="bento-input"
                  value={salesName}
                  onChange={(e) => setSalesName(e.target.value)}
                  placeholder="Otomatis dari profil akun Anda"
                  maxLength={120}
                />
              </div>
              <div className="bento-field">
                <label className="bento-label" htmlFor="proj-share-wa">
                  Nomor WhatsApp Sales
                </label>
                <input
                  id="proj-share-wa"
                  className="bento-input"
                  type="tel"
                  inputMode="tel"
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  placeholder="Otomatis dari profil akun Anda"
                  maxLength={40}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </AccessibleModal>

    <AccessibleModal
      open={Boolean(readinessPopup)}
      onClose={() => setReadinessPopup(null)}
      title={readinessPopup?.title ?? "Perlu Dilengkapi"}
      maxWidth="520px"
      compactMobile
      closeOnBackdropClick={false}
      footer={
        <div className="flex w-full justify-end">
          <button
            type="button"
            onClick={() => setReadinessPopup(null)}
            className="vk-btn vk-btn--primary vk-btn--lg w-full sm:w-auto justify-center"
          >
            Mengerti
          </button>
        </div>
      }
    >
      {readinessPopup ? (
        <div className="flex flex-col gap-3.5">
          <div className="rounded-xl border border-[#D9B866] bg-[#FEF3C7] px-3 py-2.5 text-[#7C4A03] dark:border-amber-700/70 dark:bg-[#3B2A0C] dark:text-[#FDE68A] flex items-start gap-2.5">
            <AlertTriangle
              size={17}
              className="mt-0.5 shrink-0"
              aria-hidden="true"
            />
            <p className="m-0 text-[12.5px] sm:text-[13px] leading-relaxed">
              {readinessPopup.description}
            </p>
          </div>

          <ul className="m-0 list-none p-0 flex flex-col gap-1.5">
            {readinessPopup.missingMaps ? (
              <li className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-[#E6E1D8] bg-[#FAF8F5] px-3 py-2 dark:border-white/12 dark:bg-white/[0.04]">
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span
                    className="text-[12px] font-semibold inline-flex items-center gap-1"
                    style={{ color: "var(--vk-color-muted)" }}
                  >
                    <MapPinOff size={12.5} aria-hidden="true" />
                    <span>Google Maps Belum Diinput</span>
                  </span>
                  <span
                    className="text-[13px] font-medium leading-snug break-words"
                    style={{ color: "var(--vk-color-text)" }}
                  >
                    {projectName}
                  </span>
                </div>
                {onOpenEditProject ? (
                  <button
                    type="button"
                    onClick={() => {
                      setReadinessPopup(null);
                      onOpenEditProject();
                    }}
                    className="vk-btn shrink-0 !min-h-[44px] sm:!min-h-[34px] !px-3 !text-[12.5px] justify-center"
                  >
                    <MapPin size={14} aria-hidden="true" />
                    <span>Input Maps</span>
                  </button>
                ) : (
                  <Link
                    href={`/perumahan/${projectId}`}
                    onClick={() => {
                      setReadinessPopup(null);
                      onClose();
                    }}
                    className="vk-btn shrink-0 !min-h-[44px] sm:!min-h-[34px] !px-3 !text-[12.5px] justify-center"
                  >
                    <MapPin size={14} aria-hidden="true" />
                    <span>Input Maps</span>
                  </Link>
                )}
              </li>
            ) : null}

            {readinessPopup.missingBrochure ? (
              <li className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-[#E6E1D8] bg-[#FAF8F5] px-3 py-2 dark:border-white/12 dark:bg-white/[0.04]">
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span
                    className="text-[12px] font-semibold inline-flex items-center gap-1"
                    style={{ color: "var(--vk-color-muted)" }}
                  >
                    <FileText size={12.5} aria-hidden="true" />
                    <span>Brosur Belum Diset pada Akun Anda</span>
                  </span>
                  <span
                    className="text-[13px] font-medium leading-snug break-words"
                    style={{ color: "var(--vk-color-text)" }}
                  >
                    {projectName}
                  </span>
                </div>
                <Link
                  href={`/perumahan/${projectId}/brosur`}
                  onClick={() => {
                    setReadinessPopup(null);
                    onClose();
                  }}
                  className="vk-btn shrink-0 !min-h-[44px] sm:!min-h-[34px] !px-3 !text-[12.5px] justify-center"
                >
                  <FileText size={14} aria-hidden="true" />
                  <span>Atur Brosur</span>
                </Link>
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}
    </AccessibleModal>
    </>
  );
}
