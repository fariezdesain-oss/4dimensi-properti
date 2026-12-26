"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
  Search,
  Trash2,
} from "lucide-react";
import { PublicCatalogWireframe } from "@/components/public-catalog/PublicCatalogWireframe";
import { PublicLayoutWireframe } from "@/components/public-project/PublicLayoutWireframe";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import {
  isStandalonePwa,
  openInExternalBrowser,
  shouldPreopenBlankWindow,
} from "@/lib/external-browser";
import { formatHousingType, type HousingType } from "@/lib/format";
import type {
  MissingAssetProjectRef,
  ProjectShareReadiness,
  UserCatalogShareItem,
} from "@/lib/public-catalog";
import {
  buildWhatsappCatalogUrl,
  DEFAULT_PUBLIC_CATALOG_LAYOUT_ID,
  getPublicCatalogShareUrl,
  normalizePublicCatalogLayoutId,
  PUBLIC_CATALOG_LAYOUTS,
  type PublicCatalogLayoutId,
} from "@/lib/public-catalog-layouts";
import {
  DEFAULT_PUBLIC_LAYOUT_ID,
  normalizePublicLayoutId,
  PUBLIC_PROJECT_LAYOUTS,
  type PublicProjectLayoutId,
} from "@/lib/public-project-layouts";
import {
  OFFLINE_MUTATION_MESSAGE,
  useOnlineStatus,
} from "@/lib/use-online-status";
import { emitRealtimeDataUpdate } from "@/lib/use-realtime-sync";

export interface CatalogModalProjectOption {
  id: string;
  name: string;
  area: string;
  housingType: HousingType;
  status: "active" | "sold_out";
  unitsAvailable: number;
  unitsTotal: number;
  coverUrl: string | null;
}

interface PublicCatalogShareModalProps {
  open: boolean;
  onClose: () => void;
  projects: CatalogModalProjectOption[];
}

interface ListSharesApiPayload {
  shares?: UserCatalogShareItem[];
  projectReadiness?: Record<string, ProjectShareReadiness>;
  defaults?: {
    salesName: string | null;
    whatsappNumber: string | null;
  };
  currentUserName?: string | null;
  error?: string;
}

interface ReadinessPopupState {
  title: string;
  description: string;
  missingMaps: MissingAssetProjectRef[];
  missingBrochure: MissingAssetProjectRef[];
  canProceed: boolean;
  proceedLabel?: string;
  onProceed?: () => void;
}

interface SingleShareApiPayload {
  share?: UserCatalogShareItem;
  currentUserName?: string | null;
  error?: string;
}

const LAYOUT_META_BY_ID = new Map(
  PUBLIC_CATALOG_LAYOUTS.map((layout) => [layout.id, layout])
);
const DETAIL_LAYOUT_META_BY_ID = new Map(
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

function summarizeProjectNames(names: string[], count: number): string {
  if (names.length === 0) {
    return count > 0
      ? `${count} perumahan terpilih`
      : "Belum ada perumahan aktif";
  }
  const head = names.slice(0, 2).join(", ");
  const extra = names.length - 2;
  return extra > 0 ? `${head}, +${extra} lainnya` : head;
}

export function PublicCatalogShareModal({
  open,
  onClose,
  projects,
}: PublicCatalogShareModalProps) {
  const isOnline = useOnlineStatus();
  const projectsRef = useRef(projects);

  useEffect(() => {
    projectsRef.current = projects;
  }, [projects]);

  const [viewMode, setViewMode] = useState<"list" | "form">("list");
  const [editingCatalogId, setEditingCatalogId] = useState<string | null>(null);

  const [loadingList, setLoadingList] = useState(false);
  const [shares, setShares] = useState<UserCatalogShareItem[]>([]);
  const [projectReadiness, setProjectReadiness] = useState<
    Record<string, ProjectShareReadiness>
  >({});
  const [readinessPopup, setReadinessPopup] =
    useState<ReadinessPopupState | null>(null);
  const [ownerName, setOwnerName] = useState<string | null>(null);
  const [defaults, setDefaults] = useState<{
    salesName: string | null;
    whatsappNumber: string | null;
  }>({ salesName: null, whatsappNumber: null });

  const [allProjects, setAllProjects] = useState<CatalogModalProjectOption[]>(
    []
  );
  const [loadingProjects, setLoadingProjects] = useState(false);

  const [saving, setSaving] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [savingRenameId, setSavingRenameId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [togglingMapsId, setTogglingMapsId] = useState<string | null>(null);
  const [togglingBrochureId, setTogglingBrochureId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // State form buat / ubah link
  const [layoutId, setLayoutId] = useState<PublicCatalogLayoutId>(
    DEFAULT_PUBLIC_CATALOG_LAYOUT_ID
  );
  const [detailLayoutId, setDetailLayoutId] = useState<PublicProjectLayoutId>(
    DEFAULT_PUBLIC_LAYOUT_ID
  );
  const [hideMaps, setHideMaps] = useState<boolean>(true);
  const [showBrochure, setShowBrochure] = useState<boolean>(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [label, setLabel] = useState("");
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [salesName, setSalesName] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (!open) {
      const resetTimer = window.setTimeout(() => {
        setShares([]);
        setProjectReadiness({});
        setReadinessPopup(null);
        setOwnerName(null);
      }, 0);
      return () => {
        window.clearTimeout(resetTimer);
      };
    }
    let cancelled = false;

    const timer = window.setTimeout(() => {
      setViewMode("list");
      setEditingCatalogId(null);
      setRenamingId(null);
      setRenameDraft("");
      setConfirmDeleteId(null);
      setCopiedId(null);
      setErrorMsg(null);
      setStatusMsg(null);
      setLoadingList(true);
      setLoadingProjects(true);

      void (async () => {
        try {
          const [listRes, projectsRes] = await Promise.all([
            fetch("/api/catalog/public-share", { cache: "no-store" }),
            fetch("/api/projects", { cache: "no-store" }),
          ]);

          if (!cancelled && projectsRes.ok) {
            const pData = (await projectsRes.json()) as {
              projects?: CatalogModalProjectOption[];
            };
            if (Array.isArray(pData.projects)) {
              setAllProjects(pData.projects);
            } else {
              setAllProjects(projectsRef.current);
            }
          } else if (!cancelled) {
            setAllProjects(projectsRef.current);
          }

          if (!cancelled && listRes.ok) {
            const data = (await listRes.json()) as ListSharesApiPayload;
            setShares(Array.isArray(data.shares) ? data.shares : []);
            setProjectReadiness(
              data.projectReadiness && typeof data.projectReadiness === "object"
                ? data.projectReadiness
                : {}
            );
            setOwnerName(data.currentUserName ?? data.defaults?.salesName ?? null);
            setDefaults({
              salesName:
                data.defaults?.salesName ?? data.currentUserName ?? null,
              whatsappNumber: data.defaults?.whatsappNumber ?? null,
            });
          } else if (!cancelled) {
            const errData = (await listRes.json().catch(() => ({}))) as {
              error?: string;
            };
            setErrorMsg(
              errData.error ?? "Gagal memuat daftar tautan katalog publik."
            );
          }
        } catch {
          if (!cancelled) {
            setAllProjects(projectsRef.current);
            setErrorMsg(
              "Tidak dapat terhubung ke server. Periksa koneksi internet Anda."
            );
          }
        } finally {
          if (!cancelled) {
            setLoadingList(false);
            setLoadingProjects(false);
          }
        }
      })();
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open]);

  const projectOptions = allProjects.length > 0 ? allProjects : projects;

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return projectOptions;
    return projectOptions.filter(
      (p) =>
        p.name.toLowerCase().includes(q) || p.area.toLowerCase().includes(q)
    );
  }, [projectOptions, searchQuery]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const validSelectedIds = useMemo(
    () => selectedIds.filter((id) => projectOptions.some((p) => p.id === id)),
    [projectOptions, selectedIds]
  );
  const validSelectedCount = validSelectedIds.length;

  function evaluateReadiness(
    projectIds: string[],
    checkMaps: boolean,
    checkBrochure: boolean,
    fallbackItem?: UserCatalogShareItem
  ) {
    const missingMaps: MissingAssetProjectRef[] = [];
    const missingBrochure: MissingAssetProjectRef[] = [];
    const seen = new Set<string>();
    const uniqueIds: string[] = [];
    for (const id of projectIds) {
      if (!seen.has(id)) {
        seen.add(id);
        uniqueIds.push(id);
      }
    }

    const fallbackMissingMaps = new Set(
      (fallbackItem?.missingMapsProjects ?? []).map((p) => p.id)
    );
    const fallbackMissingBrochure = new Set(
      (fallbackItem?.missingBrochureProjects ?? []).map((p) => p.id)
    );

    let evaluatedCount = 0;

    for (const id of uniqueIds) {
      const readiness = projectReadiness[id];
      const fallbackName =
        readiness?.name ||
        projectOptions.find((p) => p.id === id)?.name ||
        fallbackItem?.missingMapsProjects?.find((p) => p.id === id)?.name ||
        fallbackItem?.missingBrochureProjects?.find((p) => p.id === id)?.name;
      if (!fallbackName) continue;
      evaluatedCount += 1;

      if (checkMaps) {
        const hasMaps = readiness
          ? readiness.hasMaps
          : fallbackItem
            ? !fallbackMissingMaps.has(id)
            : true;
        if (!hasMaps) {
          missingMaps.push({ id, name: fallbackName });
        }
      }

      if (checkBrochure) {
        const hasBrochure = readiness
          ? readiness.hasBrochure
          : fallbackItem
            ? !fallbackMissingBrochure.has(id)
            : true;
        if (!hasBrochure) {
          missingBrochure.push({ id, name: fallbackName });
        }
      }
    }

    const totalCount = evaluatedCount;
    return {
      totalCount,
      missingMaps,
      missingBrochure,
      readyMapsCount: Math.max(0, totalCount - missingMaps.length),
      readyBrochureCount: Math.max(0, totalCount - missingBrochure.length),
    };
  }

  function buildReadinessTitle(
    hasMissingMaps: boolean,
    hasMissingBrochure: boolean
  ): string {
    if (hasMissingMaps && hasMissingBrochure) {
      return "Perlu Dilengkapi: Google Maps & Brosur";
    }
    if (hasMissingMaps) {
      return "Google Maps Belum Lengkap";
    }
    return "Brosur Belum Diset";
  }

  function handleSelectShowMaps() {
    if (validSelectedCount === 0) {
      setHideMaps(false);
      return;
    }
    const check = evaluateReadiness(validSelectedIds, true, false);
    if (check.missingMaps.length === 0) {
      setHideMaps(false);
      return;
    }
    const canProceed = check.readyMapsCount > 0;
    setReadinessPopup({
      title: "Google Maps Belum Lengkap",
      description: canProceed
        ? `${check.missingMaps.length} dari ${check.totalCount} perumahan belum diinput tautan Google Maps. Hanya ${check.readyMapsCount} perumahan yang siap membuka Maps.`
        : `Semua perumahan terpilih (${check.totalCount}) belum diinput tautan Google Maps. Lengkapi minimal 1 perumahan terlebih dahulu sebelum membuka akses Maps.`,
      missingMaps: check.missingMaps,
      missingBrochure: [],
      canProceed,
      proceedLabel: canProceed
        ? `Tetap Aktifkan (${check.readyMapsCount} Siap)`
        : undefined,
      onProceed: canProceed
        ? () => {
            setReadinessPopup(null);
            setHideMaps(false);
          }
        : undefined,
    });
  }

  function handleSelectShowBrochure() {
    if (validSelectedCount === 0) {
      setShowBrochure(true);
      return;
    }
    const check = evaluateReadiness(validSelectedIds, false, true);
    if (check.missingBrochure.length === 0) {
      setShowBrochure(true);
      return;
    }
    const canProceed = check.readyBrochureCount > 0;
    setReadinessPopup({
      title: "Brosur Belum Diset",
      description: canProceed
        ? `${check.missingBrochure.length} dari ${check.totalCount} perumahan belum memiliki desain brosur pada akun Anda. Hanya ${check.readyBrochureCount} perumahan yang akan menampilkan tombol Brosur.`
        : `Semua perumahan terpilih (${check.totalCount}) belum memiliki desain brosur pada akun Anda. Susun dan simpan minimal 1 brosur di Studio Brosur terlebih dahulu.`,
      missingMaps: [],
      missingBrochure: check.missingBrochure,
      canProceed,
      proceedLabel: canProceed
        ? `Tetap Aktifkan (${check.readyBrochureCount} Siap)`
        : undefined,
      onProceed: canProceed
        ? () => {
            setReadinessPopup(null);
            setShowBrochure(true);
          }
        : undefined,
    });
  }

  function openCreateForm() {
    setErrorMsg(null);
    setStatusMsg(null);
    setRenamingId(null);
    setConfirmDeleteId(null);
    setEditingCatalogId(null);
    setLayoutId(DEFAULT_PUBLIC_CATALOG_LAYOUT_ID);
    setDetailLayoutId(DEFAULT_PUBLIC_LAYOUT_ID);
    setHideMaps(true);
    setShowBrochure(false);
    setSelectedIds([]);
    setLabel("");
    setTitle("");
    setSubtitle("");
    setSalesName(defaults.salesName ?? "");
    setWhatsappNumber(defaults.whatsappNumber ?? "");
    setSearchQuery("");
    setViewMode("form");
  }

  function openEditForm(item: UserCatalogShareItem) {
    setErrorMsg(null);
    setStatusMsg(null);
    setRenamingId(null);
    setConfirmDeleteId(null);
    setEditingCatalogId(item.catalogId);
    setLayoutId(normalizePublicCatalogLayoutId(item.layoutId));
    setDetailLayoutId(
      item.detailLayoutId
        ? normalizePublicLayoutId(item.detailLayoutId)
        : DEFAULT_PUBLIC_LAYOUT_ID
    );
    setHideMaps(item.hideMaps !== false);
    setShowBrochure(Boolean(item.showBrochure));
    setSelectedIds(item.selectedProjectIds ?? []);
    setLabel(item.label ?? "");
    setTitle(item.title ?? "");
    setSubtitle(item.subtitle ?? "");
    setSalesName(item.salesName ?? defaults.salesName ?? "");
    setWhatsappNumber(item.whatsappNumber ?? defaults.whatsappNumber ?? "");
    setSearchQuery("");
    setViewMode("form");
  }

  function backToList() {
    setErrorMsg(null);
    setEditingCatalogId(null);
    setSearchQuery("");
    setViewMode("list");
  }

  function toggleProject(id: string) {
    setErrorMsg(null);
    setStatusMsg(null);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function handleSelectAllActive() {
    setErrorMsg(null);
    setStatusMsg(null);
    const activeIds = projectOptions
      .filter((p) => p.status === "active")
      .map((p) => p.id);
    setSelectedIds(activeIds);
  }

  function handleClearSelection() {
    setErrorMsg(null);
    setStatusMsg(null);
    setSelectedIds([]);
  }

  function saveCatalog(openAfterSave: boolean) {
    setErrorMsg(null);
    setStatusMsg(null);

    if (!isOnline) {
      setErrorMsg(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    if (validSelectedCount === 0) {
      setErrorMsg(
        "Pilih minimal 1 perumahan terlebih dahulu sebelum menyimpan tautan katalog."
      );
      return;
    }

    const checkMaps = !hideMaps;
    const checkBrochure = showBrochure;
    if (checkMaps || checkBrochure) {
      const check = evaluateReadiness(
        validSelectedIds,
        checkMaps,
        checkBrochure
      );
      const hasMissingMaps = check.missingMaps.length > 0;
      const hasMissingBrochure = check.missingBrochure.length > 0;
      if (hasMissingMaps || hasMissingBrochure) {
        const mapsBlocked = checkMaps && check.readyMapsCount === 0;
        const brochureBlocked = checkBrochure && check.readyBrochureCount === 0;
        const canProceed = !mapsBlocked && !brochureBlocked;

        const parts: string[] = [];
        if (hasMissingMaps) {
          parts.push(
            mapsBlocked
              ? `semua ${check.totalCount} perumahan belum memiliki Google Maps`
              : `${check.missingMaps.length} perumahan belum memiliki Google Maps (${check.readyMapsCount} siap)`
          );
        }
        if (hasMissingBrochure) {
          parts.push(
            brochureBlocked
              ? `semua ${check.totalCount} perumahan belum memiliki brosur di akun Anda`
              : `${check.missingBrochure.length} perumahan belum memiliki brosur di akun Anda (${check.readyBrochureCount} siap)`
          );
        }

        setReadinessPopup({
          title: buildReadinessTitle(hasMissingMaps, hasMissingBrochure),
          description: canProceed
            ? `Sebagian perumahan terpilih belum lengkap: ${parts.join(" dan ")}. Anda tetap dapat menyimpan dan mengaktifkan untuk perumahan yang sudah siap.`
            : `Aktivasi ditahan karena ${parts.join(" dan ")}. Lengkapi terlebih dahulu atau ubah pengaturan ke Sembunyikan sebelum menyimpan.`,
          missingMaps: check.missingMaps,
          missingBrochure: check.missingBrochure,
          canProceed,
          proceedLabel: canProceed ? "Tetap Simpan & Aktifkan" : undefined,
          onProceed: canProceed
            ? () => {
                setReadinessPopup(null);
                void executeSaveCatalog(openAfterSave);
              }
            : undefined,
        });
        return;
      }
    }

    void executeSaveCatalog(openAfterSave);
  }

  async function executeSaveCatalog(openAfterSave: boolean) {
    setErrorMsg(null);
    setStatusMsg(null);

    if (!isOnline) {
      setErrorMsg(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    if (validSelectedCount === 0) {
      setErrorMsg(
        "Pilih minimal 1 perumahan terlebih dahulu sebelum menyimpan tautan katalog."
      );
      return;
    }

    setSaving(true);
    const popup =
      openAfterSave && shouldPreopenBlankWindow()
        ? window.open("about:blank", "_blank")
        : null;
    try {
      const validIdSet = new Set(projectOptions.map((p) => p.id));
      const cleanIds = selectedIds.filter((id) => validIdSet.has(id));
      const isEditing = editingCatalogId !== null;
      const endpoint = isEditing
        ? `/api/catalog/public-share/${editingCatalogId}`
        : "/api/catalog/public-share";

      const res = await fetch(endpoint, {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          layoutId,
          detailLayoutId,
          hideMaps,
          showBrochure,
          selectedProjectIds: cleanIds,
          label: label.trim() || null,
          title: title.trim() || null,
          subtitle: subtitle.trim() || null,
          salesName: salesName.trim() || null,
          whatsappNumber: whatsappNumber.trim() || null,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as SingleShareApiPayload;
      if (!res.ok || !data.share?.catalogId) {
        if (popup) {
          popup.close();
        }
        setErrorMsg(
          data.error ?? "Gagal menyimpan tautan katalog publik. Coba lagi."
        );
        return;
      }

      const saved = data.share;
      setShares((prev) => {
        if (isEditing) {
          return [
            saved,
            ...prev.filter((item) => item.catalogId !== saved.catalogId),
          ];
        }
        return [saved, ...prev];
      });
      setDefaults({
        salesName: saved.salesName ?? defaults.salesName,
        whatsappNumber: saved.whatsappNumber ?? defaults.whatsappNumber,
      });

      const displayName =
        saved.label?.trim() || saved.title?.trim() || "Katalog Perumahan";
      setStatusMsg(
        isEditing
          ? `Tautan "${displayName}" diperbarui tanpa memengaruhi link lain.`
          : `Tautan baru "${displayName}" dibuat (${saved.selectedProjectIds.length} perumahan). Link lama Anda tetap aktif dan tidak berubah.`
      );
      setEditingCatalogId(null);
      setViewMode("list");
      emitRealtimeDataUpdate();

      if (openAfterSave) {
        openInExternalBrowser(getPublicCatalogShareUrl(saved.catalogId), {
          preopenedWindow: popup,
        });
      } else if (popup) {
        popup.close();
      }
    } catch {
      if (popup) {
        popup.close();
      }
      setErrorMsg(
        "Koneksi terputus saat menyimpan katalog publik. Coba lagi saat online."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteShare(item: UserCatalogShareItem) {
    setErrorMsg(null);
    setStatusMsg(null);

    if (!isOnline) {
      setErrorMsg(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    setDeletingId(item.catalogId);
    try {
      const res = await fetch(`/api/catalog/public-share/${item.catalogId}`, {
        method: "DELETE",
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setErrorMsg(
          data.error ?? "Gagal menghapus tautan katalog publik. Coba lagi."
        );
        return;
      }

      setShares((prev) =>
        prev.filter((row) => row.catalogId !== item.catalogId)
      );
      setConfirmDeleteId(null);
      const displayName =
        item.label?.trim() || item.title?.trim() || "Katalog Perumahan";
      setStatusMsg(
        `Tautan "${displayName}" telah dihapus dan tidak lagi dapat diakses klien.`
      );
    } catch {
      setErrorMsg(
        "Koneksi terputus saat menghapus tautan. Coba lagi saat online."
      );
    } finally {
      setDeletingId(null);
    }
  }

  function startRename(item: UserCatalogShareItem) {
    setErrorMsg(null);
    setStatusMsg(null);
    setConfirmDeleteId(null);
    setRenamingId(item.catalogId);
    setRenameDraft(item.label ?? "");
  }

  function cancelRename() {
    if (savingRenameId) return;
    setRenamingId(null);
    setRenameDraft("");
  }

  async function submitRename(item: UserCatalogShareItem) {
    setErrorMsg(null);
    setStatusMsg(null);

    if (!isOnline) {
      setErrorMsg(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    const cleanLabel = renameDraft.trim() || null;
    setSavingRenameId(item.catalogId);
    try {
      const res = await fetch(`/api/catalog/public-share/${item.catalogId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: cleanLabel }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        label?: string | null;
        updatedAt?: string;
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(
          data.error ?? "Gagal menyimpan nama link katalog. Coba lagi."
        );
        return;
      }

      setShares((prev) =>
        prev.map((row) =>
          row.catalogId === item.catalogId
            ? {
                ...row,
                label: data.label ?? cleanLabel,
                updatedAt: data.updatedAt ?? row.updatedAt,
              }
            : row
        )
      );
      setRenamingId(null);
      setRenameDraft("");
      setStatusMsg(
        cleanLabel
          ? `Nama link berhasil disimpan sebagai "${cleanLabel}".`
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

  function handleToggleMaps(item: UserCatalogShareItem) {
    setErrorMsg(null);
    setStatusMsg(null);

    if (!isOnline) {
      setErrorMsg(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    const nextHideMaps = !(item.hideMaps !== false);
    if (!nextHideMaps) {
      const check = evaluateReadiness(
        item.selectedProjectIds,
        true,
        false,
        item
      );
      if (check.missingMaps.length > 0) {
        const canProceed = check.readyMapsCount > 0;
        setReadinessPopup({
          title: "Google Maps Belum Lengkap",
          description: canProceed
            ? `${check.missingMaps.length} dari ${check.totalCount} perumahan pada link ini belum diinput Google Maps. Hanya ${check.readyMapsCount} perumahan yang siap membuka Maps.`
            : `Semua perumahan (${check.totalCount}) pada link ini belum diinput tautan Google Maps. Lengkapi minimal 1 perumahan terlebih dahulu.`,
          missingMaps: check.missingMaps,
          missingBrochure: [],
          canProceed,
          proceedLabel: canProceed
            ? `Tetap Aktifkan (${check.readyMapsCount} Siap)`
            : undefined,
          onProceed: canProceed
            ? () => {
                setReadinessPopup(null);
                void executeToggleMaps(item, false);
              }
            : undefined,
        });
        return;
      }
    }

    void executeToggleMaps(item, nextHideMaps);
  }

  async function executeToggleMaps(
    item: UserCatalogShareItem,
    nextHideMaps: boolean
  ) {
    setTogglingMapsId(item.catalogId);
    try {
      const res = await fetch(`/api/catalog/public-share/${item.catalogId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hideMaps: nextHideMaps }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        hideMaps?: boolean;
        updatedAt?: string;
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(
          data.error ?? "Gagal mengubah status Google Maps katalog. Coba lagi."
        );
        return;
      }

      const resolvedHideMaps =
        typeof data.hideMaps === "boolean" ? data.hideMaps : nextHideMaps;
      setShares((prev) =>
        prev.map((row) =>
          row.catalogId === item.catalogId
            ? {
                ...row,
                hideMaps: resolvedHideMaps,
                updatedAt: data.updatedAt ?? row.updatedAt,
              }
            : row
        )
      );
      const displayName =
        item.label?.trim() || item.title?.trim() || "Katalog Perumahan";
      setStatusMsg(
        resolvedHideMaps
          ? `Google Maps pada "${displayName}" dikunci (muncul pop-up hubungi Anda).`
          : `Google Maps pada "${displayName}" dibuka langsung untuk link katalog ini.`
      );
      emitRealtimeDataUpdate();
    } catch {
      setErrorMsg(
        "Koneksi terputus saat mengubah status Google Maps. Coba lagi saat online."
      );
    } finally {
      setTogglingMapsId(null);
    }
  }

  function handleToggleBrochure(item: UserCatalogShareItem) {
    setErrorMsg(null);
    setStatusMsg(null);

    if (!isOnline) {
      setErrorMsg(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    const nextShowBrochure = !Boolean(item.showBrochure);
    if (nextShowBrochure) {
      const check = evaluateReadiness(
        item.selectedProjectIds,
        false,
        true,
        item
      );
      if (check.missingBrochure.length > 0) {
        const canProceed = check.readyBrochureCount > 0;
        setReadinessPopup({
          title: "Brosur Belum Diset",
          description: canProceed
            ? `${check.missingBrochure.length} dari ${check.totalCount} perumahan pada link ini belum memiliki desain brosur di akun Anda. Hanya ${check.readyBrochureCount} perumahan yang akan menampilkan tombol Brosur.`
            : `Semua perumahan (${check.totalCount}) pada link ini belum memiliki desain brosur di akun Anda. Susun dan simpan minimal 1 brosur di Studio Brosur terlebih dahulu.`,
          missingMaps: [],
          missingBrochure: check.missingBrochure,
          canProceed,
          proceedLabel: canProceed
            ? `Tetap Aktifkan (${check.readyBrochureCount} Siap)`
            : undefined,
          onProceed: canProceed
            ? () => {
                setReadinessPopup(null);
                void executeToggleBrochure(item, true);
              }
            : undefined,
        });
        return;
      }
    }

    void executeToggleBrochure(item, nextShowBrochure);
  }

  async function executeToggleBrochure(
    item: UserCatalogShareItem,
    nextShowBrochure: boolean
  ) {
    setTogglingBrochureId(item.catalogId);
    try {
      const res = await fetch(`/api/catalog/public-share/${item.catalogId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ showBrochure: nextShowBrochure }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        showBrochure?: boolean;
        updatedAt?: string;
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(
          data.error ?? "Gagal mengubah status brosur katalog. Coba lagi."
        );
        return;
      }

      const resolvedShowBrochure =
        typeof data.showBrochure === "boolean"
          ? data.showBrochure
          : nextShowBrochure;
      setShares((prev) =>
        prev.map((row) =>
          row.catalogId === item.catalogId
            ? {
                ...row,
                showBrochure: resolvedShowBrochure,
                updatedAt: data.updatedAt ?? row.updatedAt,
              }
            : row
        )
      );
      const displayName =
        item.label?.trim() || item.title?.trim() || "Katalog Perumahan";
      setStatusMsg(
        resolvedShowBrochure
          ? `Fitur brosur pada "${displayName}" diaktifkan untuk link katalog ini.`
          : `Fitur brosur pada "${displayName}" disembunyikan dari link katalog ini.`
      );
      emitRealtimeDataUpdate();
    } catch {
      setErrorMsg(
        "Koneksi terputus saat mengubah status brosur. Coba lagi saat online."
      );
    } finally {
      setTogglingBrochureId(null);
    }
  }

  async function handleCopyUrl(catalogId: string) {
    const url = getPublicCatalogShareUrl(catalogId);
    setErrorMsg(null);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(catalogId);
      setStatusMsg("Tautan katalog publik disalin ke papan klip.");
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === catalogId ? null : prev));
      }, 2200);
    } catch {
      setStatusMsg("Salin tautan secara manual dari kotak URL di kartu.");
    }
  }

  const ownerWaPreview = buildWhatsappCatalogUrl({
    whatsappNumber,
    message: "Halo, saya tertarik dengan katalog perumahan ini.",
  });

  const isEditing = editingCatalogId !== null;
  const modalTitle =
    viewMode === "list"
      ? "Manajemen Link Publik Katalog"
      : isEditing
        ? "Ubah Link Katalog Publik"
        : "Buat Link Katalog Baru";

  return (
    <>
    <AccessibleModal
      open={open}
      onClose={() => {
        if (
          !readinessPopup &&
          !saving &&
          !deletingId &&
          !savingRenameId &&
          !togglingMapsId &&
          !togglingBrochureId
        ) {
          onClose();
        }
      }}
      title={modalTitle}
      maxWidth="820px"
      compactMobile
      closeOnBackdropClick={false}
      footer={
        viewMode === "list" ? (
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span className="bento-hint !text-[12px]" style={{ margin: 0 }}>
              {shares.length > 0
                ? `${shares.length} link katalog privat${ownerName ? ` (akun ${ownerName})` : " milik akun Anda"}`
                : `Belum ada link katalog${ownerName ? ` (akun ${ownerName})` : ""}`}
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
                onClick={() => void saveCatalog(false)}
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
                onClick={() => void saveCatalog(true)}
                className="vk-btn vk-btn--primary vk-btn--lg col-span-2 w-full justify-center !min-h-[42px] !px-3 !text-[13.5px] sm:col-span-1 sm:w-auto sm:!min-h-[44px] sm:!px-4 sm:!text-sm"
              >
                <ExternalLink size={16} aria-hidden="true" />
                <span>
                  {saving ? "Menyimpan..." : "Simpan & Buka Katalog"}
                </span>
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
                Setiap link bersifat mandiri: gaya katalog, gaya detail
                perumahan, status <strong>Google Maps</strong>, dan tombol{" "}
                <strong>Brosur</strong> dapat diatur terpisah per link tanpa
                mengubah link lain maupun link detail perumahan mandiri.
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
                <p
                  className="bento-muted !text-[13.5px]"
                  style={{ margin: 0 }}
                >
                  Memuat daftar tautan katalog publik...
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
                <div className="max-w-[440px]">
                  <h3
                    className="font-semibold text-[15px]"
                    style={{ color: "var(--vk-color-text)", margin: 0 }}
                  >
                    Belum Ada Link Katalog Publik
                  </h3>
                  <p
                    className="bento-hint !text-[13px] mt-1"
                    style={{ margin: 0 }}
                  >
                    Buat link pertama sesuai pilihan perumahan dan gaya katalog
                    yang ingin dikirim ke klien.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openCreateForm}
                  className="vk-btn vk-btn--primary vk-btn--lg mt-1"
                >
                  <Plus size={16} aria-hidden="true" />
                  <span>Buat Link Katalog Pertama</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5 sm:gap-3">
                {shares.map((item) => {
                  const layoutMeta = LAYOUT_META_BY_ID.get(item.layoutId);
                  const detailLayoutMeta = item.detailLayoutId
                    ? DETAIL_LAYOUT_META_BY_ID.get(item.detailLayoutId)
                    : null;
                  const itemHideMaps = item.hideMaps !== false;
                  const itemShowBrochure = Boolean(item.showBrochure);
                  const isTogglingMaps = togglingMapsId === item.catalogId;
                  const isTogglingBrochure =
                    togglingBrochureId === item.catalogId;
                  const shareUrl = getPublicCatalogShareUrl(item.catalogId);
                  const displayName =
                    item.label?.trim() ||
                    item.title?.trim() ||
                    "Katalog Perumahan";
                  const isConfirmingDelete = confirmDeleteId === item.catalogId;
                  const isDeleting = deletingId === item.catalogId;
                  const isRenaming = renamingId === item.catalogId;
                  const isSavingRename = savingRenameId === item.catalogId;
                  const isCopied = copiedId === item.catalogId;

                  return (
                    <article
                      key={item.catalogId}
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
                              htmlFor={`rename-link-${item.catalogId}`}
                              className="sr-only"
                            >
                              Nama link katalog
                            </label>
                            <input
                              id={`rename-link-${item.catalogId}`}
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
                              placeholder="Beri nama link, misal: Pak Andi, Lead IG..."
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
                                    setConfirmDeleteId(item.catalogId);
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
                            Katalog: Gaya {layoutMeta?.code ?? "A"}
                            {layoutMeta ? ` · ${layoutMeta.name}` : ""}
                          </span>
                          <span className="bento-badge !min-h-[20px] !px-2 !py-0 !text-[11px]">
                            {detailLayoutMeta
                              ? `Detail: Gaya ${detailLayoutMeta.code} · ${detailLayoutMeta.name}`
                              : "Detail: Bawaan"}
                          </span>
                          <span className="bento-badge bento-badge--ok !min-h-[20px] !px-2 !py-0 !text-[11px]">
                            {item.selectedProjectIds.length} perumahan
                          </span>
                          <span
                            className={`bento-badge !min-h-[20px] !px-2 !py-0 !text-[11px] ${
                              itemHideMaps
                                ? "bento-badge--warn"
                                : "bento-badge--ok"
                            }`}
                          >
                            {itemHideMaps ? "Maps Terkunci" : "Maps Terbuka"}
                          </span>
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

                        {item.label && item.title ? (
                          <p
                            className="bento-hint !text-[11.5px] truncate"
                            style={{ margin: 0 }}
                          >
                            Judul publik: {item.title}
                          </p>
                        ) : null}

                        <p
                          className="bento-hint !text-[12px] leading-snug"
                          style={{ margin: 0 }}
                        >
                          {summarizeProjectNames(
                            item.selectedProjectNames,
                            item.selectedProjectIds.length
                          )}
                          {item.updatedAt
                            ? ` · ${formatShortDate(item.updatedAt)}`
                            : ""}
                        </p>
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
                            Hapus link ini? Klien tidak akan bisa membuka
                            katalog maupun detail dari link ini lagi.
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
                            href={`/katalog/${item.catalogId}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => {
                              if (isStandalonePwa()) {
                                e.preventDefault();
                                openInExternalBrowser(
                                  getPublicCatalogShareUrl(item.catalogId)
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
                            onClick={() => void handleCopyUrl(item.catalogId)}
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
                            disabled={isTogglingMaps}
                            onClick={() => void handleToggleMaps(item)}
                            className="order-1 sm:order-none vk-btn !min-h-[38px] sm:!min-h-[40px] !px-3 !text-[12.5px] justify-center"
                          >
                            {itemHideMaps ? (
                              <MapPin size={14} aria-hidden="true" />
                            ) : (
                              <MapPinOff size={14} aria-hidden="true" />
                            )}
                            <span>
                              {isTogglingMaps
                                ? "Memproses..."
                                : itemHideMaps
                                  ? "Buka Maps"
                                  : "Kunci Maps"}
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
                              setConfirmDeleteId(item.catalogId);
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
          <div className="flex flex-col gap-3.5 sm:gap-5">
            <div className="rounded-xl border border-[#C6E3D5] bg-[#ECF6F1] px-3 py-2 sm:px-3.5 sm:py-2.5 text-[11.5px] sm:text-[12.5px] leading-snug sm:leading-relaxed text-[#134E3A] dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200 flex items-start gap-2 sm:gap-2.5">
              <Info
                size={15}
                className="mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <p className="m-0">
                {isEditing
                  ? "Perubahan hanya berlaku untuk link katalog ini. Alamat URL tetap sama sehingga klien tidak kehilangan akses."
                  : "Link ini akan disimpan sebagai tautan baru yang terpisah. Link katalog yang sudah Anda kirim ke klien lain tidak akan berubah."}
              </p>
            </div>

            {/* Langkah 1: Nama Link (Biar Mudah Diingat) */}
            <section className="bento-field">
              <label
                className="bento-label !text-[13px] sm:!text-[13.5px]"
                htmlFor="catalog-client-label"
              >
                1. Nama Link (Biar Mudah Diingat)
              </label>
              <input
                id="catalog-client-label"
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Misal: Pak Andi - Subsidi, Lead IG Bu Sari, Promo Mertoyudan..."
                maxLength={100}
                className="bento-input !min-h-[40px] sm:!min-h-[44px] !text-[13.5px] sm:!text-sm"
              />
              <span
                className="bento-hint !text-[11px] sm:!text-[11.5px] !leading-snug"
                style={{ margin: 0 }}
              >
                Terserah Anda mau kasih nama apa agar mudah diingat. Hanya
                terlihat oleh Anda, tidak tampil di halaman klien.
              </span>
            </section>

            {/* Langkah 2: Pemilihan Wajib Perumahan */}
            <section className="flex flex-col gap-2 sm:gap-2.5">
              <div className="flex flex-col gap-1">
                <div className="flex items-start justify-between gap-2">
                  <h3
                    className="font-semibold text-[13.5px] sm:text-[14.5px] leading-snug"
                    style={{ color: "var(--vk-color-text)", margin: 0 }}
                  >
                    2. Pilih Perumahan yang Ditampilkan (Wajib)
                  </h3>
                  <span
                    className={`bento-badge shrink-0 !text-[11px] !px-2 !py-0.5 ${
                      validSelectedCount > 0
                        ? "bento-badge--ok"
                        : "bento-badge--warn"
                    }`}
                  >
                    {validSelectedCount} dari {projectOptions.length} dipilih
                  </span>
                </div>
                <p
                  className="bento-hint !text-[11.5px] sm:!text-[12px] !leading-snug"
                  style={{ margin: 0 }}
                >
                  Hanya perumahan yang dicentang yang muncul di link ini.
                  Gaya detail dan Google Maps diatur pada langkah 4 dan 5 di
                  bawah.
                </p>
              </div>

              <div className="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2">
                <div className="relative w-full sm:min-w-[200px] sm:flex-1">
                  <Search
                    size={16}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
                    style={{ color: "var(--vk-color-muted)" }}
                    aria-hidden="true"
                  />
                  <label htmlFor="catalog-share-search" className="sr-only">
                    Cari perumahan
                  </label>
                  <input
                    id="catalog-share-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama perumahan atau daerah..."
                    className="bento-input w-full !pl-9 !min-h-[38px] sm:!min-h-[42px] !text-[13px] sm:!text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:gap-2">
                  <button
                    type="button"
                    onClick={handleSelectAllActive}
                    className="vk-btn !min-h-[36px] sm:!min-h-[40px] !px-2.5 sm:!px-3 !text-[12px] sm:!text-[12.5px] justify-center"
                  >
                    Pilih Semua Aktif
                  </button>
                  <button
                    type="button"
                    onClick={handleClearSelection}
                    className="vk-btn !min-h-[36px] sm:!min-h-[40px] !px-2.5 sm:!px-3 !text-[12px] sm:!text-[12.5px] justify-center"
                  >
                    Bersihkan
                  </button>
                </div>
              </div>

              <div
                className="max-h-[210px] sm:max-h-[240px] overflow-y-auto rounded-xl border p-1.5 flex flex-col gap-1"
                style={{
                  borderColor: "var(--vk-color-border)",
                  backgroundColor: "var(--vk-color-surface-alt)",
                }}
              >
                {loadingProjects && projectOptions.length === 0 ? (
                  <p
                    className="p-4 text-center bento-muted !text-[13px]"
                    role="status"
                  >
                    Memuat daftar perumahan...
                  </p>
                ) : filteredProjects.length === 0 ? (
                  <p className="p-4 text-center bento-muted !text-[13px]">
                    Tidak ada perumahan yang cocok dengan kata kunci.
                  </p>
                ) : (
                  filteredProjects.map((project) => {
                    const checked = selectedSet.has(project.id);
                    return (
                      <label
                        key={project.id}
                        className="flex min-h-[46px] sm:min-h-[52px] items-center gap-2 sm:gap-3 rounded-lg border px-2 sm:px-2.5 py-1.5 cursor-pointer transition-colors"
                        style={{
                          borderColor: checked
                            ? "var(--vk-color-primary)"
                            : "transparent",
                          backgroundColor: checked
                            ? "var(--vk-color-primary-soft)"
                            : "var(--vk-color-surface)",
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleProject(project.id)}
                          className="h-5 w-5 shrink-0 accent-[#0F5132] cursor-pointer"
                        />
                        <div
                          className="h-9 w-12 sm:h-10 sm:w-14 shrink-0 overflow-hidden rounded-md border"
                          style={{
                            borderColor: "var(--vk-color-border)",
                            backgroundColor: "var(--vk-color-surface-alt)",
                          }}
                        >
                          {project.coverUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={project.coverUrl}
                              alt=""
                              width={56}
                              height={40}
                              className="h-full w-full object-cover"
                            />
                          ) : null}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p
                            className="truncate font-semibold text-[13px] sm:text-[13.5px]"
                            style={{ color: "var(--vk-color-text)", margin: 0 }}
                          >
                            {project.name}
                          </p>
                          <p
                            className="truncate bento-hint !text-[11.5px]"
                            style={{ margin: 0 }}
                          >
                            {project.area} ·{" "}
                            {formatHousingType(project.housingType)}
                          </p>
                        </div>
                        <span
                          className={`bento-badge shrink-0 !text-[11px] ${
                            project.status === "sold_out"
                              ? "bento-badge--danger"
                              : "bento-badge--ok"
                          }`}
                        >
                          {project.status === "sold_out"
                            ? "Habis"
                            : `${project.unitsAvailable} unit`}
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            </section>

            {/* Langkah 3: Pilih 6 Gaya Katalog */}
            <section className="flex flex-col gap-2 sm:gap-2.5">
              <div>
                <h3
                  className="font-semibold text-[13.5px] sm:text-[14.5px]"
                  style={{ color: "var(--vk-color-text)", margin: 0 }}
                >
                  3. Pilih Gaya Katalog Publik (6 Pilihan Elegan)
                </h3>
                <p
                  className="bento-hint !text-[11.5px] sm:!text-[12px]"
                  style={{ margin: 0 }}
                >
                  Berlaku khusus untuk link ini, tidak memengaruhi link lain.
                </p>
              </div>

              <div
                className="grid grid-cols-2 gap-2 sm:gap-2.5 md:grid-cols-3"
                role="radiogroup"
                aria-label="Pilihan 6 gaya katalog publik"
              >
                {PUBLIC_CATALOG_LAYOUTS.map((layout) => {
                  const active = layoutId === layout.id;
                  return (
                    <button
                      key={layout.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setLayoutId(layout.id)}
                      className="flex flex-col gap-1.5 sm:gap-2 rounded-xl border p-2 sm:p-2.5 text-left transition cursor-pointer"
                      style={{
                        borderColor: active
                          ? "var(--vk-color-primary)"
                          : "var(--vk-color-border)",
                        backgroundColor: active
                          ? "var(--vk-color-primary-soft)"
                          : "var(--vk-color-surface)",
                        boxShadow: active
                          ? "0 0 0 1px var(--vk-color-primary)"
                          : "none",
                      }}
                    >
                      <PublicCatalogWireframe layoutId={layout.id} />
                      <div className="flex items-center justify-between gap-1">
                        <span className="bento-badge !min-h-[20px] !px-1.5 !py-0 !text-[10.5px]">
                          Gaya {layout.code}
                        </span>
                        {active ? (
                          <span
                            className="inline-flex items-center gap-0.5 text-[11px] font-semibold"
                            style={{ color: "var(--vk-color-primary-text)" }}
                          >
                            <Check size={12} aria-hidden="true" />
                            <span>Dipilih</span>
                          </span>
                        ) : null}
                      </div>
                      <div>
                        <p
                          className="font-semibold text-[12.5px] leading-tight"
                          style={{ color: "var(--vk-color-text)", margin: 0 }}
                        >
                          {layout.name}
                        </p>
                        <p
                          className="bento-hint !text-[11px] !leading-snug mt-0.5"
                          style={{ margin: 0 }}
                        >
                          {layout.tagline}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Langkah 4: Pilih Gaya Detail Perumahan (Khusus Link Katalog Ini) */}
            <section className="flex flex-col gap-2 sm:gap-2.5">
              <div>
                <h3
                  className="font-semibold text-[13.5px] sm:text-[14.5px]"
                  style={{ color: "var(--vk-color-text)", margin: 0 }}
                >
                  4. Pilih Gaya Detail Perumahan (Khusus Link Katalog Ini)
                </h3>
                <p
                  className="bento-hint !text-[11.5px] sm:!text-[12px]"
                  style={{ margin: 0 }}
                >
                  Hanya berlaku saat klien membuka perumahan dari link katalog
                  ini. Tidak memengaruhi link publik detail perumahan mandiri
                  maupun link katalog lain.
                </p>
              </div>

              <div
                className="grid grid-cols-2 gap-2 sm:gap-2.5 md:grid-cols-3"
                role="radiogroup"
                aria-label="Pilihan 6 gaya detail perumahan untuk link katalog"
              >
                {PUBLIC_PROJECT_LAYOUTS.map((layout) => {
                  const active = detailLayoutId === layout.id;
                  return (
                    <button
                      key={layout.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setDetailLayoutId(layout.id)}
                      className="flex flex-col gap-1.5 sm:gap-2 rounded-xl border p-2 sm:p-2.5 text-left transition cursor-pointer"
                      style={{
                        borderColor: active
                          ? "var(--vk-color-primary)"
                          : "var(--vk-color-border)",
                        backgroundColor: active
                          ? "var(--vk-color-primary-soft)"
                          : "var(--vk-color-surface)",
                        boxShadow: active
                          ? "0 0 0 1px var(--vk-color-primary)"
                          : "none",
                      }}
                    >
                      <PublicLayoutWireframe layoutId={layout.id} />
                      <div className="flex items-center justify-between gap-1">
                        <span className="bento-badge !min-h-[20px] !px-1.5 !py-0 !text-[10.5px]">
                          Gaya {layout.code}
                        </span>
                        {active ? (
                          <span
                            className="inline-flex items-center gap-0.5 text-[11px] font-semibold"
                            style={{ color: "var(--vk-color-primary-text)" }}
                          >
                            <Check size={12} aria-hidden="true" />
                            <span>Dipilih</span>
                          </span>
                        ) : null}
                      </div>
                      <div>
                        <p
                          className="font-semibold text-[12.5px] leading-tight"
                          style={{ color: "var(--vk-color-text)", margin: 0 }}
                        >
                          {layout.name}
                        </p>
                        <p
                          className="bento-hint !text-[11px] !leading-snug mt-0.5"
                          style={{ margin: 0 }}
                        >
                          {layout.tagline}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Langkah 5: Tampilan Google Maps (Khusus Link Katalog Ini) */}
            <section className="flex flex-col gap-2 sm:gap-2.5">
              <div>
                <h3
                  className="font-semibold text-[13.5px] sm:text-[14.5px]"
                  style={{ color: "var(--vk-color-text)", margin: 0 }}
                >
                  5. Tampilan Google Maps (Khusus Link Katalog Ini)
                </h3>
                <div
                  className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-2 mt-2"
                  role="group"
                  aria-label="Pengaturan visibilitas Google Maps untuk link katalog ini"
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
              </div>
              <p
                className="bento-hint !text-[11.5px] sm:!text-[12px] !leading-snug"
                style={{ margin: 0 }}
              >
                {hideMaps
                  ? "Aman untuk promosi umum: klik tombol Maps di dalam katalog ini memunculkan pop-up kontak Anda dan mengirim notifikasi ke akun Anda."
                  : "Khusus klien survei: klik tombol Maps pada perumahan di dalam katalog ini langsung membuka Google Maps (bila perumahan memiliki tautan Maps). Tidak memengaruhi link detail mandiri maupun link katalog lain."}
              </p>

              <div className="pt-2 border-t" style={{ borderColor: "var(--vk-color-border)" }}>
                <h4
                  className="font-semibold text-[13px] sm:text-[13.5px]"
                  style={{ color: "var(--vk-color-text)", margin: 0 }}
                >
                  Tampilan Brosur (Khusus Link Katalog Ini)
                </h4>
                <div
                  className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-2 mt-2"
                  role="group"
                  aria-label="Pengaturan visibilitas brosur untuk link katalog ini"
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
                <p
                  className="bento-hint !text-[11.5px] sm:!text-[12px] !leading-snug mt-1.5"
                  style={{ marginBottom: 0 }}
                >
                  {showBrochure
                    ? "Tombol Brosur tampil pada perumahan yang sudah memiliki desain brosur milik akun Anda di dalam katalog ini."
                    : "Default nonaktif: tombol Brosur disembunyikan dari link katalog ini dan tautan brosur dari katalog diblokir. Tidak memengaruhi link lain maupun desain brosur Anda."}
                </p>
              </div>
            </section>

            {/* Langkah 6: Judul Publik & Kontak Sales */}
            <section className="flex flex-col gap-2 sm:gap-2.5">
              <h3
                className="font-semibold text-[13.5px] sm:text-[14.5px]"
                style={{ color: "var(--vk-color-text)", margin: 0 }}
              >
                6. Judul Publik & Kontak Sales
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3">
                <div className="bento-field">
                  <label className="bento-label" htmlFor="catalog-title">
                    Judul Katalog Publik (Opsional)
                  </label>
                  <input
                    id="catalog-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Katalog Perumahan Pilihan"
                    maxLength={120}
                    className="bento-input !min-h-[40px] sm:!min-h-[44px] !text-[13.5px] sm:!text-sm"
                  />
                </div>
                <div className="bento-field">
                  <label className="bento-label" htmlFor="catalog-subtitle">
                    Sambutan Singkat (Opsional)
                  </label>
                  <input
                    id="catalog-subtitle"
                    type="text"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder="Daftar hunian aktif siap survei dan konsultasi KPR"
                    maxLength={240}
                    className="bento-input !min-h-[40px] sm:!min-h-[44px] !text-[13.5px] sm:!text-sm"
                  />
                </div>
                <div className="bento-field">
                  <label className="bento-label" htmlFor="catalog-sales-name">
                    Nama Sales
                  </label>
                  <input
                    id="catalog-sales-name"
                    type="text"
                    value={salesName}
                    onChange={(e) => setSalesName(e.target.value)}
                    placeholder="Nama Anda"
                    maxLength={120}
                    className="bento-input !min-h-[40px] sm:!min-h-[44px] !text-[13.5px] sm:!text-sm"
                  />
                </div>
                <div className="bento-field">
                  <label className="bento-label" htmlFor="catalog-wa">
                    Nomor WhatsApp Sales
                  </label>
                  <input
                    id="catalog-wa"
                    type="tel"
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    placeholder="0812xxxxxxxx"
                    maxLength={40}
                    className="bento-input !min-h-[40px] sm:!min-h-[44px] !text-[13.5px] sm:!text-sm"
                  />
                  {ownerWaPreview ? (
                    <span
                      className="bento-hint !text-[11px]"
                      style={{ margin: 0 }}
                    >
                      Tombol WhatsApp di katalog dan pop-up lokasi langsung
                      terhubung ke nomor ini.
                    </span>
                  ) : null}
                </div>
              </div>
            </section>
          </div>
        )}
      </div>
    </AccessibleModal>

    <AccessibleModal
      open={Boolean(readinessPopup)}
      onClose={() => setReadinessPopup(null)}
      title={readinessPopup?.title ?? "Perlu Dilengkapi"}
      maxWidth="540px"
      compactMobile
      closeOnBackdropClick={false}
      footer={
        readinessPopup?.canProceed ? (
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center sm:justify-end">
            <button
              type="button"
              onClick={() => setReadinessPopup(null)}
              className="vk-btn vk-btn--lg justify-center"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => readinessPopup.onProceed?.()}
              className="vk-btn vk-btn--primary vk-btn--lg justify-center"
            >
              {readinessPopup.proceedLabel ?? "Tetap Aktifkan"}
            </button>
          </div>
        ) : (
          <div className="flex w-full justify-end">
            <button
              type="button"
              onClick={() => setReadinessPopup(null)}
              className="vk-btn vk-btn--primary vk-btn--lg w-full sm:w-auto justify-center"
            >
              Mengerti
            </button>
          </div>
        )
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

          {readinessPopup.missingMaps.length > 0 ? (
            <section className="flex flex-col gap-2">
              <h4
                className="m-0 text-[13px] font-semibold flex items-center gap-1.5"
                style={{ color: "var(--vk-color-text)" }}
              >
                <MapPinOff size={14} aria-hidden="true" />
                <span>
                  Belum Diinput Google Maps ({readinessPopup.missingMaps.length}{" "}
                  perumahan)
                </span>
              </h4>
              <ul className="m-0 list-none p-0 flex flex-col gap-1.5">
                {readinessPopup.missingMaps.map((proj) => (
                  <li
                    key={`maps-${proj.id}`}
                    className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-[#E6E1D8] bg-[#FAF8F5] px-3 py-2 dark:border-white/12 dark:bg-white/[0.04]"
                  >
                    <span
                      className="text-[13px] font-medium leading-snug break-words min-w-0"
                      style={{ color: "var(--vk-color-text)" }}
                    >
                      {proj.name}
                    </span>
                    <Link
                      href={`/perumahan/${proj.id}`}
                      onClick={() => {
                        setReadinessPopup(null);
                        onClose();
                      }}
                      className="vk-btn shrink-0 !min-h-[44px] sm:!min-h-[34px] !px-3 !text-[12.5px] justify-center"
                    >
                      <MapPin size={14} aria-hidden="true" />
                      <span>Input Maps</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {readinessPopup.missingBrochure.length > 0 ? (
            <section className="flex flex-col gap-2">
              <h4
                className="m-0 text-[13px] font-semibold flex items-center gap-1.5"
                style={{ color: "var(--vk-color-text)" }}
              >
                <FileText size={14} aria-hidden="true" />
                <span>
                  Belum Diset Brosur pada Akun Anda (
                  {readinessPopup.missingBrochure.length} perumahan)
                </span>
              </h4>
              <ul className="m-0 list-none p-0 flex flex-col gap-1.5">
                {readinessPopup.missingBrochure.map((proj) => (
                  <li
                    key={`brochure-${proj.id}`}
                    className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-[#E6E1D8] bg-[#FAF8F5] px-3 py-2 dark:border-white/12 dark:bg-white/[0.04]"
                  >
                    <span
                      className="text-[13px] font-medium leading-snug break-words min-w-0"
                      style={{ color: "var(--vk-color-text)" }}
                    >
                      {proj.name}
                    </span>
                    <Link
                      href={`/perumahan/${proj.id}/brosur`}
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
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}
    </AccessibleModal>
    </>
  );
}
