"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { Loader2, Map as MapIcon, Trash2 } from "lucide-react";
import {
  useWatermarkReminder,
  WatermarkReminderModal,
} from "@/components/settings/WatermarkReminderModal";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import {
  isDiscardableDraftPublicId,
  useDraftUploads,
} from "@/lib/draft-uploads";
import {
  hasHousingType,
  toggleHousingTypeSelection,
  type HousingType,
} from "@/lib/format";
import { compressAndUploadPhoto } from "@/lib/image-upload";
import {
  formatPropertyType,
  getActiveStatusLabel,
  getAllowedPaymentMethods,
  getPropertyFormCopy,
  getSoldOutLabel,
  normalizePropertyType,
  PROPERTY_TYPES,
  supportsHousingType,
  supportsSiteplan,
  type PropertyType,
} from "@/lib/property-type";
import { OFFLINE_MUTATION_MESSAGE, useOnlineStatus } from "@/lib/use-online-status";
import { emitRealtimeDataUpdate } from "@/lib/use-realtime-sync";
import { updateProjectSchema } from "@/lib/validators";

export type PaymentMethodKey = "kpr" | "cash" | "tempo";

interface DevOption {
  id: string;
  name: string;
}

const PAYMENT_METHOD_CHOICES: Array<{ id: PaymentMethodKey; label: string }> = [
  { id: "kpr", label: "KPR" },
  { id: "cash", label: "Cash" },
  { id: "tempo", label: "Cash Tempo" },
];

export interface EditPropertyInitialData {
  id: string;
  name: string;
  developerId: string | null;
  developerName: string | null;
  area: string;
  address: string | null;
  mapsUrl: string | null;
  hideMaps?: boolean;
  propertyType?: PropertyType;
  housingType: HousingType;
  status: "active" | "sold_out";
  description: string | null;
  paymentNotes?: string | null;
  siteplanUrl: string | null;
  siteplanThumbnailUrl: string | null;
  payments: Array<{
    method: PaymentMethodKey;
    notes: string | null;
  }>;
}

interface EditPropertyModalProps {
  open: boolean;
  projectId: string | null;
  initialData?: EditPropertyInitialData | null;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
}

export function EditPropertyModal({
  open,
  projectId,
  initialData,
  onClose,
  onSaved,
}: EditPropertyModalProps) {
  const isOnline = useOnlineStatus();

  const [developers, setDevelopers] = useState<DevOption[]>([]);
  const [activeProject, setActiveProject] =
    useState<EditPropertyInitialData | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [editName, setEditName] = useState("");
  const [editDeveloperId, setEditDeveloperId] = useState("");
  const [editArea, setEditArea] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editMapsUrl, setEditMapsUrl] = useState("");
  const [editHideMaps, setEditHideMaps] = useState(false);
  const [editPropertyType, setEditPropertyType] =
    useState<PropertyType>("perumahan");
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
  const [editError, setEditError] = useState<string | null>(null);

  const editFormCopy = getPropertyFormCopy(editPropertyType);
  const editAllowedPaymentMethods = getAllowedPaymentMethods(editPropertyType);
  const editShowSiteplanSection = supportsSiteplan(editPropertyType);
  const editDraftUploads = useDraftUploads();
  const editSiteplanBlobUrlRef = useRef<string | null>(null);
  const fetchAbortRef = useRef<AbortController | null>(null);
  const fetchSeqRef = useRef(0);
  const watermarkReminder = useWatermarkReminder({
    autoPromptOnOpen: false,
    contextLabel: "Ubah Data Properti",
    sessionKey: open,
  });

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
      fetchAbortRef.current?.abort();
      if (editSiteplanBlobUrlRef.current) {
        URL.revokeObjectURL(editSiteplanBlobUrlRef.current);
        editSiteplanBlobUrlRef.current = null;
      }
    };
  }, []);

  const populateFormFromProject = useCallback(
    (project: EditPropertyInitialData) => {
      setActiveProject(project);
      setEditName(project.name);
      setEditDeveloperId(project.developerId ?? "");
      setEditArea(project.area);
      setEditAddress(project.address ?? "");
      setEditMapsUrl(project.mapsUrl ?? "");
      setEditHideMaps(Boolean(project.hideMaps));
      setEditPropertyType(normalizePropertyType(project.propertyType));
      setEditHousingType(project.housingType);
      setEditStatus(project.status);
      setEditDescription(project.description ?? "");
      setEditPaymentMethods(
        Array.from(new Set(project.payments.map((p) => p.method)))
      );
      setEditPaymentNotes(
        project.paymentNotes?.trim() ||
          project.payments.find((p) => p.notes)?.notes ||
          ""
      );
      setEditSiteplan(
        project.siteplanUrl
          ? {
              cloudinaryPublicId: "existing-siteplan",
              url: project.siteplanUrl,
              previewUrl: project.siteplanThumbnailUrl ?? project.siteplanUrl,
            }
          : null
      );
      setEditRemoveSiteplan(false);
      setSiteplanUploadMsg(null);
      setEditError(null);
      setLoadError(null);
    },
    []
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

  const fetchProjectForEdit = useCallback(
    async (targetId: string) => {
      fetchAbortRef.current?.abort();
      const controller = new AbortController();
      fetchAbortRef.current = controller;
      const seq = ++fetchSeqRef.current;

      setLoadingData(true);
      setLoadError(null);
      setActiveProject(null);
      try {
        const res = await fetch(`/api/projects/${targetId}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (seq !== fetchSeqRef.current) return;
        const data = (await res.json()) as {
          project?: EditPropertyInitialData;
          error?: string;
        };
        if (seq !== fetchSeqRef.current) return;
        if (!res.ok || !data.project) {
          setLoadError(data.error ?? "Gagal memuat data properti.");
          return;
        }
        populateFormFromProject(data.project);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        if (seq !== fetchSeqRef.current) return;
        setLoadError(
          "Tidak dapat terhubung ke server. Periksa sinyal internet Anda lalu coba lagi."
        );
      } finally {
        if (seq === fetchSeqRef.current) {
          setLoadingData(false);
        }
      }
    },
    [populateFormFromProject]
  );

  useEffect(() => {
    if (!open || !projectId) {
      fetchAbortRef.current?.abort();
      return;
    }

    const timer = window.setTimeout(() => {
      if (developers.length === 0) {
        void loadDevelopers();
      }
      if (initialData && initialData.id === projectId) {
        setLoadingData(false);
        populateFormFromProject(initialData);
      } else {
        void fetchProjectForEdit(projectId);
      }
    }, 0);

    return () => {
      window.clearTimeout(timer);
      fetchAbortRef.current?.abort();
    };
  }, [
    open,
    projectId,
    initialData,
    developers.length,
    loadDevelopers,
    populateFormFromProject,
    fetchProjectForEdit,
  ]);

  function handleClose() {
    if (saving || uploadingSiteplan) return;
    fetchAbortRef.current?.abort();
    void editDraftUploads.discardAll();
    onClose();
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

    const prevSiteplan = editSiteplan;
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
      setEditSiteplan(prevSiteplan);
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
    if (!activeProject || loadingData) return;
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
      propertyType: editPropertyType,
      housingType: supportsHousingType(editPropertyType)
        ? editHousingType
        : activeProject.housingType,
      status: editStatus,
      description: editDescription,
      paymentMethods: editPaymentMethods.filter((method) =>
        editAllowedPaymentMethods.includes(method)
      ),
      paymentNotes: editPaymentNotes.trim() || null,
      siteplan: editShowSiteplanSection ? uploadedSiteplan : undefined,
      removeSiteplan: editShowSiteplanSection
        ? editRemoveSiteplan || undefined
        : undefined,
    });
    if (!parsed.success) {
      setEditError(
        parsed.error.issues[0]?.message ?? "Periksa kembali data properti."
      );
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/projects/${activeProject.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setEditError(data.error ?? "Gagal menyimpan pembaruan properti.");
        return;
      }

      editDraftUploads.commit();
      emitRealtimeDataUpdate();
      onClose();
      await onSaved();
    } catch {
      setEditError(
        "Koneksi terputus saat menyimpan. Input Anda tetap terjaga, silakan coba lagi."
      );
    } finally {
      setSaving(false);
    }
  }

  const isStaleProject = Boolean(
    open && projectId && activeProject?.id !== projectId
  );
  const showLoading = loadingData || (isStaleProject && !loadError);

  return (
    <>
      <AccessibleModal
        open={open}
        onClose={handleClose}
        title="Ubah Data Properti"
        maxWidth="540px"
        closeOnBackdropClick={false}
        footer={
          <>
            <button
              type="button"
              disabled={saving || uploadingSiteplan}
              onClick={handleClose}
              className="vk-btn vk-btn--lg"
            >
              Batal
            </button>
            <button
              type="submit"
              form="edit-project-form"
              disabled={
                showLoading ||
                Boolean(loadError) ||
                !activeProject ||
                saving ||
                uploadingSiteplan
              }
              className="vk-btn vk-btn--primary vk-btn--lg"
            >
              {saving ? "Menyimpan..." : "Simpan Perubahan"}
            </button>
          </>
        }
      >
        {showLoading ? (
          <div
            className="flex flex-col items-center justify-center gap-2 py-10 text-center"
            role="status"
          >
            <Loader2 className="h-5 w-5 animate-spin text-[#0F5132] dark:text-[#6EE7B7]" />
            <p className="bento-muted !text-[13px]">Memuat data properti...</p>
          </div>
        ) : loadError ? (
          <div className="flex flex-col items-start gap-3 py-4" role="alert">
            <p className="bento-err">{loadError}</p>
            {projectId ? (
              <button
                type="button"
                onClick={() => void fetchProjectForEdit(projectId)}
                className="vk-btn"
              >
                Muat Ulang
              </button>
            ) : null}
          </div>
        ) : (
          <form
            id="edit-project-form"
            onSubmit={handleSaveEdit}
            className="vk-form-grid"
            noValidate
          >
            <div className="bento-field">
              <label className="bento-label" htmlFor="edit-proj-name">
                Nama Properti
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
              <span className="bento-label">Kategori Properti</span>
              <div
                className="grid grid-cols-3 gap-2"
                role="group"
                aria-label="Kategori properti (terkunci)"
              >
                {PROPERTY_TYPES.map((typeKey) => {
                  const active = editPropertyType === typeKey;
                  return (
                    <button
                      key={typeKey}
                      type="button"
                      disabled
                      className={`vk-btn justify-center ${
                        active
                          ? "vk-btn--primary !opacity-100 pointer-events-none"
                          : "opacity-45 cursor-not-allowed"
                      }`}
                      aria-pressed={active}
                    >
                      {formatPropertyType(typeKey)}
                    </button>
                  );
                })}
              </div>
              <span className="bento-hint">
                Kategori properti terkunci sesuai kategori saat dibuat.
              </span>
            </div>

            <div className="bento-field">
              <label className="bento-label" htmlFor="edit-proj-dev">
                {editFormCopy.developerLabel}
              </label>
              <select
                id="edit-proj-dev"
                className="bento-select"
                value={editDeveloperId}
                onChange={(e) => setEditDeveloperId(e.target.value)}
              >
                <option value="">{editFormCopy.developerEmptyOption}</option>
                {developers.length === 0 &&
                activeProject?.developerId &&
                activeProject.developerName ? (
                  <option value={activeProject.developerId}>
                    {activeProject.developerName}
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

            <div
              className={`grid grid-cols-1 gap-3 ${
                supportsHousingType(editPropertyType) ? "sm:grid-cols-2" : ""
              }`}
            >
              {supportsHousingType(editPropertyType) ? (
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
              ) : null}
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
                  <option value="active">
                    {getActiveStatusLabel(editPropertyType)}
                  </option>
                  <option value="sold_out">
                    {getSoldOutLabel(editPropertyType)}
                  </option>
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
                    Tautan tetap tersimpan, namun saat diklik di halaman publik
                    akan memunculkan pop-up kontak sales dan Agent AI tidak
                    membagikan link maps.
                  </span>
                </span>
              </label>
            </div>

            <div className="bento-field">
              <span className="bento-label">
                {editFormCopy.paymentSectionLabel}
              </span>
              {editAllowedPaymentMethods.length > 0 ? (
                <div
                  className="bento-chips justify-end sm:justify-start"
                  role="group"
                  aria-label="Keterangan metode pembayaran properti"
                >
                  {PAYMENT_METHOD_CHOICES.filter((opt) =>
                    editAllowedPaymentMethods.includes(opt.id)
                  ).map((opt) => {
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
              ) : null}
              <input
                id="edit-proj-pay-notes"
                className="bento-input"
                type="text"
                placeholder={editFormCopy.paymentNotesPlaceholder}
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
                placeholder={editFormCopy.descriptionPlaceholder}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
              />
            </div>

            {editShowSiteplanSection ? (
              <div className="bento-field">
                <span className="bento-label">
                  Gambar Siteplan Kawasan (Opsional)
                </span>
                {editSiteplan ? (
                  <div className="overflow-hidden rounded-xl border border-black/10 bg-black/[0.03] max-h-[170px]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={editSiteplan.previewUrl ?? editSiteplan.url}
                      alt="Pratinjau siteplan properti"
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
                          isDiscardableDraftPublicId(
                            editSiteplan.cloudinaryPublicId
                          )
                        ) {
                          void editDraftUploads.discard(
                            editSiteplan.cloudinaryPublicId
                          );
                        }
                        setEditSiteplan(null);
                        if (activeProject?.siteplanUrl) {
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
            ) : null}

            {editError ? (
              <p className="bento-err" role="alert">
                {editError}
              </p>
            ) : null}
          </form>
        )}
      </AccessibleModal>

      <WatermarkReminderModal {...watermarkReminder.modalProps} />
    </>
  );
}
