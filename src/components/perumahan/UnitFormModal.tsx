"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { Camera, Check, ImagePlus, LayoutGrid, Trash2 } from "lucide-react";
import { CameraCaptureModal } from "@/components/media/CameraCaptureModal";
import {
  useWatermarkReminder,
  WatermarkReminderModal,
} from "@/components/settings/WatermarkReminderModal";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import { ProjectSearchSelect } from "@/components/ui/ProjectSearchSelect";
import {
  discardDraftUploads,
  useDraftUploads,
} from "@/lib/draft-uploads";
import { compressAndUploadPhoto } from "@/lib/image-upload";
import { formatThousandDots, parseThousandDots } from "@/lib/format";
import {
  getDefaultBuildingStatus,
  getUnitFormCopy,
  getUnitSpecRules,
  getUnitTypePlaceholder,
  normalizePropertyType,
  type PropertyType,
  type RentPeriod,
} from "@/lib/property-type";
import type {
  ProjectUnitAssetItem,
  UnitAssetKind,
  UnitMediaItem,
} from "@/lib/unit-assets";
import { OFFLINE_MUTATION_MESSAGE, useOnlineStatus } from "@/lib/use-online-status";
import { emitRealtimeDataUpdate } from "@/lib/use-realtime-sync";
import { unitListingSchema } from "@/lib/validators";
import {
  validateUnitModalForm,
  type UnitModalFieldErrors,
  type UnitModalFieldKey,
} from "@/lib/unit-form-validation";

export interface UnitItem {
  id: string;
  blockName: string | null;
  unitCode?: string | null;
  typeName: string;
  buildingStatus: "siap_huni" | "indent" | "siap_bangun";
  unitsTotal: number;
  unitsAvailable: number;
  unitsBooked?: number;
  price: number | null;
  rentPeriod?: RentPeriod | null;
  landArea?: number | null;
  buildingArea?: number | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
  notes?: string | null;
  photoUrl?: string | null;
  photoFullUrl?: string | null;
  unitPhotos?: UnitMediaItem[];
  floorPlans?: UnitMediaItem[];
}

export interface ProjectOption {
  id: string;
  name: string;
  area: string;
  propertyType?: PropertyType;
}

interface UploadedUnitPhoto {
  cloudinaryPublicId: string;
  url: string;
  width?: number | null;
  height?: number | null;
  isWatermarked?: boolean;
}

export interface UnitFormModalProps {
  open: boolean;
  onClose: () => void;
  mode: "create" | "edit";
  projectId?: string;
  propertyType?: PropertyType;
  projects?: ProjectOption[];
  initialUnit?: UnitItem | null;
  onSaved: (result: {
    unit: UnitItem;
    projectId: string;
    projectStatus?: "active" | "sold_out";
  }) => void;
}

interface UnitFormBodyProps {
  open: boolean;
  mode: "create" | "edit";
  fixedProjectId?: string;
  propertyType?: PropertyType;
  projects?: ProjectOption[];
  initialUnit?: UnitItem | null;
  onClose: () => void;
  onSaved: UnitFormModalProps["onSaved"];
}

function UnitFormBody({
  open,
  mode,
  fixedProjectId,
  propertyType: propPropertyType,
  projects,
  initialUnit,
  onClose,
  onSaved,
}: UnitFormBodyProps) {
  const isOnline = useOnlineStatus();
  const draftUploads = useDraftUploads();
  const watermarkReminder = useWatermarkReminder({
    autoPromptOnOpen: open,
    contextLabel: "Form Unit",
  });
  const cameraFallbackInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedProjectId, setSelectedProjectId] = useState(
    fixedProjectId ?? projects?.[0]?.id ?? ""
  );
  const [blockName, setBlockName] = useState(initialUnit?.blockName ?? "");
  const [unitCode, setUnitCode] = useState(initialUnit?.unitCode ?? "");
  const [typeName, setTypeName] = useState(initialUnit?.typeName ?? "");
  const [buildingStatus, setBuildingStatus] = useState<
    UnitItem["buildingStatus"]
  >(
    () =>
      initialUnit?.buildingStatus ??
      getDefaultBuildingStatus(
        propPropertyType ??
          projects?.find((p) => p.id === (fixedProjectId ?? projects?.[0]?.id))
            ?.propertyType ??
          "perumahan"
      )
  );
  const [unitsTotal, setUnitsTotal] = useState(
    initialUnit ? String(initialUnit.unitsTotal) : "1"
  );
  const [unitsAvailable, setUnitsAvailable] = useState(
    initialUnit ? String(initialUnit.unitsAvailable) : "1"
  );
  const [price, setPrice] = useState(
    formatThousandDots(initialUnit?.price)
  );
  const [rentPeriod, setRentPeriod] = useState<RentPeriod>(
    initialUnit?.rentPeriod === "yearly" ? "yearly" : "monthly"
  );
  const [landArea, setLandArea] = useState(
    initialUnit?.landArea != null ? String(initialUnit.landArea) : ""
  );
  const [buildingArea, setBuildingArea] = useState(
    initialUnit?.buildingArea != null ? String(initialUnit.buildingArea) : ""
  );
  const [bedrooms, setBedrooms] = useState(
    initialUnit?.bedrooms != null ? String(initialUnit.bedrooms) : ""
  );
  const [bathrooms, setBathrooms] = useState(
    initialUnit?.bathrooms != null ? String(initialUnit.bathrooms) : ""
  );
  const [notes, setNotes] = useState(initialUnit?.notes ?? "");

  const isSingleUnitEdit = mode === "edit" && initialUnit?.unitsTotal === 1;
  const activeProjectId = fixedProjectId ?? selectedProjectId;
  const activePropertyType = normalizePropertyType(
    propPropertyType ??
      projects?.find((p) => p.id === activeProjectId)?.propertyType
  );
  const specRules = getUnitSpecRules(activePropertyType);
  const unitCopy = getUnitFormCopy(activePropertyType);

  const [poolPhotos, setPoolPhotos] = useState<ProjectUnitAssetItem[]>([]);
  const [poolFloorPlans, setPoolFloorPlans] = useState<ProjectUnitAssetItem[]>(
    []
  );
  const [poolLoaded, setPoolLoaded] = useState(false);
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<string[]>(() =>
    (initialUnit?.unitPhotos ?? []).map((p) => p.assetId)
  );
  const [selectedFloorPlanIds, setSelectedFloorPlanIds] = useState<string[]>(
    () => (initialUnit?.floorPlans ?? []).map((p) => p.assetId)
  );
  const [poolUploadingKind, setPoolUploadingKind] =
    useState<UnitAssetKind | null>(null);
  const floorPlanInputRef = useRef<HTMLInputElement | null>(null);
  const poolPhotoCameraFallbackRef = useRef<HTMLInputElement | null>(null);
  const poolFloorPlanCameraFallbackRef = useRef<HTMLInputElement | null>(null);

  const [uploadedPhoto, setUploadedPhoto] = useState<UploadedUnitPhoto | null>(
    null
  );
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(
    initialUnit?.photoUrl ?? null
  );
  const photoPreviewBlobUrlRef = useRef<string | null>(null);

  useEffect(() => {
    const nextBlob = photoPreviewUrl?.startsWith("blob:")
      ? photoPreviewUrl
      : null;
    const prevBlob = photoPreviewBlobUrlRef.current;
    if (prevBlob && prevBlob !== nextBlob) {
      URL.revokeObjectURL(prevBlob);
    }
    photoPreviewBlobUrlRef.current = nextBlob;
  }, [photoPreviewUrl]);

  useEffect(() => {
    return () => {
      if (photoPreviewBlobUrlRef.current) {
        URL.revokeObjectURL(photoPreviewBlobUrlRef.current);
        photoPreviewBlobUrlRef.current = null;
      }
    };
  }, []);
  const [photoCleared, setPhotoCleared] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoStatusMsg, setPhotoStatusMsg] = useState<string | null>(null);
  const [cameraTarget, setCameraTarget] = useState<
    "create_unit_photo" | "pool_unit_photo" | "pool_floor_plan" | null
  >(null);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<UnitModalFieldErrors>({});

  function clearFieldError(field: UnitModalFieldKey) {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  const needsProjectPicker = mode === "create" && !fixedProjectId;

  useEffect(() => {
    if (!open || mode !== "edit" || !activeProjectId) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(
          `/api/projects/${activeProjectId}/unit-assets`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          unitPhotos?: ProjectUnitAssetItem[];
          floorPlans?: ProjectUnitAssetItem[];
        };
        if (cancelled) return;
        setPoolPhotos(data.unitPhotos ?? []);
        setPoolFloorPlans(data.floorPlans ?? []);
        setPoolLoaded(true);
      } catch {
        // Pustaka opsional saat offline
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, mode, activeProjectId]);

  async function runUploadPoolFiles(files: File[], kind: UnitAssetKind) {
    if (!activeProjectId || files.length === 0) return;
    if (!isOnline) {
      setFormError(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    setFormError(null);
    setPoolUploadingKind(kind);
    setPhotoStatusMsg(
      `Mengunggah ${files.length} ${kind === "floor_plan" ? "denah" : "foto"} ke pustaka properti...`
    );

    try {
      for (const file of files) {
        const uploaded = await compressAndUploadPhoto({
          file,
          folder: `data-properti/projects/${activeProjectId}/unit-assets`,
          assetCategory: kind === "floor_plan" ? "floor_plan" : "unit_photo",
        });
        const label = file.name.replace(/\.[^/.]+$/, "").trim().slice(0, 80) || null;
        let savedAsset: ProjectUnitAssetItem;
        try {
          const res = await fetch(
            `/api/projects/${activeProjectId}/unit-assets`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                kind,
                label,
                cloudinaryPublicId: uploaded.cloudinaryPublicId,
                url: uploaded.url,
                width: uploaded.width,
                height: uploaded.height,
                isWatermarked: Boolean(uploaded.watermarked),
              }),
            }
          );
          const data = (await res.json()) as {
            asset?: ProjectUnitAssetItem;
            error?: string;
          };
          if (!res.ok || !data.asset) {
            throw new Error(data.error ?? "Gagal menyimpan aset ke pustaka.");
          }
          savedAsset = data.asset;
        } catch (saveErr) {
          void discardDraftUploads([uploaded.cloudinaryPublicId]);
          throw saveErr;
        }
        if (kind === "floor_plan") {
          setPoolFloorPlans((prev) => [savedAsset, ...prev]);
          setSelectedFloorPlanIds((prev) =>
            prev.includes(savedAsset.id) ? prev : [...prev, savedAsset.id]
          );
        } else {
          setPoolPhotos((prev) => [savedAsset, ...prev]);
          setSelectedPhotoIds((prev) =>
            prev.includes(savedAsset.id) ? prev : [...prev, savedAsset.id]
          );
        }
      }
      setPhotoStatusMsg(
        `${kind === "floor_plan" ? "Denah" : "Foto"} berhasil ditambahkan ke pustaka & dipilih.`
      );
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Gagal mengunggah aset unit."
      );
    } finally {
      setPoolUploadingKind(null);
    }
  }

  async function uploadPoolFiles(files: File[], kind: UnitAssetKind) {
    if (!activeProjectId || files.length === 0) return;
    await watermarkReminder.guardPhotoUpload(() =>
      runUploadPoolFiles(files, kind)
    );
  }

  async function runProcessUnitFile(file: File) {
    if (!isOnline) {
      setFormError(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    const prevPublicId = uploadedPhoto?.cloudinaryPublicId;
    const prevPreviewUrl = photoPreviewUrl;
    setFormError(null);
    setUploadingPhoto(true);
    setPhotoStatusMsg("Mengompres foto unit (kualitas HD hingga 2560 px)...");
    const localPreview = URL.createObjectURL(file);
    if (prevPreviewUrl?.startsWith("blob:") && prevPreviewUrl !== localPreview) {
      URL.revokeObjectURL(prevPreviewUrl);
    }
    setPhotoPreviewUrl(localPreview);
    setPhotoCleared(false);

    try {
      const uploaded = await compressAndUploadPhoto({
        file,
        folder: "data-properti/units",
        assetCategory: "unit_photo",
        createPreviewUrl: true,
        onProgress: (info) => setPhotoStatusMsg(info.message),
      });
      draftUploads.replace(prevPublicId, uploaded.cloudinaryPublicId);
      if (uploaded.previewBlobUrl) {
        if (uploaded.previewBlobUrl !== localPreview) {
          URL.revokeObjectURL(localPreview);
        }
        setPhotoPreviewUrl(uploaded.previewBlobUrl);
      }
      setUploadedPhoto({
        cloudinaryPublicId: uploaded.cloudinaryPublicId,
        url: uploaded.url,
        width: uploaded.width,
        height: uploaded.height,
        isWatermarked: Boolean(uploaded.watermarked),
      });
      setPhotoStatusMsg(
        uploaded.watermarked
          ? `Foto unit berwatermark (${uploaded.compressedSizeKb} KB) siap disimpan.`
          : `Foto unit terkompres (${uploaded.compressedSizeKb} KB) siap disimpan.`
      );
    } catch (err) {
      URL.revokeObjectURL(localPreview);
      setUploadedPhoto(null);
      setPhotoPreviewUrl(initialUnit?.photoUrl ?? null);
      setPhotoStatusMsg(null);
      setFormError(
        err instanceof Error
          ? `${err.message} Isian data unit tetap terjaga.`
          : "Gagal mengunggah foto unit. Isian data unit tetap terjaga."
      );
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function processUnitFile(file: File) {
    await watermarkReminder.guardPhotoUpload(() => runProcessUnitFile(file));
  }

  async function handleFileInputChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    await processUnitFile(file);
  }

  function handleClearPhoto() {
    if (uploadedPhoto?.cloudinaryPublicId) {
      void draftUploads.discard(uploadedPhoto.cloudinaryPublicId);
    }
    setUploadedPhoto(null);
    setPhotoPreviewUrl(null);
    setPhotoStatusMsg(null);
    setPhotoCleared(true);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    if (uploadingPhoto || poolUploadingKind) {
      setFormError("Tunggu sebentar, unggahan foto/denah masih berlangsung.");
      return;
    }

    if (!isOnline) {
      setFormError(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    const targetProjectId = fixedProjectId ?? selectedProjectId;
    const requiredErrors = validateUnitModalForm({
      needsProjectPicker,
      isSingleUnitEdit,
      projectId: targetProjectId,
      propertyType: activePropertyType,
      typeName,
      unitsTotal,
      unitsAvailable,
      buildingArea,
      landArea,
      bedrooms,
      bathrooms,
    });
    if (Object.keys(requiredErrors).length > 0) {
      setFieldErrors(requiredErrors);
      setFormError("Lengkapi inputan wajib yang ditandai merah terlebih dahulu.");
      return;
    }
    setFieldErrors({});

    const parsed = unitListingSchema.safeParse({
      blockName: blockName.trim() || null,
      unitCode: unitCode.trim() || null,
      typeName,
      buildingStatus: specRules.showBuildingStatus
        ? buildingStatus
        : "siap_bangun",
      unitsTotal: isSingleUnitEdit ? 1 : unitsTotal,
      unitsAvailable: isSingleUnitEdit
        ? (initialUnit?.unitsAvailable ?? 1)
        : unitsAvailable,
      price: parseThousandDots(price),
      rentPeriod: specRules.showRentPeriod ? rentPeriod : null,
      landArea: specRules.showLandArea ? landArea.trim() || null : null,
      buildingArea: specRules.showBuildingArea
        ? buildingArea.trim() || null
        : null,
      bedrooms: specRules.showBedrooms ? bedrooms.trim() || null : null,
      bathrooms: specRules.showBathrooms ? bathrooms.trim() || null : null,
      notes: notes.trim() ? notes : null,
      photo: uploadedPhoto ?? undefined,
    });

    if (!parsed.success) {
      setFormError(
        parsed.error.issues[0]?.message ?? "Periksa kembali isian unit."
      );
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "create") {
        const res = await fetch(`/api/projects/${targetProjectId}/units`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            blockName: parsed.data.blockName ?? null,
            unitCode: parsed.data.unitCode ?? null,
            typeName: parsed.data.typeName,
            buildingStatus: parsed.data.buildingStatus,
            unitsTotal: parsed.data.unitsTotal,
            unitsAvailable: parsed.data.unitsAvailable,
            price: parsed.data.price ?? null,
            rentPeriod: parsed.data.rentPeriod ?? null,
            landArea: parsed.data.landArea ?? null,
            buildingArea: parsed.data.buildingArea ?? null,
            bedrooms: parsed.data.bedrooms ?? null,
            bathrooms: parsed.data.bathrooms ?? null,
            notes: parsed.data.notes ?? null,
            photo: uploadedPhoto ?? undefined,
          }),
        });
        const data = (await res.json()) as {
          unit?: UnitItem;
          projectStatus?: "active" | "sold_out";
          error?: string;
        };
        if (!res.ok || !data.unit) {
          setFormError(data.error ?? "Gagal menambah unit baru.");
          return;
        }
        draftUploads.commit();
        emitRealtimeDataUpdate();
        onSaved({
          unit: data.unit,
          projectId: targetProjectId,
          projectStatus: data.projectStatus,
        });
        onClose();
        return;
      }

      if (!initialUnit) {
        setFormError("Data unit tidak ditemukan.");
        return;
      }

      const patchPayload: Record<string, unknown> = {
        blockName: parsed.data.blockName ?? null,
        unitCode: parsed.data.unitCode ?? null,
        typeName: parsed.data.typeName,
        buildingStatus: parsed.data.buildingStatus,
        unitsTotal: parsed.data.unitsTotal,
        unitsAvailable: parsed.data.unitsAvailable,
        price: parsed.data.price ?? null,
        rentPeriod: parsed.data.rentPeriod ?? null,
        landArea: parsed.data.landArea ?? null,
        buildingArea: parsed.data.buildingArea ?? null,
        bedrooms: parsed.data.bedrooms ?? null,
        bathrooms: parsed.data.bathrooms ?? null,
        notes: parsed.data.notes ?? null,
      };
      if (poolLoaded || selectedPhotoIds.length > 0 || selectedFloorPlanIds.length > 0) {
        patchPayload.photoAssetIds = selectedPhotoIds;
        patchPayload.floorPlanAssetIds = selectedFloorPlanIds;
      }
      if (uploadedPhoto) {
        patchPayload.photo = uploadedPhoto;
      } else if (photoCleared) {
        patchPayload.photo = null;
      }

      const res = await fetch(`/api/units/${initialUnit.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patchPayload),
      });
      const data = (await res.json()) as {
        unit?: UnitItem;
        projectStatus?: "active" | "sold_out";
        error?: string;
      };
      if (!res.ok || !data.unit) {
        setFormError(data.error ?? "Gagal memperbarui data unit.");
        return;
      }

      draftUploads.commit();
      emitRealtimeDataUpdate();
      onSaved({
        unit: data.unit,
        projectId: targetProjectId,
        projectStatus: data.projectStatus,
      });
      onClose();
    } catch {
      setFormError(
        "Koneksi terputus saat menyimpan data unit. Isian Anda tetap aman, coba lagi."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <AccessibleModal
        open={open}
        onClose={() => {
          if (!submitting && !uploadingPhoto && !poolUploadingKind) {
            onClose();
          }
        }}
        title={mode === "create" ? "Tambah Unit Properti" : "Ubah Data Unit Properti"}
        maxWidth="540px"
        closeOnBackdropClick={false}
        footer={
          <>
            <button
              type="button"
              className="vk-btn vk-btn--lg"
              disabled={submitting || uploadingPhoto || Boolean(poolUploadingKind)}
              onClick={onClose}
            >
              Batal
            </button>
            <button
              type="submit"
              form="unit-form-modal-form"
              className="vk-btn vk-btn--primary vk-btn--lg"
              disabled={submitting || uploadingPhoto || Boolean(poolUploadingKind)}
            >
              {submitting
                ? "Menyimpan..."
                : mode === "create"
                  ? "Simpan Unit"
                  : "Simpan Perubahan"}
            </button>
          </>
        }
      >
        <form
          id="unit-form-modal-form"
          onSubmit={handleSubmit}
          className="vk-form-grid"
          noValidate
        >
        {needsProjectPicker ? (
          <div className="bento-field">
            <label className="bento-label" htmlFor="uf-project">
              Pilih Properti *
            </label>
            <ProjectSearchSelect
              id="uf-project"
              projects={projects ?? []}
              value={selectedProjectId}
              invalid={Boolean(fieldErrors.projectId)}
              onChange={(nextId) => {
                setSelectedProjectId(nextId);
                setFieldErrors({});
                const nextProj = projects?.find((p) => p.id === nextId);
                setBuildingStatus(
                  getDefaultBuildingStatus(nextProj?.propertyType ?? "perumahan")
                );
              }}
              placeholder="Pilih atau cari properti..."
              emptyLabel="Belum ada properti"
            />
            {fieldErrors.projectId ? (
              <span className="bento-err" role="alert">
                {fieldErrors.projectId}
              </span>
            ) : null}
          </div>
        ) : null}

        {unitCopy.modeBanner ? (
          <div className="bento-banner bento-banner--info" role="status">
            <span>{unitCopy.modeBanner}</span>
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="bento-field">
            <label className="bento-label" htmlFor="uf-blok">
              {unitCopy.blockLabel}
            </label>
            <input
              id="uf-blok"
              className="bento-input"
              type="text"
              placeholder={unitCopy.blockPlaceholder}
              value={blockName}
              onChange={(e) => setBlockName(e.target.value)}
            />
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="uf-kode">
              {unitCopy.unitCodeLabel}
            </label>
            <input
              id="uf-kode"
              className="bento-input"
              type="text"
              placeholder={unitCopy.unitCodePlaceholder}
              value={unitCode}
              onChange={(e) => setUnitCode(e.target.value)}
            />
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="uf-tipe">
              {unitCopy.typeNameLabel}
            </label>
            <input
              id="uf-tipe"
              className={`bento-input ${
                fieldErrors.typeName ? "!border-[#B91C1C]" : ""
              }`}
              aria-invalid={Boolean(fieldErrors.typeName)}
              type="text"
              placeholder={`Contoh: ${getUnitTypePlaceholder(activePropertyType)}`}
              value={typeName}
              onChange={(e) => {
                setTypeName(e.target.value);
                clearFieldError("typeName");
              }}
              required
            />
            {fieldErrors.typeName ? (
              <span className="bento-err" role="alert">
                {fieldErrors.typeName}
              </span>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {specRules.showBuildingStatus ? (
            <div className="bento-field">
              <label className="bento-label" htmlFor="uf-status">
                Kondisi Bangunan
              </label>
              <select
                id="uf-status"
                className="bento-select"
                value={buildingStatus}
                onChange={(e) =>
                  setBuildingStatus(
                    e.target.value as UnitItem["buildingStatus"]
                  )
                }
              >
                <option value="siap_huni">Siap Huni</option>
                <option value="indent">Indent</option>
                <option value="siap_bangun">Siap Bangun</option>
              </select>
            </div>
          ) : (
            <div className="bento-field">
              <span className="bento-label">Status Unit</span>
              <div className="flex min-h-[44px] lg:min-h-[34px] items-center rounded-[10px] lg:rounded-[8px] border border-[#C3DFCE] bg-[#EAF4EE] px-3 text-[13px] font-semibold text-[#144A35] dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200">
                Tanah Kavling
              </div>
            </div>
          )}

          <div className="bento-field">
            <label className="bento-label" htmlFor="uf-harga">
              {unitCopy.priceLabel}
            </label>
            <input
              id="uf-harga"
              className="bento-input bento-num"
              type="text"
              inputMode="numeric"
              placeholder={unitCopy.pricePlaceholder}
              value={price}
              onChange={(e) => setPrice(formatThousandDots(e.target.value))}
            />
          </div>
        </div>

        {specRules.showRentPeriod ? (
          <div className="bento-field">
            <span className="bento-label">Periode Sewa Kontrakan</span>
            <div
              className="grid grid-cols-2 gap-2"
              role="group"
              aria-label="Pilih periode sewa"
            >
              <button
                type="button"
                className={`vk-btn ${
                  rentPeriod === "monthly" ? "vk-btn--primary" : ""
                }`}
                aria-pressed={rentPeriod === "monthly"}
                onClick={() => setRentPeriod("monthly")}
              >
                Per Bulan (/bulan)
              </button>
              <button
                type="button"
                className={`vk-btn ${
                  rentPeriod === "yearly" ? "vk-btn--primary" : ""
                }`}
                aria-pressed={rentPeriod === "yearly"}
                onClick={() => setRentPeriod("yearly")}
              >
                Per Tahun (/tahun)
              </button>
            </div>
          </div>
        ) : null}

        {!isSingleUnitEdit ? (
          <div className="grid grid-cols-2 gap-3">
            <div className="bento-field">
              <label className="bento-label" htmlFor="uf-total">
                Jumlah Total Unit *
              </label>
              <input
                id="uf-total"
                className={`bento-input bento-num ${
                  fieldErrors.unitsTotal ? "!border-[#B91C1C]" : ""
                }`}
                aria-invalid={Boolean(fieldErrors.unitsTotal)}
                type="number"
                min={0}
                value={unitsTotal}
                onChange={(e) => {
                  setUnitsTotal(e.target.value);
                  clearFieldError("unitsTotal");
                }}
                required
              />
              {fieldErrors.unitsTotal ? (
                <span className="bento-err" role="alert">
                  {fieldErrors.unitsTotal}
                </span>
              ) : null}
            </div>
            <div className="bento-field">
              <label className="bento-label" htmlFor="uf-stok">
                Stok Tersedia *
              </label>
              <input
                id="uf-stok"
                className={`bento-input bento-num ${
                  fieldErrors.unitsAvailable ? "!border-[#B91C1C]" : ""
                }`}
                aria-invalid={Boolean(fieldErrors.unitsAvailable)}
                type="number"
                min={0}
                value={unitsAvailable}
                onChange={(e) => {
                  setUnitsAvailable(e.target.value);
                  clearFieldError("unitsAvailable");
                }}
                required
              />
              {fieldErrors.unitsAvailable ? (
                <span className="bento-err" role="alert">
                  {fieldErrors.unitsAvailable}
                </span>
              ) : null}
            </div>
          </div>
        ) : null}

        <div
          className={`grid gap-3 items-start ${
            specRules.showBuildingArea ||
            specRules.showBedrooms ||
            specRules.showBathrooms
              ? "grid-cols-2"
              : "grid-cols-1"
          }`}
        >
          {specRules.showBuildingArea ? (
            <div
              className={`bento-field ${
                activePropertyType === "kontrakan" ? "order-3" : "order-1"
              }`}
            >
              <label className="bento-label" htmlFor="uf-building-area">
                Luas Bangunan (m²){specRules.requireBuildingArea ? " *" : " (Opsional)"}
              </label>
              <input
                id="uf-building-area"
                className={`bento-input bento-num ${
                  fieldErrors.buildingArea ? "!border-[#B91C1C]" : ""
                }`}
                aria-invalid={Boolean(fieldErrors.buildingArea)}
                type="number"
                inputMode="numeric"
                min={1}
                max={100000}
                placeholder="Mis. 36"
                value={buildingArea}
                onChange={(e) => {
                  setBuildingArea(e.target.value);
                  clearFieldError("buildingArea");
                }}
              />
              {fieldErrors.buildingArea ? (
                <span className="bento-err" role="alert">
                  {fieldErrors.buildingArea}
                </span>
              ) : null}
            </div>
          ) : null}
          {specRules.showLandArea ? (
            <div
              className={`bento-field ${
                activePropertyType === "kontrakan" ? "order-4" : "order-2"
              }`}
            >
              <label className="bento-label" htmlFor="uf-land-area">
                Luas Tanah (m²){specRules.requireLandArea ? " *" : " (Opsional)"}
              </label>
              <input
                id="uf-land-area"
                className={`bento-input bento-num ${
                  fieldErrors.landArea ? "!border-[#B91C1C]" : ""
                }`}
                aria-invalid={Boolean(fieldErrors.landArea)}
                type="number"
                inputMode="numeric"
                min={1}
                max={100000}
                placeholder={activePropertyType === "kavling" ? "Mis. 100" : "Mis. 60"}
                value={landArea}
                onChange={(e) => {
                  setLandArea(e.target.value);
                  clearFieldError("landArea");
                }}
              />
              {fieldErrors.landArea ? (
                <span className="bento-err" role="alert">
                  {fieldErrors.landArea}
                </span>
              ) : null}
            </div>
          ) : null}
          {specRules.showBedrooms ? (
            <div
              className={`bento-field ${
                activePropertyType === "kontrakan" ? "order-1" : "order-3"
              }`}
            >
              <label className="bento-label" htmlFor="uf-bedrooms">
                Kamar Tidur{specRules.requireBedrooms ? " *" : " (Opsional)"}
              </label>
              <input
                id="uf-bedrooms"
                className={`bento-input bento-num ${
                  fieldErrors.bedrooms ? "!border-[#B91C1C]" : ""
                }`}
                aria-invalid={Boolean(fieldErrors.bedrooms)}
                type="number"
                inputMode="numeric"
                min={0}
                max={99}
                placeholder="Mis. 2"
                value={bedrooms}
                onChange={(e) => {
                  setBedrooms(e.target.value);
                  clearFieldError("bedrooms");
                }}
              />
              {fieldErrors.bedrooms ? (
                <span className="bento-err" role="alert">
                  {fieldErrors.bedrooms}
                </span>
              ) : null}
            </div>
          ) : null}
          {specRules.showBathrooms ? (
            <div
              className={`bento-field ${
                activePropertyType === "kontrakan" ? "order-2" : "order-4"
              }`}
            >
              <label className="bento-label" htmlFor="uf-bathrooms">
                Kamar Mandi{specRules.requireBathrooms ? " *" : " (Opsional)"}
              </label>
              <input
                id="uf-bathrooms"
                className={`bento-input bento-num ${
                  fieldErrors.bathrooms ? "!border-[#B91C1C]" : ""
                }`}
                aria-invalid={Boolean(fieldErrors.bathrooms)}
                type="number"
                inputMode="numeric"
                min={0}
                max={99}
                placeholder="Mis. 1"
                value={bathrooms}
                onChange={(e) => {
                  setBathrooms(e.target.value);
                  clearFieldError("bathrooms");
                }}
              />
              {fieldErrors.bathrooms ? (
                <span className="bento-err" role="alert">
                  {fieldErrors.bathrooms}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="bento-field">
          <label className="bento-label" htmlFor="uf-notes">
            Catatan Unit (Opsional)
          </label>
          <textarea
            id="uf-notes"
            rows={3}
            className="bento-textarea"
            placeholder={unitCopy.notesPlaceholder}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        {mode === "edit" ? (
          <div className="flex flex-col gap-3 pt-2 border-t border-[var(--vk-color-border)]">
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="bento-label">
                  Foto Unit dari Pustaka ({selectedPhotoIds.length} dipilih)
                </span>
                <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                  <button
                    type="button"
                    disabled={Boolean(poolUploadingKind) || !activeProjectId}
                    onClick={() => setCameraTarget("pool_unit_photo")}
                    className="vk-btn dp-catalog-btn"
                  >
                    <Camera size={13} aria-hidden="true" />
                    <span>Kamera</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(poolUploadingKind)}
                    onClick={() => galleryInputRef.current?.click()}
                    className="vk-btn dp-catalog-btn"
                  >
                    <ImagePlus size={13} aria-hidden="true" />
                    <span>
                      {poolUploadingKind === "unit_photo"
                        ? "Mengunggah..."
                        : "Tambah Foto"}
                    </span>
                  </button>
                </div>
              </div>
              {poolPhotos.length === 0 ? (
                <p className="bento-hint" style={{ margin: 0 }}>
                  Belum ada foto pada pustaka properti ini.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {poolPhotos.map((asset) => {
                    const orderIdx = selectedPhotoIds.indexOf(asset.id);
                    const selected = orderIdx !== -1;
                    return (
                      <button
                        key={asset.id}
                        type="button"
                        onClick={() =>
                          setSelectedPhotoIds((prev) =>
                            prev.includes(asset.id)
                              ? prev.filter((id) => id !== asset.id)
                              : [...prev, asset.id]
                          )
                        }
                        className={`relative w-16 h-12 rounded-lg overflow-hidden border-2 p-0 cursor-pointer ${
                          selected
                            ? "border-[#134E3A] ring-2 ring-[#134E3A]/30"
                            : "border-[var(--vk-color-border)] opacity-75"
                        }`}
                        aria-pressed={selected}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={asset.thumbnailUrl}
                          alt={asset.label ?? "Foto unit"}
                          className="w-full h-full object-cover"
                        />
                        {selected ? (
                          <span className="absolute top-0.5 left-0.5 rounded bg-[#134E3A] text-white text-[10px] font-bold px-1 leading-tight">
                            #{orderIdx + 1}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              )}
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                multiple
                disabled={Boolean(poolUploadingKind)}
                onChange={(e) => {
                  const files = e.target.files ? Array.from(e.target.files) : [];
                  e.target.value = "";
                  if (files.length > 0) void uploadPoolFiles(files, "unit_photo");
                }}
                className="sr-only"
                aria-hidden="true"
                tabIndex={-1}
              />
              <input
                ref={poolPhotoCameraFallbackRef}
                type="file"
                accept="image/*"
                capture="environment"
                disabled={Boolean(poolUploadingKind)}
                onChange={(e) => {
                  const files = e.target.files ? Array.from(e.target.files) : [];
                  e.target.value = "";
                  if (files.length > 0) void uploadPoolFiles(files, "unit_photo");
                }}
                className="sr-only"
                aria-hidden="true"
                tabIndex={-1}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="bento-label">
                  Denah dari Pustaka ({selectedFloorPlanIds.length} dipilih)
                </span>
                <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                  <button
                    type="button"
                    disabled={Boolean(poolUploadingKind) || !activeProjectId}
                    onClick={() => setCameraTarget("pool_floor_plan")}
                    className="vk-btn dp-catalog-btn"
                  >
                    <Camera size={13} aria-hidden="true" />
                    <span>Kamera</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(poolUploadingKind)}
                    onClick={() => floorPlanInputRef.current?.click()}
                    className="vk-btn dp-catalog-btn"
                  >
                    <LayoutGrid size={13} aria-hidden="true" />
                    <span>
                      {poolUploadingKind === "floor_plan"
                        ? "Mengunggah..."
                        : "Tambah Denah"}
                    </span>
                  </button>
                </div>
              </div>
              {poolFloorPlans.length === 0 ? (
                <p className="bento-hint" style={{ margin: 0 }}>
                  Belum ada denah pada pustaka properti ini.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {poolFloorPlans.map((asset) => {
                    const selected = selectedFloorPlanIds.includes(asset.id);
                    return (
                      <button
                        key={asset.id}
                        type="button"
                        onClick={() =>
                          setSelectedFloorPlanIds((prev) =>
                            prev.includes(asset.id)
                              ? prev.filter((id) => id !== asset.id)
                              : [...prev, asset.id]
                          )
                        }
                        className={`relative w-16 h-12 rounded-lg overflow-hidden border-2 p-0 cursor-pointer ${
                          selected
                            ? "border-[#134E3A] ring-2 ring-[#134E3A]/30"
                            : "border-[var(--vk-color-border)] opacity-75"
                        }`}
                        aria-pressed={selected}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={asset.thumbnailUrl}
                          alt={asset.label ?? "Denah"}
                          className="w-full h-full object-cover"
                        />
                        {selected ? (
                          <span className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-[#134E3A] text-white flex items-center justify-center">
                            <Check size={10} aria-hidden="true" />
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              )}
              <input
                ref={floorPlanInputRef}
                type="file"
                accept="image/*"
                multiple
                disabled={Boolean(poolUploadingKind)}
                onChange={(e) => {
                  const files = e.target.files ? Array.from(e.target.files) : [];
                  e.target.value = "";
                  if (files.length > 0) void uploadPoolFiles(files, "floor_plan");
                }}
                className="sr-only"
                aria-hidden="true"
                tabIndex={-1}
              />
              <input
                ref={poolFloorPlanCameraFallbackRef}
                type="file"
                accept="image/*"
                capture="environment"
                disabled={Boolean(poolUploadingKind)}
                onChange={(e) => {
                  const files = e.target.files ? Array.from(e.target.files) : [];
                  e.target.value = "";
                  if (files.length > 0) void uploadPoolFiles(files, "floor_plan");
                }}
                className="sr-only"
                aria-hidden="true"
                tabIndex={-1}
              />
            </div>

            {photoStatusMsg ? (
              <p className="bento-hint" role="status">
                {photoStatusMsg}
              </p>
            ) : null}
          </div>
        ) : (
          <div className="bento-field">
            <span className="bento-label">Foto Tipe Unit (Opsional)</span>
            {photoPreviewUrl ? (
              <div className="flex flex-col gap-2">
                <div
                  className="bento-media"
                  style={{ aspectRatio: "4 / 3", maxHeight: 190 }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photoPreviewUrl}
                    alt="Pratinjau foto unit"
                    width={480}
                    height={360}
                  />
                </div>
                <div>
                  <button
                    type="button"
                    className="vk-btn vk-btn--ghost"
                    onClick={handleClearPhoto}
                    disabled={uploadingPhoto}
                    style={{ color: "var(--vk-color-danger-text)" }}
                  >
                    <Trash2 aria-hidden="true" />
                    <span>Hapus Foto Unit</span>
                  </button>
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="vk-btn vk-btn--lg"
                disabled={uploadingPhoto}
                onClick={() => setCameraTarget("create_unit_photo")}
              >
                <Camera aria-hidden="true" />
                <span>{uploadingPhoto ? "Mengunggah..." : "Kamera"}</span>
              </button>
              <button
                type="button"
                className="vk-btn vk-btn--lg"
                disabled={uploadingPhoto}
                onClick={() => galleryInputRef.current?.click()}
              >
                <ImagePlus aria-hidden="true" />
                <span>Galeri</span>
              </button>
            </div>

            <input
              ref={cameraFallbackInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              disabled={uploadingPhoto}
              onChange={handleFileInputChange}
              className="sr-only"
              aria-hidden="true"
              tabIndex={-1}
            />
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              disabled={uploadingPhoto}
              onChange={handleFileInputChange}
              className="sr-only"
              aria-hidden="true"
              tabIndex={-1}
            />

            {photoStatusMsg ? (
              <p className="bento-hint" role="status">
                {photoStatusMsg}
              </p>
            ) : (
              <span className="bento-hint">
                Otomatis dioptimalkan di browser (kualitas HD hingga 2560 px)
                sebelum diunggah ke Cloudinary.
              </span>
            )}
          </div>
        )}

        {formError ? (
          <div
            className="bento-banner bento-banner--err"
            data-state="error"
            role="alert"
          >
            <span>{formError}</span>
          </div>
        ) : null}
      </form>
      </AccessibleModal>

      <CameraCaptureModal
        open={Boolean(cameraTarget)}
        onClose={() => setCameraTarget(null)}
        onCapture={(file) => {
          const target = cameraTarget;
          setCameraTarget(null);
          if (target === "pool_unit_photo") {
            void uploadPoolFiles([file], "unit_photo");
          } else if (target === "pool_floor_plan") {
            void uploadPoolFiles([file], "floor_plan");
          } else {
            void processUnitFile(file);
          }
        }}
        onFallbackFilePicker={() => {
          const target = cameraTarget;
          setCameraTarget(null);
          if (target === "pool_unit_photo") {
            poolPhotoCameraFallbackRef.current?.click();
          } else if (target === "pool_floor_plan") {
            poolFloorPlanCameraFallbackRef.current?.click();
          } else {
            cameraFallbackInputRef.current?.click();
          }
        }}
        title={
          cameraTarget === "pool_floor_plan"
            ? "Ambil Foto Denah"
            : cameraTarget === "pool_unit_photo"
              ? "Ambil Foto Unit"
              : "Ambil Foto Tipe Unit"
        }
      />

      <WatermarkReminderModal {...watermarkReminder.modalProps} />
    </>
  );
}

export function UnitFormModal({
  open,
  onClose,
  mode,
  projectId,
  propertyType,
  projects,
  initialUnit,
  onSaved,
}: UnitFormModalProps) {
  const formKey = `${mode}-${projectId ?? "picker"}-${initialUnit?.id ?? "new"}-${open ? "open" : "closed"}`;

  return (
    <UnitFormBody
      key={formKey}
      open={open}
      mode={mode}
      fixedProjectId={projectId}
      propertyType={propertyType}
      projects={projects}
      initialUnit={initialUnit}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}
