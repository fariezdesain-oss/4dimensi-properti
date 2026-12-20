"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import {
  Clock,
  Copy,
  ExternalLink,
  Images,
  LayoutTemplate,
  Map as MapIcon,
  Share2,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ProjectUnitsPanel } from "@/components/perumahan/ProjectUnitsPanel";
import type { UnitItem } from "@/components/perumahan/UnitFormModal";
import { PublicLayoutPickerModal } from "@/components/public-project/PublicLayoutPickerModal";
import { HiddenMapsSalesPopup } from "@/components/public-project/HiddenMapsSalesPopup";
import { PublicLayoutWireframe } from "@/components/public-project/PublicLayoutWireframe";
import { PublicPhotoLightboxModal } from "@/components/public-project/PublicPhotoLightboxModal";
import { PublicProjectRenderer } from "@/components/public-project/PublicProjectRenderer";
import { SiteplanLightboxModal } from "@/components/public-project/SiteplanCard";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import { authClient } from "@/lib/auth-client";
import { getAvatarUrl } from "@/lib/cloudinary-urls";
import {
  isStandalonePwa,
  openInExternalBrowser,
  shouldPreopenBlankWindow,
} from "@/lib/external-browser";
import {
  hasHousingType,
  toggleHousingTypeSelection,
  type HousingType,
} from "@/lib/format";
import { compressAndUploadPhoto } from "@/lib/image-upload";
import { mergeProjectGalleryPhotos } from "@/lib/unit-assets";
import {
  resolvePublicMapsState,
  type PublicProjectDetailData,
} from "@/lib/public-project";
import {
  DEFAULT_PUBLIC_LAYOUT_ID,
  getPublicCanvasBgClass,
  PUBLIC_PROJECT_LAYOUT_IDS,
  PUBLIC_PROJECT_LAYOUTS,
  type PublicProjectLayoutId,
} from "@/lib/public-project-layouts";
import { OFFLINE_MUTATION_MESSAGE, useOnlineStatus } from "@/lib/use-online-status";
import { updateProjectSchema } from "@/lib/validators";

interface DevOption {
  id: string;
  name: string;
}

type PaymentMethodKey = "kpr" | "cash" | "tempo";

const PAYMENT_METHOD_CHOICES: Array<{ id: PaymentMethodKey; label: string }> = [
  { id: "kpr", label: "KPR" },
  { id: "cash", label: "Cash" },
  { id: "tempo", label: "Cash Tempo" },
];

interface ProjectDetailData {
  id: string;
  name: string;
  developerId: string | null;
  developerName: string | null;
  area: string;
  address: string | null;
  mapsUrl: string | null;
  hideMaps?: boolean;
  housingType: HousingType;
  status: "active" | "sold_out";
  description: string | null;
  updatedByName: string | null;
  coverUrl: string | null;
  coverFullUrl?: string | null;
  siteplanUrl: string | null;
  siteplanThumbnailUrl: string | null;
  photos: Array<{
    id: string;
    url: string;
    thumbnailUrl: string;
    fullUrl: string;
    isCover: boolean;
    unitListingId: string | null;
  }>;
  units: UnitItem[];
  payments: Array<{
    id: string;
    method: PaymentMethodKey;
    downPayment: number | null;
    tenorMonths: number | null;
    installmentEstimate: number | null;
    notes: string | null;
  }>;
}

export default function DetailPerumahanPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const isOnline = useOnlineStatus();
  const { data: session } = authClient.useSession();
  const projectId = params?.id ?? "";

  const [detail, setDetail] = useState<ProjectDetailData | null>(null);
  const [developers, setDevelopers] = useState<DevOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [shareOpen, setShareOpen] = useState(false);
  const [layoutPickerOpen, setLayoutPickerOpen] = useState(false);
  const [shareLoading, setShareLoading] = useState(false);
  const [shareSaving, setShareSaving] = useState(false);
  const [shareId, setShareId] = useState<string | null>(null);
  const [shareBrochureId, setShareBrochureId] = useState<string | null>(null);
  const [currentUserName, setCurrentUserName] = useState<string | null>(null);
  const [shareLayoutId, setShareLayoutId] = useState<PublicProjectLayoutId>(
    DEFAULT_PUBLIC_LAYOUT_ID
  );
  const [shareSalesName, setShareSalesName] = useState("");
  const [shareWhatsapp, setShareWhatsapp] = useState("");
  const [shareHideMaps, setShareHideMaps] = useState<boolean | null>(null);
  const [shareDirty, setShareDirty] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [siteplanPreviewOpen, setSiteplanPreviewOpen] = useState(false);
  const [hiddenMapsPopupKey, setHiddenMapsPopupKey] = useState(0);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const [editName, setEditName] = useState("");
  const [editDeveloperId, setEditDeveloperId] = useState("");
  const [editArea, setEditArea] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editMapsUrl, setEditMapsUrl] = useState("");
  const [editHideMaps, setEditHideMaps] = useState(false);
  const [editHousingType, setEditHousingType] =
    useState<HousingType>("komersil");
  const [editStatus, setEditStatus] = useState<"active" | "sold_out">(
    "active"
  );
  const [editDescription, setEditDescription] = useState("");
  const [editPaymentMethods, setEditPaymentMethods] = useState<
    PaymentMethodKey[]
  >([]);
  const [editPaymentNotes, setEditPaymentNotes] = useState("");
  const [editSiteplan, setEditSiteplan] = useState<{
    cloudinaryPublicId: string;
    url: string;
    previewUrl?: string;
  } | null>(null);
  const [editRemoveSiteplan, setEditRemoveSiteplan] = useState(false);
  const [uploadingSiteplan, setUploadingSiteplan] = useState(false);
  const [siteplanUploadMsg, setSiteplanUploadMsg] = useState<string | null>(
    null
  );
  const [editError, setEditError] = useState<string | null>(null);

  const fetchDetailRecord = useCallback(async () => {
    if (!projectId) return;
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as {
        project?: ProjectDetailData;
        error?: string;
      };
      if (!res.ok || !data.project) {
        setErrorMsg(data.error ?? "Gagal memuat detail perumahan.");
        setDetail(null);
        return;
      }
      setDetail(data.project);
    } catch {
      setErrorMsg(
        "Tidak dapat terhubung ke server. Periksa sinyal internet Anda lalu tekan Muat Ulang."
      );
    }
  }, [projectId]);

  const loadDetail = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    try {
      await fetchDetailRecord();
    } finally {
      setLoading(false);
    }
  }, [projectId, fetchDetailRecord]);

  const loadDevelopers = useCallback(async () => {
    try {
      const res = await fetch("/api/developers", { cache: "no-store" });
      const data = (await res.json()) as { developers?: DevOption[] };
      if (res.ok && data.developers) {
        setDevelopers(data.developers);
      }
    } catch {
      // Abaikan jika gagal memuat daftar developer tambahan
    }
  }, []);

  const loadShareDraft = useCallback(
    async (offlineFallbackLayout?: PublicProjectLayoutId) => {
      if (!projectId) return;
      setShareLoading(true);
      try {
        const res = await fetch(`/api/projects/${projectId}/public-share`, {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          share?: {
            shareId: string | null;
            layoutId?: PublicProjectLayoutId;
            salesName: string | null;
            whatsappNumber: string | null;
            hideMaps?: boolean | null;
            projectHideMaps?: boolean;
            brochureId?: string | null;
          };
          currentUserName?: string | null;
        };
        if (res.ok && data.share) {
          setShareId(data.share.shareId);
          setShareBrochureId(data.share.brochureId ?? null);
          if (data.share.layoutId) {
            setShareLayoutId(data.share.layoutId);
          }
          if (data.currentUserName !== undefined) {
            setCurrentUserName(data.currentUserName);
          }
          setShareSalesName(data.share.salesName ?? "");
          setShareWhatsapp(data.share.whatsappNumber ?? "");
          setShareHideMaps(
            typeof data.share.hideMaps === "boolean"
              ? data.share.hideMaps
              : null
          );
          setShareDirty(false);
        } else if (offlineFallbackLayout) {
          setShareLayoutId(offlineFallbackLayout);
        }
      } catch {
        if (offlineFallbackLayout) {
          setShareLayoutId(offlineFallbackLayout);
        }
      } finally {
        setShareLoading(false);
      }
    },
    [projectId]
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      let offlineFallbackLayout: PublicProjectLayoutId | undefined;
      if (typeof window !== "undefined") {
        const sp = new URLSearchParams(window.location.search);
        const rawLayout = sp.get("layout");
        if (
          rawLayout &&
          (PUBLIC_PROJECT_LAYOUT_IDS as readonly string[]).includes(rawLayout)
        ) {
          offlineFallbackLayout = rawLayout as PublicProjectLayoutId;
          sp.delete("layout");
        }
        if (sp.get("created") === "1") {
          setStatusMsg(
            "Perumahan berhasil disimpan. Tambahkan unit perum pertama di bawah ini."
          );
          sp.delete("created");
        }
        if (rawLayout || window.location.search.includes("created=1")) {
          const cleanQs = sp.toString();
          window.history.replaceState(
            null,
            "",
            cleanQs ? `${window.location.pathname}?${cleanQs}` : window.location.pathname
          );
        }
      }

      void (async () => {
        setLoading(true);
        try {
          await Promise.all([
            fetchDetailRecord(),
            loadShareDraft(offlineFallbackLayout),
          ]);
        } finally {
          setLoading(false);
        }
      })();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchDetailRecord, loadShareDraft]);

  function openEditModal() {
    if (!detail) return;
    setEditName(detail.name);
    setEditDeveloperId(detail.developerId ?? "");
    setEditArea(detail.area);
    setEditAddress(detail.address ?? "");
    setEditMapsUrl(detail.mapsUrl ?? "");
    setEditHideMaps(Boolean(detail.hideMaps));
    setEditHousingType(detail.housingType);
    setEditStatus(detail.status);
    setEditDescription(detail.description ?? "");
    setEditPaymentMethods(
      Array.from(new Set(detail.payments.map((p) => p.method)))
    );
    setEditPaymentNotes(
      detail.payments.find((p) => p.notes)?.notes ?? ""
    );
    setEditSiteplan(
      detail.siteplanUrl
        ? {
            cloudinaryPublicId: "existing-siteplan",
            url: detail.siteplanUrl,
            previewUrl: detail.siteplanThumbnailUrl ?? detail.siteplanUrl,
          }
        : null
    );
    setEditRemoveSiteplan(false);
    setSiteplanUploadMsg(null);
    setEditError(null);
    setEditOpen(true);

    if (developers.length === 0) {
      void loadDevelopers();
    }
  }

  function toggleEditPaymentMethod(method: PaymentMethodKey) {
    setEditPaymentMethods((prev) =>
      prev.includes(method)
        ? prev.filter((item) => item !== method)
        : [...prev, method]
    );
  }

  async function handleEditSiteplanSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!isOnline) {
      setEditError(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    setEditError(null);
    setUploadingSiteplan(true);
    setSiteplanUploadMsg("Mengompres gambar siteplan (HD hingga 2560 px)...");
    const previewUrl = URL.createObjectURL(file);
    setEditSiteplan({
      cloudinaryPublicId: `draft-sp-${Date.now()}`,
      url: previewUrl,
      previewUrl,
    });
    setEditRemoveSiteplan(false);

    try {
      const uploaded = await compressAndUploadPhoto({
        file,
        folder: "data-properti/siteplans",
        assetCategory: "siteplan",
        onProgress: (info) => setSiteplanUploadMsg(info.message),
      });
      setEditSiteplan({
        cloudinaryPublicId: uploaded.cloudinaryPublicId,
        url: uploaded.url,
        previewUrl: uploaded.previewBlobUrl ?? previewUrl,
      });
      setSiteplanUploadMsg(
        uploaded.watermarked
          ? `Siteplan berwatermark resolusi asli (${uploaded.compressedSizeKb} KB) siap disimpan.`
          : `Siteplan resolusi asli (${uploaded.compressedSizeKb} KB) siap disimpan.`
      );
    } catch (err) {
      setEditSiteplan(null);
      setSiteplanUploadMsg(null);
      setEditError(
        err instanceof Error
          ? err.message
          : "Gagal mengunggah gambar siteplan."
      );
    } finally {
      setUploadingSiteplan(false);
    }
  }

  async function handleSaveEdit(event: FormEvent) {
    event.preventDefault();
    if (!detail) return;
    setEditError(null);

    if (uploadingSiteplan) {
      setEditError("Tunggu sebentar, unggahan siteplan masih berlangsung.");
      return;
    }

    if (!isOnline) {
      setEditError(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    const uploadedSiteplan =
      editSiteplan &&
      editSiteplan.cloudinaryPublicId !== "existing-siteplan" &&
      !editSiteplan.cloudinaryPublicId.startsWith("draft-")
        ? {
            cloudinaryPublicId: editSiteplan.cloudinaryPublicId,
            url: editSiteplan.url,
          }
        : undefined;

    const parsed = updateProjectSchema.safeParse({
      name: editName,
      developerId: editDeveloperId || null,
      area: editArea,
      address: editAddress,
      mapsUrl: editMapsUrl,
      hideMaps: editHideMaps,
      housingType: editHousingType,
      status: editStatus,
      description: editDescription,
      paymentMethods: editPaymentMethods,
      paymentNotes: editPaymentNotes.trim() || null,
      siteplan: uploadedSiteplan,
      removeSiteplan: editRemoveSiteplan || undefined,
    });
    if (!parsed.success) {
      setEditError(
        parsed.error.issues[0]?.message ?? "Periksa kembali data perumahan."
      );
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/projects/${detail.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setEditError(data.error ?? "Gagal menyimpan pembaruan perumahan.");
        return;
      }

      setEditOpen(false);
      setStatusMsg("Perubahan data perumahan tersimpan.");
      await loadDetail();
    } catch {
      setEditError(
        "Koneksi terputus saat menyimpan. Input Anda tetap terjaga, silakan coba lagi."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDeleteProject() {
    if (!detail) return;
    setDeleteError(null);

    if (!isOnline) {
      setDeleteError(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    setDeleting(true);
    try {
      const res = await fetch(`/api/projects/${detail.id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setDeleteError(data.error ?? "Gagal menghapus perumahan.");
        return;
      }

      setDeleteOpen(false);
      router.replace("/");
    } catch {
      setDeleteError(
        "Koneksi terputus saat menghapus perumahan. Periksa sinyal lalu coba lagi."
      );
    } finally {
      setDeleting(false);
    }
  }

  function getPublicDetailShareUrl(targetShareId: string) {
    return `${window.location.origin}/publik/${targetShareId}`;
  }

  async function openShareModal() {
    if (!detail) return;
    setShareOpen(true);
    setShareError(null);
    setShareFeedback(null);
    if (!shareId && !shareDirty) {
      await loadShareDraft();
    }
  }

  async function savePublicShareConfig(
    overrideLayoutId?: PublicProjectLayoutId
  ): Promise<string | null> {
    if (!detail) return null;
    const targetLayoutId = overrideLayoutId ?? shareLayoutId;
    if (!isOnline) {
      setShareError(OFFLINE_MUTATION_MESSAGE);
      return null;
    }
    setShareSaving(true);
    setShareError(null);
    try {
      const res = await fetch(`/api/projects/${detail.id}/public-share`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          layoutId: targetLayoutId,
          salesName: shareSalesName.trim() || null,
          whatsappNumber: shareWhatsapp.trim() || null,
          hideMaps: shareHideMaps,
        }),
      });
      const data = (await res.json()) as {
        share?: {
          shareId: string | null;
          layoutId?: PublicProjectLayoutId;
          salesName: string | null;
          whatsappNumber: string | null;
          hideMaps?: boolean | null;
          projectHideMaps?: boolean;
          brochureId?: string | null;
        };
        currentUserName?: string | null;
        error?: string;
      };
      if (!res.ok || !data.share?.shareId) {
        setShareError(data.error ?? "Gagal menyimpan tautan tampilan publik.");
        return null;
      }
      setShareId(data.share.shareId);
      if (data.share.brochureId !== undefined) {
        setShareBrochureId(data.share.brochureId);
      }
      if (data.share.layoutId) {
        setShareLayoutId(data.share.layoutId);
      }
      if (data.currentUserName !== undefined) {
        setCurrentUserName(data.currentUserName);
      }
      setShareSalesName(data.share.salesName ?? "");
      setShareWhatsapp(data.share.whatsappNumber ?? "");
      if (data.share.hideMaps !== undefined) {
        setShareHideMaps(
          typeof data.share.hideMaps === "boolean" ? data.share.hideMaps : null
        );
      }
      setShareDirty(false);
      return data.share.shareId;
    } catch {
      setShareError(
        "Koneksi bermasalah saat menyiapkan tautan tampilan publik."
      );
      return null;
    } finally {
      setShareSaving(false);
    }
  }

  async function ensureSavedPublicShare(): Promise<string | null> {
    if (!detail) return null;
    if (shareId && !shareDirty) {
      return shareId;
    }
    return savePublicShareConfig();
  }

  async function handleSelectLayout(layoutId: PublicProjectLayoutId) {
    setShareLayoutId(layoutId);
    setShareFeedback(null);
    setShareError(null);
    const savedId = await savePublicShareConfig(layoutId);
    if (savedId) {
      const chosen = PUBLIC_PROJECT_LAYOUTS.find((l) => l.id === layoutId);
      setShareFeedback(
        `Gaya ${chosen?.code ?? ""} (${chosen?.name ?? layoutId}) disimpan untuk akun ${currentUserName?.trim() || "Anda"}.`
      );
      setLayoutPickerOpen(false);
    } else {
      setShareDirty(true);
    }
  }

  async function handleOpenPublicDetail() {
    if (!detail || shareSaving || shareLoading) return;
    setShareFeedback(null);
    const feedbackMsg = isStandalonePwa()
      ? "Tampilan publik diarahkan ke browser default perangkat Anda."
      : "Tampilan publik akun Anda dibuka di tab baru.";
    if (shareId && !shareDirty) {
      openInExternalBrowser(getPublicDetailShareUrl(shareId));
      setShareFeedback(feedbackMsg);
      return;
    }
    const popup = shouldPreopenBlankWindow()
      ? window.open("about:blank", "_blank")
      : null;
    const savedId = await ensureSavedPublicShare();
    if (savedId) {
      openInExternalBrowser(getPublicDetailShareUrl(savedId), {
        preopenedWindow: popup,
      });
      setShareFeedback(feedbackMsg);
    } else if (popup) {
      popup.close();
    }
  }

  async function handleCopyPublicDetailLink() {
    if (!detail || shareSaving || shareLoading) return;
    setShareFeedback(null);
    const savedId = await ensureSavedPublicShare();
    if (!savedId) return;
    const url = getPublicDetailShareUrl(savedId);
    try {
      await navigator.clipboard.writeText(url);
      setShareFeedback("Tautan tampilan publik pribadi akun Anda berhasil disalin.");
    } catch {
      setShareFeedback(`Salin tautan secara manual: ${url}`);
    }
  }

  async function handleSharePublicDetail() {
    if (!detail || shareSaving || shareLoading) return;
    setShareFeedback(null);
    const savedId = await ensureSavedPublicShare();
    if (!savedId) return;
    const url = getPublicDetailShareUrl(savedId);
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `Detail Perumahan ${detail.name}`,
          text: `Lihat informasi unit, foto, lokasi, dan harga ${detail.name} di ${detail.area}`,
          url,
        });
        setShareFeedback("Tautan tampilan publik siap dibagikan.");
        return;
      } catch {
        // Fallback ke salin tautan bila user membatalkan dialog share native
      }
    }
    await handleCopyPublicDetailLink();
  }

  const units = detail?.units ?? [];
  const photos = useMemo(
    () =>
      mergeProjectGalleryPhotos(detail?.photos ?? [], detail?.units ?? []),
    [detail]
  );

  function openLightboxByUrl(targetUrl: string | null) {
    if (!targetUrl) return;
    if (photos.length === 0) return;
    const idx = photos.findIndex(
      (p) => p.fullUrl === targetUrl || p.thumbnailUrl === targetUrl
    );
    setLightboxIndex(idx >= 0 ? idx : 0);
  }

  const activeLayoutMeta =
    PUBLIC_PROJECT_LAYOUTS.find((l) => l.id === shareLayoutId) ??
    PUBLIC_PROJECT_LAYOUTS[0];

  const renderProjectPayload: PublicProjectDetailData | null = detail
    ? {
        id: detail.id,
        shareId,
        layoutId: shareLayoutId,
        brochureId: shareBrochureId,
        name: detail.name,
        developerName: detail.developerName,
        area: detail.area,
        address: detail.address,
        ...resolvePublicMapsState({
          rawMapsUrl: detail.mapsUrl,
          projectHideMaps: Boolean(detail.hideMaps),
          shareHideMaps,
        }),
        housingType: detail.housingType,
        status: detail.status,
        description: detail.description,
        coverUrl: detail.coverUrl ?? photos[0]?.fullUrl ?? null,
        coverFullUrl:
          detail.coverFullUrl ?? detail.coverUrl ?? photos[0]?.fullUrl ?? null,
        siteplanUrl: detail.siteplanUrl,
        siteplanThumbnailUrl: detail.siteplanThumbnailUrl,
        photos,
        units: detail.units.map((u) => ({
          id: u.id,
          blockName: u.blockName,
          unitCode: u.unitCode ?? null,
          typeName: u.typeName,
          buildingStatus: u.buildingStatus,
          unitsTotal: u.unitsTotal,
          unitsAvailable: u.unitsAvailable,
          unitsBooked: u.unitsBooked ?? 0,
          price: u.price,
          notes: u.notes ?? null,
          photoUrl: u.photoUrl ?? null,
          photoFullUrl: u.photoFullUrl ?? u.photoUrl ?? null,
          unitPhotos: u.unitPhotos ?? [],
          floorPlans: u.floorPlans ?? [],
        })),
        payments: detail.payments.map((p) => ({
          id: p.id,
          method: p.method,
          downPayment: p.downPayment,
          tenorMonths: p.tenorMonths,
          installmentEstimate: p.installmentEstimate,
          notes: p.notes,
        })),
        salesContact: (() => {
          const resolvedSalesName =
            shareSalesName.trim() ||
            currentUserName?.trim() ||
            session?.user?.name?.trim() ||
            null;
          const resolvedWhatsapp = shareWhatsapp.trim() || null;
          const resolvedAvatar = session?.user?.image
            ? getAvatarUrl(session.user.image)
            : null;
          if (!resolvedSalesName && !resolvedWhatsapp && !resolvedAvatar) {
            return null;
          }
          return {
            salesName: resolvedSalesName,
            whatsappNumber: resolvedWhatsapp,
            salesAvatarUrl: resolvedAvatar,
          };
        })(),
      }
    : null;

  return (
    <AppShell
      title={detail?.name ?? "Detail Perumahan"}
      subtitle={
        detail
          ? detail.developerName
            ? `${detail.area} · ${detail.developerName}`
            : detail.area
          : "Memuat informasi perumahan"
      }
      backHref="/"
      backLabel="Kembali ke Katalog Perumahan"
      actions={
        detail ? (
          <>
            <button
              type="button"
              onClick={() => {
                setShareError(null);
                setLayoutPickerOpen(true);
              }}
              className="vk-btn"
            >
              <LayoutTemplate aria-hidden="true" />
              <span>Ganti Gaya</span>
            </button>
            <button
              type="button"
              onClick={() => void openShareModal()}
              className="vk-btn vk-btn--primary"
            >
              <ExternalLink aria-hidden="true" />
              <span>Tampilkan Publik</span>
            </button>
            <button type="button" onClick={openEditModal} className="vk-btn">
              Ubah Data
            </button>
          </>
        ) : null
      }
    >
      {loading ? (
        <section
          className="bento-tile bento-tile--soft mb-4"
          data-state="loading"
          role="status"
        >
          <h2 className="bento-tile-title">Memuat Detail Terbaru</h2>
          <p className="bento-muted">
            Mengambil data perumahan dan daftar unit terbaru dari server...
          </p>
        </section>
      ) : null}

      {errorMsg ? (
        <section
          className="bento-tile bento-tile--warm mb-4"
          data-state="error"
          role="alert"
        >
          <h2 className="bento-tile-title">Gagal Memuat Pembaruan</h2>
          <p className="bento-muted">{errorMsg}</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void loadDetail()}
              className="vk-btn"
            >
              Muat Ulang
            </button>
            <Link href="/" className="vk-btn">
              Kembali ke Beranda
            </Link>
          </div>
        </section>
      ) : null}

      {statusMsg ? (
        <div
          className="bento-banner bento-banner--ok mb-4"
          data-state="success"
          role="status"
        >
          <span>{statusMsg}</span>
        </div>
      ) : null}

      {shareFeedback ? (
        <div className="bento-banner bento-banner--ok mb-4" role="status">
          <span>{shareFeedback}</span>
        </div>
      ) : null}

      {detail && renderProjectPayload ? (
        <div className="flex flex-col gap-3.5 pb-14 lg:pb-6 min-w-0">
          <div className="bento-tile !py-2.5 !px-3.5 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 text-[12.5px] min-w-0">
              <span className="bento-badge bento-badge--ok">
                Gaya {activeLayoutMeta.code} · {activeLayoutMeta.name}
              </span>
              <span className="bento-muted !text-[12.5px]">
                {currentUserName?.trim()
                  ? `Khusus akun ${currentUserName.trim()}`
                  : "Khusus akun Anda"}
                {" · Diperbarui oleh "}
                {detail.updatedByName ?? "Tim Sales"}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Link
                href={`/perumahan/${projectId}/foto`}
                className="vk-btn !min-h-[32px] !px-2.5 !text-[12px]"
              >
                <Images aria-hidden="true" />
                <span>Kelola Foto ({photos.length})</span>
              </Link>
              <Link
                href={`/perumahan/${projectId}/brosur`}
                className="vk-btn !min-h-[32px] !px-2.5 !text-[12px]"
              >
                <span>Brosur</span>
              </Link>
              <button
                type="button"
                disabled={shareLoading || shareSaving}
                onClick={() => void handleCopyPublicDetailLink()}
                className="vk-btn !min-h-[32px] !px-2.5 !text-[12px]"
              >
                <Copy aria-hidden="true" />
                <span>Salin Tautan</span>
              </button>
              <Link
                href="/riwayat"
                className="vk-btn !min-h-[32px] !px-2.5 !text-[12px]"
              >
                <Clock aria-hidden="true" />
                <span>Riwayat</span>
              </Link>
              <button
                type="button"
                onClick={() => {
                  setDeleteError(null);
                  setDeleteOpen(true);
                }}
                className="vk-btn vk-btn--ghost !min-h-[32px] !px-2.5 !text-[12px]"
                style={{ color: "var(--vk-color-danger)" }}
              >
                <Trash2 aria-hidden="true" />
                <span>Hapus</span>
              </button>
            </div>
          </div>

          <div
            className={`min-w-0 w-full max-w-full overflow-x-clip rounded-2xl border border-[#E6E3DC] dark:border-white/12 p-2.5 sm:p-4 shadow-[0_2px_10px_rgba(23,20,18,0.03)] transition-colors ${getPublicCanvasBgClass(
              shareLayoutId
            )}`}
          >
            <PublicProjectRenderer
              project={renderProjectPayload}
              onOpenLightbox={(idx) => setLightboxIndex(idx)}
              onOpenPhotoUrl={openLightboxByUrl}
              onOpenSiteplan={() => setSiteplanPreviewOpen(true)}
              onOpenHiddenMaps={() => setHiddenMapsPopupKey((k) => k + 1)}
              hideInsideSheetTopbar
              hideMobileStickyBar
              compact
              renderUnits={({ mode, cardStyle, headingSerif }) => (
                <ProjectUnitsPanel
                  embedded
                  layoutMode={mode}
                  cardStyle={cardStyle}
                  headingSerif={headingSerif}
                  onOpenPhoto={openLightboxByUrl}
                  projectId={detail.id}
                  projectName={detail.name}
                  units={units}
                  onUnitsChanged={(nextUnits, meta) => {
                    setDetail((prev) =>
                      prev
                        ? {
                            ...prev,
                            units: nextUnits,
                            status: meta?.projectStatus ?? prev.status,
                          }
                        : prev
                    );
                  }}
                />
              )}
            />
          </div>
        </div>
      ) : null}

      <AccessibleModal
        open={editOpen}
        onClose={() => !saving && setEditOpen(false)}
        title="Ubah Data Perumahan"
        maxWidth="540px"
        footer={
          <>
            <button
              type="button"
              disabled={saving}
              onClick={() => setEditOpen(false)}
              className="vk-btn vk-btn--lg"
            >
              Batal
            </button>
            <button
              type="submit"
              form="edit-project-form"
              disabled={saving}
              className="vk-btn vk-btn--primary vk-btn--lg"
            >
              {saving ? "Menyimpan..." : "Simpan Perubahan"}
            </button>
          </>
        }
      >
        <form
          id="edit-project-form"
          onSubmit={handleSaveEdit}
          className="vk-form-grid"
          noValidate
        >
          <div className="bento-field">
            <label className="bento-label" htmlFor="edit-proj-name">
              Nama Perumahan
            </label>
            <input
              id="edit-proj-name"
              className="bento-input"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              required
            />
          </div>

          <div className="bento-field">
            <label className="bento-label" htmlFor="edit-proj-dev">
              Developer (Opsional)
            </label>
            <select
              id="edit-proj-dev"
              className="bento-select"
              value={editDeveloperId}
              onChange={(e) => setEditDeveloperId(e.target.value)}
            >
              <option value="">Tanpa developer (opsional)</option>
              {developers.length === 0 &&
              detail?.developerId &&
              detail.developerName ? (
                <option value={detail.developerId}>
                  {detail.developerName}
                </option>
              ) : null}
              {developers.map((dev) => (
                <option key={dev.id} value={dev.id}>
                  {dev.name}
                </option>
              ))}
            </select>
          </div>

          <div className="bento-field">
            <label className="bento-label" htmlFor="edit-proj-area">
              Daerah / Kecamatan
            </label>
            <input
              id="edit-proj-area"
              className="bento-input"
              value={editArea}
              onChange={(e) => setEditArea(e.target.value)}
              required
            />
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="edit-proj-address">
              Alamat Lengkap
            </label>
            <input
              id="edit-proj-address"
              className="bento-input"
              value={editAddress}
              onChange={(e) => setEditAddress(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="bento-field">
              <span className="bento-label">Jenis Perumahan</span>
              <div
                className="grid grid-cols-2 gap-2"
                role="group"
                aria-label="Pilih jenis perumahan (bisa pilih salah satu atau keduanya)"
              >
                <button
                  type="button"
                  onClick={() =>
                    setEditHousingType((prev) =>
                      toggleHousingTypeSelection(prev, "komersil")
                    )
                  }
                  className={`vk-btn ${
                    hasHousingType(editHousingType, "komersil")
                      ? "vk-btn--accent"
                      : ""
                  }`}
                  aria-pressed={hasHousingType(editHousingType, "komersil")}
                >
                  Komersil
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setEditHousingType((prev) =>
                      toggleHousingTypeSelection(prev, "subsidi")
                    )
                  }
                  className={`vk-btn ${
                    hasHousingType(editHousingType, "subsidi")
                      ? "vk-btn--primary"
                      : ""
                  }`}
                  aria-pressed={hasHousingType(editHousingType, "subsidi")}
                >
                  Subsidi
                </button>
              </div>
              <span className="bento-hint">
                Bisa pilih salah satu atau keduanya.
              </span>
            </div>
            <div className="bento-field">
              <label className="bento-label" htmlFor="edit-proj-status">
                Status
              </label>
              <select
                id="edit-proj-status"
                className="bento-select"
                value={editStatus}
                onChange={(e) =>
                  setEditStatus(e.target.value as "active" | "sold_out")
                }
              >
                <option value="active">Aktif Dijual</option>
                <option value="sold_out">Habis Terjual</option>
              </select>
            </div>
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="edit-proj-maps">
              Tautan Google Maps (Opsional)
            </label>
            <input
              id="edit-proj-maps"
              className="bento-input"
              type="url"
              placeholder="https://maps.app.goo.gl/..."
              value={editMapsUrl}
              onChange={(e) => setEditMapsUrl(e.target.value)}
            />
            <span className="bento-hint">
              Harus berupa tautan resmi Google Maps (maps.app.goo.gl atau
              google.com/maps).
            </span>
            <label
              className="mt-2 flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#E6E1D8] bg-[#FAF8F5] px-3 py-2.5 dark:border-[#2D2924] dark:bg-[#1A1815]"
              htmlFor="edit-proj-hide-maps"
            >
              <input
                id="edit-proj-hide-maps"
                type="checkbox"
                checked={editHideMaps}
                onChange={(e) => setEditHideMaps(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-[#0F5132]"
              />
              <span className="flex flex-col gap-0.5 text-[12.5px] leading-snug">
                <span className="font-semibold text-[#171412] dark:text-[#F5F2EC]">
                  Sembunyikan Google Maps dari klien
                </span>
                <span className="text-[#575049] dark:text-[#B5AEA3]">
                  Tautan tetap tersimpan, namun saat diklik di halaman publik akan
                  memunculkan pop-up kontak sales dan Agent AI tidak membagikan
                  link maps.
                </span>
              </span>
            </label>
          </div>

          <div className="bento-field">
            <span className="bento-label">
              Keterangan Metode Pembayaran (Opsional)
            </span>
            <div
              className="bento-chips"
              role="group"
              aria-label="Keterangan metode pembayaran perumahan"
            >
              {PAYMENT_METHOD_CHOICES.map((opt) => {
                const active = editPaymentMethods.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    className="bento-chip"
                    aria-pressed={active}
                    onClick={() => toggleEditPaymentMethod(opt.id)}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <input
              id="edit-proj-pay-notes"
              className="bento-input"
              type="text"
              placeholder="Catatan singkat, misal: KPR BTN, Cash Keras, Tempo 6 bln"
              value={editPaymentNotes}
              onChange={(e) => setEditPaymentNotes(e.target.value)}
            />
          </div>

          <div className="bento-field">
            <label className="bento-label" htmlFor="edit-proj-desc">
              Deskripsi Singkat (Opsional)
            </label>
            <textarea
              id="edit-proj-desc"
              className="bento-textarea whitespace-pre-wrap"
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
            />
          </div>

          <div className="bento-field">
            <span className="bento-label">
              Gambar Siteplan Kawasan (Opsional)
            </span>
            {editSiteplan ? (
              <div className="overflow-hidden rounded-xl border border-black/10 bg-black/[0.03] max-h-[170px]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={editSiteplan.previewUrl ?? editSiteplan.url}
                  alt="Pratinjau siteplan perumahan"
                  className="w-full max-h-[170px] object-contain"
                />
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <label className="vk-btn" aria-disabled={uploadingSiteplan}>
                <MapIcon aria-hidden="true" />
                <span>
                  {uploadingSiteplan
                    ? "Mengunggah..."
                    : editSiteplan
                      ? "Ganti Siteplan"
                      : "Unggah Siteplan"}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingSiteplan}
                  onChange={handleEditSiteplanSelect}
                  className="sr-only"
                />
              </label>
              {editSiteplan ? (
                <button
                  type="button"
                  disabled={uploadingSiteplan}
                  onClick={() => {
                    setEditSiteplan(null);
                    setEditRemoveSiteplan(true);
                    setSiteplanUploadMsg("Siteplan akan dihapus saat disimpan.");
                  }}
                  className="vk-btn vk-btn--ghost"
                  style={{ color: "var(--vk-color-danger)" }}
                >
                  <Trash2 aria-hidden="true" />
                  <span>Hapus Siteplan</span>
                </button>
              ) : null}
            </div>
            {siteplanUploadMsg ? (
              <p className="bento-hint" role="status">
                {siteplanUploadMsg}
              </p>
            ) : null}
          </div>

          {editError ? (
            <p className="bento-err" role="alert">
              {editError}
            </p>
          ) : null}
        </form>
      </AccessibleModal>

      <AccessibleModal
        open={deleteOpen}
        onClose={() => !deleting && setDeleteOpen(false)}
        title="Hapus Perumahan Ini?"
      >
        <p className="bento-muted">
          Perumahan <strong>{detail?.name ?? ""}</strong> beserta{" "}
          <strong>{units.length} kelompok unit</strong> dan{" "}
          <strong>{detail?.photos.length ?? 0} foto</strong> terkait akan
          dihapus permanen dari katalog dan Cloudinary.
        </p>
        {deleteError ? (
          <p className="bento-err" role="alert">
            {deleteError}
          </p>
        ) : null}
        <div className="vk-modal-actions" style={{ flexWrap: "wrap" }}>
          <button
            type="button"
            disabled={deleting}
            onClick={() => setDeleteOpen(false)}
            className="vk-btn vk-btn--lg"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={handleConfirmDeleteProject}
            className="vk-btn vk-btn--danger vk-btn--lg"
          >
            {deleting ? "Menghapus..." : "Ya, Hapus Permanen"}
          </button>
        </div>
      </AccessibleModal>

      <AccessibleModal
        open={shareOpen}
        onClose={() => !shareSaving && setShareOpen(false)}
        title="Bagikan Tampilan Publik"
        maxWidth="560px"
        footer={
          <>
            <button
              type="button"
              disabled={shareLoading || shareSaving}
              onClick={() => void handleCopyPublicDetailLink()}
              className="vk-btn flex-1 sm:flex-none justify-center"
            >
              <Copy aria-hidden="true" />
              <span>Salin Tautan</span>
            </button>
            <button
              type="button"
              disabled={shareLoading || shareSaving}
              onClick={() => void handleSharePublicDetail()}
              className="vk-btn flex-1 sm:flex-none justify-center"
            >
              <Share2 aria-hidden="true" />
              <span>Bagikan</span>
            </button>
            <button
              type="button"
              disabled={shareLoading || shareSaving}
              onClick={() => void handleOpenPublicDetail()}
              className="vk-btn vk-btn--primary w-full sm:w-auto justify-center"
            >
              <ExternalLink aria-hidden="true" />
              <span>
                {shareSaving ? "Menyiapkan..." : "Buka Tampilan Publik"}
              </span>
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="bento-muted !text-[12.5px] leading-snug">
            Tautan publik khusus akun Anda untuk dibagikan ke klien tanpa login.
          </p>

          {shareLoading ? (
            <p className="bento-hint">Menyiapkan konfigurasi kontak akun...</p>
          ) : (
            <>
              <div className="bento-field">
                <span className="bento-label">Gaya Tampilan Terpilih</span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {PUBLIC_PROJECT_LAYOUTS.map((layout) => {
                    const active = shareLayoutId === layout.id;
                    return (
                      <button
                        key={layout.id}
                        type="button"
                        onClick={() => {
                          setShareLayoutId(layout.id);
                          setShareDirty(true);
                        }}
                        className={`rounded-lg p-1.5 text-left border cursor-pointer flex flex-col gap-1 ${
                          active
                            ? "border-[#134E3A] bg-[#134E3A]/[0.06] ring-1 ring-[#134E3A]"
                            : "border-black/10"
                        }`}
                        aria-pressed={active}
                      >
                        <PublicLayoutWireframe layoutId={layout.id} />
                        <span className="text-[11px] font-semibold truncate">
                          {layout.code} · {layout.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="bento-field">
                  <label className="bento-label" htmlFor="share-sales-name">
                    Nama Sales (Opsional)
                  </label>
                  <input
                    id="share-sales-name"
                    className="bento-input"
                    value={shareSalesName}
                    onChange={(e) => {
                      setShareSalesName(e.target.value);
                      setShareDirty(true);
                    }}
                    placeholder={
                      currentUserName?.trim() ||
                      session?.user?.name?.trim() ||
                      "Otomatis dari nama akun Anda"
                    }
                  />
                </div>

                <div className="bento-field">
                  <label className="bento-label" htmlFor="share-sales-wa">
                    Nomor WhatsApp (Opsional)
                  </label>
                  <input
                    id="share-sales-wa"
                    className="bento-input"
                    type="tel"
                    inputMode="tel"
                    value={shareWhatsapp}
                    onChange={(e) => {
                      setShareWhatsapp(e.target.value);
                      setShareDirty(true);
                    }}
                    placeholder="Mis. 081234567890"
                  />
                </div>
              </div>

              {detail?.mapsUrl
                ? (() => {
                    const effectiveHideMaps =
                      shareHideMaps ?? Boolean(detail.hideMaps);
                    return (
                      <div className="bento-field">
                        <span className="bento-label">
                          Tampilan Google Maps
                        </span>
                        <div
                          className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-2"
                          role="group"
                          aria-label="Pengaturan visibilitas Google Maps per akun"
                        >
                          <button
                            type="button"
                            className="bento-chip justify-center"
                            aria-pressed={!effectiveHideMaps}
                            onClick={() => {
                              setShareHideMaps(false);
                              setShareDirty(true);
                            }}
                          >
                            Tampilkan Langsung
                          </button>
                          <button
                            type="button"
                            className="bento-chip justify-center"
                            aria-pressed={effectiveHideMaps}
                            onClick={() => {
                              setShareHideMaps(true);
                              setShareDirty(true);
                            }}
                          >
                            Sembunyikan (Pop-up Sales)
                          </button>
                        </div>
                        <span className="bento-hint">
                          {effectiveHideMaps
                            ? "Klik tombol Maps memunculkan pop-up kontak Anda (auto-hilang 3,5 detik)."
                            : "Klien langsung diarahkan ke tautan Google Maps."}
                        </span>
                      </div>
                    );
                  })()
                : null}

              {shareId ? (
                <div className="bento-field">
                  <span className="bento-label">Tautan Publik Akun Anda</span>
                  <code className="block rounded-lg border border-black/10 bg-black/[0.03] px-2.5 py-1.5 text-[11.5px] break-all">
                    {typeof window !== "undefined"
                      ? getPublicDetailShareUrl(shareId)
                      : `/publik/${shareId}`}
                  </code>
                </div>
              ) : null}
            </>
          )}

          {shareError ? (
            <p className="bento-err" role="alert">
              {shareError}
            </p>
          ) : null}

          {shareFeedback ? (
            <div className="bento-banner bento-banner--ok" role="status">
              <span>{shareFeedback}</span>
            </div>
          ) : null}
        </div>
      </AccessibleModal>

      <SiteplanLightboxModal
        open={siteplanPreviewOpen}
        onClose={() => setSiteplanPreviewOpen(false)}
        siteplanUrl={detail?.siteplanUrl ?? null}
        projectName={detail?.name ?? "Perumahan"}
      />

      <PublicPhotoLightboxModal
        photos={photos}
        activeIndex={lightboxIndex}
        projectName={detail?.name ?? "Perumahan"}
        onChangeIndex={setLightboxIndex}
        onClose={() => setLightboxIndex(null)}
      />

      <PublicLayoutPickerModal
        open={layoutPickerOpen}
        onClose={() => {
          setLayoutPickerOpen(false);
          setShareError(null);
        }}
        projectName={detail?.name ?? "Perumahan"}
        projectArea={detail?.area}
        accountName={currentUserName}
        hasSavedForProject={Boolean(shareId)}
        initialLayoutId={shareLayoutId}
        savedLayoutId={shareLayoutId}
        loadingDraft={shareLoading}
        submitting={shareSaving}
        errorMsg={shareError}
        confirmLabelPrefix="Terapkan"
        onConfirm={(chosenLayout) => void handleSelectLayout(chosenLayout)}
      />

      {renderProjectPayload ? (
        <HiddenMapsSalesPopup
          openKey={hiddenMapsPopupKey}
          layoutId={shareLayoutId}
          projectName={renderProjectPayload.name}
          area={renderProjectPayload.area}
          salesContact={renderProjectPayload.salesContact}
          onClose={() => setHiddenMapsPopupKey(0)}
        />
      ) : null}
    </AppShell>
  );
}
