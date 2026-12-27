"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import {
  Clock,
  Download,
  ExternalLink,
  FileText,
  Images,
  LayoutTemplate,
  Link2,
  Loader2,
  Map as MapIcon,
  Stamp,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ScrollReveal } from "@/components/motion";
import { RetroactiveWatermarkPanel } from "@/components/settings/RetroactiveWatermarkPanel";
import {
  useWatermarkReminder,
  WatermarkReminderModal,
} from "@/components/settings/WatermarkReminderModal";
import { ProjectUnitsPanel } from "@/components/perumahan/ProjectUnitsPanel";
import {
  ProjectImageDownloadModal,
  type ReadyDownloadImage,
} from "@/components/perumahan/ProjectImageDownloadModal";
import type { UnitItem } from "@/components/perumahan/UnitFormModal";
import { PublicLayoutPickerModal } from "@/components/public-project/PublicLayoutPickerModal";
import { HiddenMapsSalesPopup } from "@/components/public-project/HiddenMapsSalesPopup";
import { PublicPhotoLightboxModal } from "@/components/public-project/PublicPhotoLightboxModal";
import { PublicProjectRenderer } from "@/components/public-project/PublicProjectRenderer";
import { PublicProjectShareModal } from "@/components/public-project/PublicProjectShareModal";
import { SiteplanLightboxModal } from "@/components/public-project/SiteplanCard";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import { authClient } from "@/lib/auth-client";
import { getAvatarUrl } from "@/lib/cloudinary-urls";
import {
  emitRealtimeDataUpdate,
  useRealtimeSync,
} from "@/lib/use-realtime-sync";
import {
  hasHousingType,
  toggleHousingTypeSelection,
  type HousingType,
} from "@/lib/format";
import {
  isDiscardableDraftPublicId,
  useDraftUploads,
} from "@/lib/draft-uploads";
import { compressAndUploadPhoto } from "@/lib/image-upload";
import { mergeProjectGalleryPhotos } from "@/lib/unit-assets";
import {
  buildFlatImageFilename,
  canNativeShareFiles,
  hashImageBytes,
  isMobileOrPwaDownloadContext,
  resolveImageExtension,
  triggerBrowserFileDownload,
  type ProjectImageCategory,
} from "@/lib/project-image-bundle";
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
  const [downloadingImages, setDownloadingImages] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<{
    phase: "fetch" | "save";
    current: number;
    total: number;
  } | null>(null);
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [readyDownloadFiles, setReadyDownloadFiles] = useState<
    ReadyDownloadImage[]
  >([]);
  const [savedDownloadFileIds, setSavedDownloadFileIds] = useState<Set<string>>(
    () => new Set()
  );
  const [downloadSummaryMeta, setDownloadSummaryMeta] = useState<{
    skippedDuplicates: number;
    failedCount: number;
  }>({ skippedDuplicates: 0, failedCount: 0 });
  const [downloadModalFeedback, setDownloadModalFeedback] = useState<
    string | null
  >(null);
  const [downloadModalError, setDownloadModalError] = useState<string | null>(
    null
  );
  const [savingBatchFiles, setSavingBatchFiles] = useState(false);
  const downloadPreviewUrlsRef = useRef<string[]>([]);

  const revokeDownloadPreviews = useCallback(() => {
    for (const url of downloadPreviewUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    downloadPreviewUrlsRef.current = [];
  }, []);

  useEffect(() => revokeDownloadPreviews, [revokeDownloadPreviews]);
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
  const brochureFeatureEnabled = true;
  const [currentUserName, setCurrentUserName] = useState<string | null>(null);
  const [shareLayoutId, setShareLayoutId] = useState<PublicProjectLayoutId>(
    DEFAULT_PUBLIC_LAYOUT_ID
  );
  const [initialShareResolved, setInitialShareResolved] = useState(false);
  const [shareSalesName, setShareSalesName] = useState("");
  const [shareWhatsapp, setShareWhatsapp] = useState("");
  const [shareHideMaps, setShareHideMaps] = useState<boolean | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [siteplanPreviewOpen, setSiteplanPreviewOpen] = useState(false);
  const [retroWatermarkOpen, setRetroWatermarkOpen] = useState(false);
  const [retroWatermarkProcessing, setRetroWatermarkProcessing] =
    useState(false);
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
    isWatermarked?: boolean;
  } | null>(null);
  const [editRemoveSiteplan, setEditRemoveSiteplan] = useState(false);
  const [uploadingSiteplan, setUploadingSiteplan] = useState(false);
  const [siteplanUploadMsg, setSiteplanUploadMsg] = useState<string | null>(
    null
  );
  const editDraftUploads = useDraftUploads();
  const editSiteplanBlobUrlRef = useRef<string | null>(null);
  const watermarkReminder = useWatermarkReminder({
    autoPromptOnOpen: editOpen,
    contextLabel: "Ubah Data Perumahan",
    sessionKey: editOpen,
  });
  const [editError, setEditError] = useState<string | null>(null);

  useEffect(() => {
    const nextBlob = editSiteplan?.previewUrl?.startsWith("blob:")
      ? editSiteplan.previewUrl
      : null;
    const prevBlob = editSiteplanBlobUrlRef.current;
    if (prevBlob && prevBlob !== nextBlob) {
      URL.revokeObjectURL(prevBlob);
    }
    editSiteplanBlobUrlRef.current = nextBlob;
  }, [editSiteplan?.previewUrl]);

  useEffect(() => {
    return () => {
      if (editSiteplanBlobUrlRef.current) {
        URL.revokeObjectURL(editSiteplanBlobUrlRef.current);
        editSiteplanBlobUrlRef.current = null;
      }
    };
  }, []);

  const detailAbortRef = useRef<AbortController | null>(null);
  const detailSeqRef = useRef(0);
  const shareAbortRef = useRef<AbortController | null>(null);
  const shareSeqRef = useRef(0);

  const fetchDetailRecord = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!projectId) return;
      const silent = options?.silent ?? false;
      detailAbortRef.current?.abort();
      const controller = new AbortController();
      detailAbortRef.current = controller;
      const seq = ++detailSeqRef.current;

      if (!silent) {
        setErrorMsg(null);
      }
      try {
        const res = await fetch(`/api/projects/${projectId}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (seq !== detailSeqRef.current) return;
        const data = (await res.json()) as {
          project?: ProjectDetailData;
          error?: string;
        };
        if (seq !== detailSeqRef.current) return;
        if (!res.ok || !data.project) {
          if (!silent) {
            setErrorMsg(data.error ?? "Gagal memuat detail perumahan.");
            setDetail(null);
          }
          return;
        }
        setDetail(data.project);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        if (seq !== detailSeqRef.current) return;
        if (!silent) {
          setErrorMsg(
            "Tidak dapat terhubung ke server. Periksa sinyal internet Anda lalu tekan Muat Ulang."
          );
        }
      }
    },
    [projectId]
  );

  const loadDetail = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!projectId) return;
      const silent = options?.silent ?? false;
      if (!silent) {
        setLoading(true);
      }
      try {
        await fetchDetailRecord({ silent });
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [projectId, fetchDetailRecord]
  );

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
    async (
      offlineFallbackLayout?: PublicProjectLayoutId,
      options?: { silent?: boolean }
    ) => {
      if (!projectId) return;
      const silent = options?.silent ?? false;
      shareAbortRef.current?.abort();
      const controller = new AbortController();
      shareAbortRef.current = controller;
      const seq = ++shareSeqRef.current;

      if (!silent) {
        setShareLoading(true);
      }
      try {
        const res = await fetch(`/api/projects/${projectId}/public-share`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (seq !== shareSeqRef.current) return;
        const data = (await res.json()) as {
          brochureFeatureEnabled?: boolean;
          defaults?: {
            brochureFeatureEnabled?: boolean;
          };
          share?: {
            shareId: string | null;
            layoutId?: PublicProjectLayoutId;
            salesName: string | null;
            whatsappNumber: string | null;
            hideMaps?: boolean | null;
            projectHideMaps?: boolean;
            brochureId?: string | null;
            brochureFeatureEnabled?: boolean;
          };
          currentUserName?: string | null;
        };
        if (seq !== shareSeqRef.current) return;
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
        } else if (offlineFallbackLayout) {
          setShareLayoutId(offlineFallbackLayout);
        }
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        if (seq !== shareSeqRef.current) return;
        if (offlineFallbackLayout) {
          setShareLayoutId(offlineFallbackLayout);
        }
      } finally {
        if (seq === shareSeqRef.current) {
          if (!silent) {
            setShareLoading(false);
          }
          setInitialShareResolved(true);
        }
      }
    },
    [projectId]
  );

  useEffect(() => {
    return () => {
      detailAbortRef.current?.abort();
      shareAbortRef.current?.abort();
    };
  }, []);

  useRealtimeSync(
    async () => {
      await Promise.all([
        loadDetail({ silent: true }),
        loadShareDraft(undefined, { silent: true }),
      ]);
    },
    { enabled: Boolean(projectId), intervalMs: 20_000 }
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

  async function runEditSiteplanUpload(file: File) {
    if (!isOnline) {
      setEditError(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    const prevPublicId = editSiteplan?.cloudinaryPublicId;
    const prevPreviewUrl = editSiteplan?.previewUrl;
    setEditError(null);
    setUploadingSiteplan(true);
    setSiteplanUploadMsg("Mengompres gambar siteplan (HD hingga 2560 px)...");
    const previewUrl = URL.createObjectURL(file);
    if (prevPreviewUrl?.startsWith("blob:") && prevPreviewUrl !== previewUrl) {
      URL.revokeObjectURL(prevPreviewUrl);
    }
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
        createPreviewUrl: true,
        onProgress: (info) => setSiteplanUploadMsg(info.message),
      });
      if (uploaded.previewBlobUrl && uploaded.previewBlobUrl !== previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
      editDraftUploads.replace(prevPublicId, uploaded.cloudinaryPublicId);
      setEditSiteplan({
        cloudinaryPublicId: uploaded.cloudinaryPublicId,
        url: uploaded.url,
        previewUrl: uploaded.previewBlobUrl ?? previewUrl,
        isWatermarked: Boolean(uploaded.watermarked),
      });
      setSiteplanUploadMsg(
        uploaded.watermarked
          ? `Siteplan berwatermark resolusi asli (${uploaded.compressedSizeKb} KB) siap disimpan.`
          : `Siteplan resolusi asli (${uploaded.compressedSizeKb} KB) siap disimpan.`
      );
    } catch (err) {
      URL.revokeObjectURL(previewUrl);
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

  async function handleEditSiteplanSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    await watermarkReminder.guardPhotoUpload(() => runEditSiteplanUpload(file));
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
            isWatermarked: Boolean(editSiteplan.isWatermarked),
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

      editDraftUploads.commit();
      emitRealtimeDataUpdate();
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

      emitRealtimeDataUpdate();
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

  async function openShareModal() {
    if (!detail) return;
    setShareOpen(true);
    setShareError(null);
    setShareFeedback(null);
  }

  async function saveInternalLayoutPreference(
    targetLayoutId: PublicProjectLayoutId
  ): Promise<boolean> {
    if (!detail) return false;
    if (!isOnline) {
      setShareError(OFFLINE_MUTATION_MESSAGE);
      return false;
    }
    setShareSaving(true);
    setShareError(null);
    try {
      const res = await fetch(`/api/projects/${detail.id}/public-share`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ layoutId: targetLayoutId }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        preference?: { layoutId: PublicProjectLayoutId };
        currentUserName?: string | null;
        error?: string;
      };
      if (!res.ok) {
        setShareError(
          data.error ?? "Gagal menyimpan preferensi gaya tampilan."
        );
        return false;
      }
      if (data.preference?.layoutId) {
        setShareLayoutId(data.preference.layoutId);
      }
      if (data.currentUserName !== undefined) {
        setCurrentUserName(data.currentUserName);
      }
      emitRealtimeDataUpdate();
      return true;
    } catch {
      setShareError(
        "Koneksi bermasalah saat menyimpan preferensi gaya tampilan."
      );
      return false;
    } finally {
      setShareSaving(false);
    }
  }

  async function handleSelectLayout(layoutId: PublicProjectLayoutId) {
    setShareLayoutId(layoutId);
    setShareFeedback(null);
    setShareError(null);
    const saved = await saveInternalLayoutPreference(layoutId);
    if (saved) {
      const chosen = PUBLIC_PROJECT_LAYOUTS.find((l) => l.id === layoutId);
      setShareFeedback(
        `Gaya tampilan internal ${chosen?.code ?? ""} (${chosen?.name ?? layoutId}) disimpan untuk akun ${currentUserName?.trim() || "Anda"}. Link publik yang sudah dibuat tidak ikut berubah.`
      );
      setLayoutPickerOpen(false);
    }
  }

  const units = detail?.units ?? [];
  const photos = useMemo(
    () =>
      mergeProjectGalleryPhotos(detail?.photos ?? [], detail?.units ?? []),
    [detail]
  );

  const hasDownloadableImages = useMemo(() => {
    if (!detail) return false;
    if (detail.siteplanUrl?.trim()) return true;
    if (photos.length > 0) return true;
    return (detail.units ?? []).some(
      (u) =>
        Boolean(u.photoUrl) ||
        Boolean(u.photoFullUrl) ||
        (u.unitPhotos?.length ?? 0) > 0 ||
        (u.floorPlans?.length ?? 0) > 0
    );
  }, [detail, photos]);

  const saveFilesSequentially = useCallback(
    async (files: ReadyDownloadImage[]) => {
      if (files.length === 0) return;
      setSavingBatchFiles(true);
      setDownloadModalError(null);
      setDownloadModalFeedback(null);

      try {
        for (let idx = 0; idx < files.length; idx += 1) {
          const file = files[idx];
          setDownloadProgress({
            phase: "save",
            current: idx + 1,
            total: files.length,
          });

          triggerBrowserFileDownload(file.blob, file.filename);
          setSavedDownloadFileIds((prev) => {
            const next = new Set(prev);
            next.add(file.id);
            return next;
          });

          if (idx < files.length - 1) {
            await new Promise<void>((resolve) => {
              window.setTimeout(resolve, 650);
            });
          }
        }
      } finally {
        setDownloadProgress(null);
        setSavingBatchFiles(false);
      }
    },
    []
  );

  const canShareAllReadyFiles = useMemo(
    () => canNativeShareFiles(readyDownloadFiles.map((f) => f.file)),
    [readyDownloadFiles]
  );

  const detailName = detail?.name;
  const handleNativeShareAll = useCallback(async () => {
    if (readyDownloadFiles.length === 0) return;
    setDownloadModalError(null);
    setDownloadModalFeedback(null);

    try {
      const shareFiles = readyDownloadFiles.map((f) => f.file);
      if (!canNativeShareFiles(shareFiles)) {
        setDownloadModalError(
          "Perangkat ini belum mendukung berbagi banyak gambar sekaligus. Gunakan tombol Unduh Semua atau tombol Unduh per file di bawah."
        );
        return;
      }

      await navigator.share({
        files: shareFiles,
        title: detailName ? `Gambar ${detailName}` : "Gambar Perumahan",
      });
      setSavedDownloadFileIds(new Set(readyDownloadFiles.map((f) => f.id)));
      setDownloadModalFeedback(
        `${readyDownloadFiles.length} gambar berhasil dikirim ke menu simpan / bagikan perangkat.`
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setDownloadModalError(
        "Gagal membuka menu simpan / bagikan. Silakan gunakan tombol Unduh Semua atau tombol Unduh per file."
      );
    }
  }, [detailName, readyDownloadFiles]);

  const handleSaveSingleFile = useCallback((item: ReadyDownloadImage) => {
    triggerBrowserFileDownload(item.blob, item.filename);
    setSavedDownloadFileIds((prev) => {
      const next = new Set(prev);
      next.add(item.id);
      return next;
    });
    setDownloadModalError(null);
    setDownloadModalFeedback(`File "${item.filename}" dikirim ke Unduhan.`);
  }, []);

  const handleSaveAllFromModal = useCallback(async () => {
    await saveFilesSequentially(readyDownloadFiles);
    setDownloadModalFeedback(
      `${readyDownloadFiles.length} file gambar dikirim ke Unduhan. Jika masih ada yang terlewat, tekan tombol Unduh di masing-masing file.`
    );
  }, [readyDownloadFiles, saveFilesSequentially]);

  const handleDownloadAllImages = useCallback(async () => {
    if (!projectId || downloadingImages || savingBatchFiles) return;
    if (!isOnline) {
      setErrorMsg(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    setDownloadingImages(true);
    setDownloadProgress(null);
    setDownloadModalFeedback(null);
    setDownloadModalError(null);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const manifestUrl = `/api/projects/${encodeURIComponent(projectId)}/download-images`;
      const res = await fetch(manifestUrl, { cache: "no-store" });
      if (!res.ok) {
        const errData = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        setErrorMsg(
          errData?.error ?? "Gagal memuat daftar gambar perumahan."
        );
        return;
      }

      const manifest = (await res.json()) as {
        projectSlug?: string;
        items?: Array<{
          category: ProjectImageCategory;
          url: string;
          label?: string | null;
          isCover?: boolean;
        }>;
        skippedUrlDuplicates?: number;
      };

      const items = manifest.items ?? [];
      if (items.length === 0) {
        setErrorMsg(
          "Belum ada gambar perumahan, unit, siteplan, atau denah untuk diunduh."
        );
        return;
      }

      const projectSlug = manifest.projectSlug || "perumahan";
      const seenHashes = new Set<string>();
      const usedNames = new Set<string>();
      const sequenceByCategory: Record<ProjectImageCategory, number> = {
        siteplan: 0,
        project_photo: 0,
        unit_photo: 0,
        floor_plan: 0,
      };

      const readyFiles: ReadyDownloadImage[] = [];
      const newPreviewUrls: string[] = [];
      const batchToken = Date.now();
      let skippedContentDuplicates = 0;
      let failedCount = 0;

      // Phase 1: Fetch all assets and deduplicate by binary content hash before saving
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        setDownloadProgress({
          phase: "fetch",
          current: i + 1,
          total: items.length,
        });

        let imgRes: Response | null = null;
        try {
          const directRes = await fetch(item.url, {
            mode: "cors",
            cache: "no-store",
          });
          if (directRes.ok) {
            imgRes = directRes;
          }
        } catch {
          imgRes = null;
        }

        if (!imgRes) {
          try {
            const proxyRes = await fetch(
              `${manifestUrl}?url=${encodeURIComponent(item.url)}`,
              { cache: "no-store" }
            );
            if (proxyRes.ok) {
              imgRes = proxyRes;
            }
          } catch {
            imgRes = null;
          }
        }

        if (!imgRes) {
          failedCount += 1;
          continue;
        }

        const contentType = imgRes.headers.get("content-type");
        if (contentType && !contentType.toLowerCase().startsWith("image/")) {
          failedCount += 1;
          continue;
        }

        const arrayBuffer = await imgRes.arrayBuffer();
        if (arrayBuffer.byteLength === 0) {
          failedCount += 1;
          continue;
        }

        const bytes = new Uint8Array(arrayBuffer);
        const contentHash = await hashImageBytes(bytes);
        if (seenHashes.has(contentHash)) {
          skippedContentDuplicates += 1;
          continue;
        }
        seenHashes.add(contentHash);

        sequenceByCategory[item.category] += 1;
        const ext = resolveImageExtension(contentType, item.url);
        const filename = buildFlatImageFilename({
          projectSlug,
          category: item.category,
          sequence: sequenceByCategory[item.category],
          label: item.label,
          isCover: item.isCover,
          ext,
          usedNames,
        });

        const mimeType = contentType?.split(";", 1)[0].trim() || "image/jpeg";
        const blob = new Blob([arrayBuffer], { type: mimeType });
        const file = new File([arrayBuffer], filename, { type: mimeType });
        const previewUrl = URL.createObjectURL(blob);
        newPreviewUrls.push(previewUrl);

        readyFiles.push({
          id: `${batchToken}-${readyFiles.length}-${filename}`,
          category: item.category,
          filename,
          blob,
          file,
          previewUrl,
          sizeBytes: arrayBuffer.byteLength,
        });
      }

      const totalSkipped =
        (manifest.skippedUrlDuplicates ?? 0) + skippedContentDuplicates;

      if (readyFiles.length === 0) {
        for (const url of newPreviewUrls) {
          URL.revokeObjectURL(url);
        }
        setErrorMsg(
          "Gagal mengunduh file gambar. Periksa koneksi internet lalu coba lagi."
        );
        return;
      }

      revokeDownloadPreviews();
      downloadPreviewUrlsRef.current = newPreviewUrls;
      setReadyDownloadFiles(readyFiles);
      setSavedDownloadFileIds(new Set());
      setDownloadSummaryMeta({
        skippedDuplicates: totalSkipped,
        failedCount,
      });

      const isMobileOrPwa = isMobileOrPwaDownloadContext(window);
      if (isMobileOrPwa) {
        setDownloadProgress(null);
        setDownloadModalOpen(true);
        const parts = [`${readyFiles.length} gambar unik siap disimpan`];
        if (totalSkipped > 0) {
          parts.push(`${totalSkipped} duplikat dilewati`);
        }
        setStatusMsg(parts.join(" · "));
        return;
      }

      // Desktop web: start sequential download right away and keep modal ready as fallback
      await saveFilesSequentially(readyFiles);

      const downloadedCount = readyFiles.length;
      const parts = [`${downloadedCount} gambar unik dikirim ke Unduhan`];
      if (totalSkipped > 0) {
        parts.push(`${totalSkipped} duplikat dilewati`);
      }
      if (failedCount > 0) {
        parts.push(`${failedCount} gagal`);
      }
      setStatusMsg(parts.join(" · "));
    } catch {
      setErrorMsg(
        "Tidak dapat terhubung ke server saat mengunduh gambar. Coba lagi."
      );
    } finally {
      setDownloadProgress(null);
      setDownloadingImages(false);
    }
  }, [
    downloadingImages,
    isOnline,
    projectId,
    revokeDownloadPreviews,
    saveFilesSequentially,
    savingBatchFiles,
  ]);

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
        brochureId: brochureFeatureEnabled ? shareBrochureId : null,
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
          landArea: u.landArea ?? null,
          buildingArea: u.buildingArea ?? null,
          bedrooms: u.bedrooms ?? null,
          bathrooms: u.bathrooms ?? null,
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
      hasMobileFab
      actions={
        detail ? (
          <div className="grid w-full grid-cols-2 gap-2 lg:flex lg:w-auto lg:flex-wrap lg:items-center lg:gap-1.5">
            <button
              type="button"
              onClick={() => {
                setShareError(null);
                setLayoutPickerOpen(true);
              }}
              className="vk-btn w-full justify-center !text-[13px] whitespace-nowrap lg:w-auto"
            >
              <LayoutTemplate size={16} className="shrink-0" aria-hidden="true" />
              <span>Ganti Gaya</span>
            </button>
            <button
              type="button"
              onClick={() => void openShareModal()}
              className="vk-btn vk-btn--primary hidden lg:inline-flex justify-center !text-[13px] whitespace-nowrap lg:w-auto"
            >
              <ExternalLink size={16} className="shrink-0" aria-hidden="true" />
              <span>Tampilkan Publik</span>
            </button>
            <button
              type="button"
              onClick={openEditModal}
              className="vk-btn vk-btn--accent w-full justify-center !text-[13px] whitespace-nowrap lg:w-auto"
            >
              <span>Ubah Data</span>
            </button>
          </div>
        ) : null
      }
    >
      {loading ? (
        <ScrollReveal
          as="section"
          className="bento-tile bento-tile--soft mb-4"
          data-state="loading"
          role="status"
        >
          <h2 className="bento-tile-title">Memuat Detail Terbaru</h2>
          <p className="bento-muted">
            Mengambil data perumahan dan daftar unit terbaru dari server...
          </p>
        </ScrollReveal>
      ) : null}

      {errorMsg ? (
        <ScrollReveal
          as="section"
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
        </ScrollReveal>
      ) : null}

      {statusMsg ? (
        <div
          className="bento-banner bento-banner--ok mb-3 !py-2 !px-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
          data-state="success"
          role="status"
        >
          <span className="min-w-0 flex-1 text-[12.5px] leading-snug">
            {statusMsg}
          </span>
          {readyDownloadFiles.length > 0 ? (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setDownloadModalError(null);
                  setDownloadModalFeedback(null);
                  setDownloadModalOpen(true);
                }}
                className="vk-btn shrink-0 !min-h-[30px] !px-2.5 !text-[12px] whitespace-nowrap"
              >
                <Download size={14} aria-hidden="true" />
                <span>Lihat File ({readyDownloadFiles.length})</span>
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {shareFeedback ? (
        <div className="bento-banner bento-banner--ok mb-3 !py-2 !px-3 text-[12.5px]" role="status">
          <span>{shareFeedback}</span>
        </div>
      ) : null}

      {detail && renderProjectPayload && initialShareResolved ? (
        <div className="flex flex-col gap-3 pb-14 lg:pb-6 min-w-0">
          <ScrollReveal className="bento-tile !py-2 !px-3 flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 lg:flex-col lg:items-start lg:gap-0.5 min-w-0">
              <span className="bento-badge bento-badge--ok !text-[11.5px] !py-0.5 !px-2 whitespace-nowrap">
                Gaya {activeLayoutMeta.code} · {activeLayoutMeta.name}
              </span>
              <span className="bento-muted !text-[11.5px] truncate">
                {currentUserName?.trim()
                  ? `Akun ${currentUserName.trim()}`
                  : "Akun Anda"}
                {" · Diperbarui "}
                {detail.updatedByName ?? "Tim Sales"}
              </span>
            </div>
            <div
              className={
                brochureFeatureEnabled
                  ? "grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:items-center sm:justify-end lg:flex-nowrap lg:shrink-0"
                  : "grid grid-cols-6 gap-1.5 sm:flex sm:flex-wrap sm:items-center sm:justify-end lg:flex-nowrap lg:shrink-0"
              }
            >
              <Link
                href={`/perumahan/${projectId}/foto`}
                className={`order-1 ${
                  brochureFeatureEnabled ? "" : "col-span-3"
                } sm:order-none vk-btn !min-h-[30px] !px-2 sm:!px-2.5 !text-[11.5px] sm:!text-[12px] whitespace-nowrap justify-center`}
              >
                <Images size={14} aria-hidden="true" />
                <span>Foto ({photos.length})</span>
              </Link>
              {hasDownloadableImages ? (
                <button
                  type="button"
                  onClick={() => setRetroWatermarkOpen(true)}
                  className={`order-2 ${
                    brochureFeatureEnabled ? "" : "col-span-3"
                  } sm:order-none vk-btn !min-h-[30px] !px-2 sm:!px-2.5 !text-[11.5px] sm:!text-[12px] whitespace-nowrap justify-center`}
                  title="Terapkan watermark ke foto sampul, galeri, siteplan, foto unit, atau denah yang sudah terunggah"
                >
                  <Stamp size={14} aria-hidden="true" />
                  <span>Watermark</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => void handleDownloadAllImages()}
                disabled={downloadingImages || !hasDownloadableImages}
                className={`${
                  brochureFeatureEnabled
                    ? "order-7 col-span-3"
                    : "order-6 col-span-6"
                } sm:order-none vk-btn min-w-0 max-w-full overflow-hidden !gap-1 sm:!gap-1.5 !min-h-[30px] !px-1.5 sm:!px-2.5 !text-[11.5px] sm:!text-[12px] whitespace-nowrap justify-center`}
                aria-label="Unduh semua gambar perumahan"
                title={
                  hasDownloadableImages
                    ? "Unduh langsung semua file gambar perumahan, unit, siteplan, dan denah tanpa duplikat"
                    : "Belum ada gambar untuk diunduh"
                }
              >
                {downloadingImages ? (
                  <Loader2 size={14} className="shrink-0 animate-spin" aria-hidden="true" />
                ) : (
                  <Download size={14} className="shrink-0" aria-hidden="true" />
                )}
                {downloadingImages ? (
                  <span className="truncate">
                    {downloadProgress
                      ? downloadProgress.phase === "fetch"
                        ? `Siap ${downloadProgress.current}/${downloadProgress.total}...`
                        : `Simpan ${downloadProgress.current}/${downloadProgress.total}...`
                      : "Memeriksa..."}
                  </span>
                ) : brochureFeatureEnabled ? (
                  <>
                    <span className="truncate sm:hidden xl:inline">Unduh Gambar</span>
                    <span className="hidden sm:inline xl:hidden">Unduh</span>
                  </>
                ) : (
                  <span className="truncate">Unduh Gambar</span>
                )}
              </button>
              {brochureFeatureEnabled ? (
                <Link
                  href={`/perumahan/${projectId}/brosur`}
                  className="order-3 sm:order-none vk-btn !min-h-[30px] !px-2 sm:!px-2.5 !text-[11.5px] sm:!text-[12px] whitespace-nowrap justify-center"
                >
                  <FileText size={14} aria-hidden="true" />
                  <span>Brosur</span>
                </Link>
              ) : null}
              <button
                type="button"
                onClick={() => void openShareModal()}
                className={`${
                  brochureFeatureEnabled
                    ? "order-6"
                    : "order-5 col-span-2"
                } sm:order-none vk-btn !min-h-[30px] !px-2 sm:!px-2.5 !text-[11.5px] sm:!text-[12px] whitespace-nowrap justify-center`}
              >
                <Link2 size={14} aria-hidden="true" />
                <span>Link</span>
              </button>
              <Link
                href="/riwayat"
                className={`${
                  brochureFeatureEnabled
                    ? "order-5"
                    : "order-4 col-span-2"
                } sm:order-none vk-btn !min-h-[30px] !px-2 sm:!px-2.5 !text-[11.5px] sm:!text-[12px] whitespace-nowrap justify-center`}
              >
                <Clock size={14} aria-hidden="true" />
                <span>Riwayat</span>
              </Link>
              <span
                className="hidden lg:inline-block h-4 w-px bg-[#E6E1D8] dark:bg-white/15 mx-0.5 shrink-0"
                aria-hidden="true"
              />
              <button
                type="button"
                onClick={() => {
                  setDeleteError(null);
                  setDeleteOpen(true);
                }}
                className={`${
                  brochureFeatureEnabled
                    ? "order-4"
                    : "order-3 col-span-2"
                } sm:order-none vk-btn vk-btn--ghost !min-h-[30px] !px-2 sm:!px-2.5 !text-[11.5px] sm:!text-[12px] whitespace-nowrap justify-center`}
                style={{ color: "var(--vk-color-danger-text)" }}
              >
                <Trash2 size={14} aria-hidden="true" />
                <span>Hapus</span>
              </button>
            </div>
          </ScrollReveal>

          <div
            className={`min-w-0 w-full max-w-full overflow-x-clip rounded-2xl border border-[#E6E3DC] dark:border-white/12 p-2.5 sm:p-4 shadow-[0_2px_10px_rgba(23,20,18,0.03)] transition-colors ${getPublicCanvasBgClass(
              shareLayoutId
            )}`}
          >
            <PublicProjectRenderer
              project={renderProjectPayload}
              enableEntranceMotion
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
        onClose={() => {
          if (saving || uploadingSiteplan) return;
          void editDraftUploads.discardAll();
          setEditOpen(false);
        }}
        title="Ubah Data Perumahan"
        maxWidth="540px"
        closeOnBackdropClick={false}
        footer={
          <>
            <button
              type="button"
              disabled={saving || uploadingSiteplan}
              onClick={() => {
                void editDraftUploads.discardAll();
                setEditOpen(false);
              }}
              className="vk-btn vk-btn--lg"
            >
              Batal
            </button>
            <button
              type="submit"
              form="edit-project-form"
              disabled={saving || uploadingSiteplan}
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="bento-field min-w-0 order-2 sm:order-1">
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
            <div className="bento-field order-1 sm:order-2">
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
              className="bento-chips justify-end sm:justify-start"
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
                    if (
                      editSiteplan?.cloudinaryPublicId &&
                      isDiscardableDraftPublicId(editSiteplan.cloudinaryPublicId)
                    ) {
                      void editDraftUploads.discard(
                        editSiteplan.cloudinaryPublicId
                      );
                    }
                    setEditSiteplan(null);
                    if (detail?.siteplanUrl) {
                      setEditRemoveSiteplan(true);
                      setSiteplanUploadMsg(
                        "Siteplan akan dihapus saat disimpan."
                      );
                    } else {
                      setEditRemoveSiteplan(false);
                      setSiteplanUploadMsg(null);
                    }
                  }}
                  className="vk-btn vk-btn--ghost"
                  style={{ color: "var(--vk-color-danger-text)" }}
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

      <PublicProjectShareModal
        open={shareOpen}
        onClose={() => {
          setShareOpen(false);
          void loadShareDraft();
        }}
        projectId={projectId}
        projectName={detail?.name ?? "Perumahan"}
        hasMapsUrl={Boolean(detail?.mapsUrl?.trim())}
        onOpenEditProject={() => {
          setShareOpen(false);
          openEditModal();
        }}
      />

      <ProjectImageDownloadModal
        open={downloadModalOpen}
        onClose={() => setDownloadModalOpen(false)}
        projectName={detail?.name ?? "Perumahan"}
        files={readyDownloadFiles}
        savedFileIds={savedDownloadFileIds}
        skippedDuplicates={downloadSummaryMeta.skippedDuplicates}
        failedCount={downloadSummaryMeta.failedCount}
        canShareAll={canShareAllReadyFiles}
        savingBatch={savingBatchFiles}
        saveProgress={
          downloadProgress?.phase === "save"
            ? {
                current: downloadProgress.current,
                total: downloadProgress.total,
              }
            : null
        }
        feedback={downloadModalFeedback}
        error={downloadModalError}
        onShareNativeAll={() => void handleNativeShareAll()}
        onSaveAllSequential={() => void handleSaveAllFromModal()}
        onSaveSingle={handleSaveSingleFile}
      />

      <SiteplanLightboxModal
        open={siteplanPreviewOpen}
        onClose={() => setSiteplanPreviewOpen(false)}
        siteplanUrl={detail?.siteplanUrl ?? null}
        projectName={detail?.name ?? "Perumahan"}
      />

      <AccessibleModal
        open={retroWatermarkOpen}
        onClose={() => {
          if (!retroWatermarkProcessing) {
            setRetroWatermarkOpen(false);
          }
        }}
        title="Watermark Foto Lama"
        maxWidth="780px"
        closeOnBackdropClick={false}
      >
        <RetroactiveWatermarkPanel
          projectId={projectId}
          projectName={detail?.name ?? "Perumahan"}
          onProcessingChange={setRetroWatermarkProcessing}
          onCompleted={() => {
            void loadDetail({ silent: true });
          }}
        />
      </AccessibleModal>

      <PublicPhotoLightboxModal
        photos={photos}
        coverUrl={
          renderProjectPayload?.coverFullUrl ??
          renderProjectPayload?.coverUrl ??
          null
        }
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

      {detail ? (
        <div
          className="vk-mobile-quickbar no-print"
          role="region"
          aria-label="Aksi cepat perumahan"
        >
          <button
            type="button"
            onClick={() => void openShareModal()}
            className="vk-btn vk-btn--primary w-full justify-center !min-h-[44px] !px-3 !text-[13px]"
          >
            <ExternalLink size={15} className="shrink-0" aria-hidden="true" />
            <span>Tampilkan Publik</span>
          </button>
          <Link
            href={`/perumahan/${detail.id}/unit`}
            className="vk-btn vk-btn--accent w-full justify-center !min-h-[44px] !px-3 !text-[13px]"
          >
            <span>Kelola Unit</span>
          </Link>
        </div>
      ) : null}

      <WatermarkReminderModal {...watermarkReminder.modalProps} />
    </AppShell>
  );
}
