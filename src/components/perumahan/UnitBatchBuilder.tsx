"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  ImagePlus,
  LayoutGrid,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { CameraCaptureModal } from "@/components/media/CameraCaptureModal";
import { ScrollReveal } from "@/components/motion";
import { UnitMediaLightbox } from "@/components/perumahan/UnitMediaLightbox";
import { ProjectSearchSelect } from "@/components/ui/ProjectSearchSelect";
import {
  useWatermarkReminder,
  WatermarkReminderModal,
} from "@/components/settings/WatermarkReminderModal";
import { discardDraftUploads } from "@/lib/draft-uploads";
import { formatThousandDots, parseThousandDots } from "@/lib/format";
import {
  formatPropertyType,
  getDefaultBuildingStatus,
  getUnitFormCopy,
  getUnitSpecRules,
  getUnitTypePlaceholder,
  normalizePropertyType,
  type PropertyType,
  type RentPeriod,
} from "@/lib/property-type";
import { compressAndUploadPhoto } from "@/lib/image-upload";
import { emitRealtimeDataUpdate } from "@/lib/use-realtime-sync";
import {
  validateUnitBatchForm,
  type UnitBatchRowFieldErrors,
  type UnitBatchRowFieldKey,
} from "@/lib/unit-form-validation";
import {
  findLastUnitCode,
  normalizeBlockKey,
  suggestNextAvailableUnitCode,
  validateBatchUnitCodes,
  type ProjectUnitAssetItem,
  type UnitAssetKind,
  type UnitMediaItem,
} from "@/lib/unit-assets";
import { OFFLINE_MUTATION_MESSAGE, useOnlineStatus } from "@/lib/use-online-status";

export interface BatchProjectOption {
  id: string;
  name: string;
  area: string;
  propertyType?: PropertyType;
}

interface DraftUnitRow {
  localId: string;
  unitCode: string;
  unitCodeAutoFilled?: boolean;
  typeName: string;
  buildingStatus: "siap_huni" | "indent" | "siap_bangun";
  priceInput: string;
  rentPeriod: RentPeriod;
  landAreaInput: string;
  buildingAreaInput: string;
  bedroomsInput: string;
  bathroomsInput: string;
  notes: string;
  photoAssetIds: string[];
  floorPlanAssetIds: string[];
}

export interface UnitBatchBuilderProps {
  fixedProject?: BatchProjectOption;
  projects?: BatchProjectOption[];
  backHref: string;
  returnHrefOnSaved?: (projectId: string) => string;
}

let rowCounter = 1;
function createEmptyRow(
  defaultBuildingStatus: DraftUnitRow["buildingStatus"] = "siap_bangun"
): DraftUnitRow {
  rowCounter += 1;
  return {
    localId: `draft-${Date.now()}-${rowCounter}`,
    unitCode: "",
    typeName: "",
    buildingStatus: defaultBuildingStatus,
    priceInput: "",
    rentPeriod: "monthly",
    landAreaInput: "",
    buildingAreaInput: "",
    bedroomsInput: "",
    bathroomsInput: "",
    notes: "",
    photoAssetIds: [],
    floorPlanAssetIds: [],
  };
}

export function UnitBatchBuilder({
  fixedProject,
  projects = [],
  backHref,
  returnHrefOnSaved,
}: UnitBatchBuilderProps) {
  const router = useRouter();
  const isOnline = useOnlineStatus();
  const watermarkReminder = useWatermarkReminder({
    autoPromptOnOpen: true,
    contextLabel: "Tambah Unit",
  });

  const [selectedProjectId, setSelectedProjectId] = useState(
    fixedProject?.id ?? projects[0]?.id ?? ""
  );
  const activeProject = useMemo(() => {
    if (fixedProject) return fixedProject;
    return projects.find((p) => p.id === selectedProjectId) ?? null;
  }, [fixedProject, projects, selectedProjectId]);
  const activePropertyType = normalizePropertyType(activeProject?.propertyType);
  const specRules = getUnitSpecRules(activePropertyType);
  const unitCopy = getUnitFormCopy(activePropertyType);
  const defaultBuildingStatus = getDefaultBuildingStatus(activePropertyType);

  const [loadingAssets, setLoadingAssets] = useState(false);
  const [assetsError, setAssetsError] = useState<string | null>(null);
  const [existingBlocks, setExistingBlocks] = useState<string[]>([]);
  const [existingUnitCodesByBlock, setExistingUnitCodesByBlock] = useState<
    Record<string, string[]>
  >({});
  const [unitPhotos, setUnitPhotos] = useState<ProjectUnitAssetItem[]>([]);
  const [floorPlans, setFloorPlans] = useState<ProjectUnitAssetItem[]>([]);

  const [sessionBlock, setSessionBlock] = useState("");
  const [allowExistingBlock, setAllowExistingBlock] = useState(false);
  const [rows, setRows] = useState<DraftUnitRow[]>(() => [
    createEmptyRow(
      getDefaultBuildingStatus(
        fixedProject?.propertyType ?? projects[0]?.propertyType ?? "perumahan"
      )
    ),
  ]);

  const [uploadingKind, setUploadingKind] = useState<UnitAssetKind | null>(null);
  const [uploadStatusMsg, setUploadStatusMsg] = useState<string | null>(null);
  const [deletingAssetId, setDeletingAssetId] = useState<string | null>(null);
  const [cameraOpenKind, setCameraOpenKind] = useState<UnitAssetKind | null>(
    null
  );

  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [projectError, setProjectError] = useState<string | null>(null);
  const [rowFieldErrors, setRowFieldErrors] = useState<
    Record<number, UnitBatchRowFieldErrors>
  >({});
  const [serverUnitCodeErrors, setServerUnitCodeErrors] = useState<
    Record<string, string>
  >({});
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [previewLightbox, setPreviewLightbox] = useState<{
    tab: UnitAssetKind;
    index: number;
  } | null>(null);

  const photoFileInputRef = useRef<HTMLInputElement | null>(null);
  const floorPlanFileInputRef = useRef<HTMLInputElement | null>(null);
  const photoCameraFallbackInputRef = useRef<HTMLInputElement | null>(null);
  const floorPlanCameraFallbackInputRef = useRef<HTMLInputElement | null>(null);

  const assetsAbortRef = useRef<AbortController | null>(null);
  const assetsSeqRef = useRef(0);

  const loadProjectAssets = useCallback(async (projectId: string) => {
    if (!projectId) return;
    assetsAbortRef.current?.abort();
    const controller = new AbortController();
    assetsAbortRef.current = controller;
    const seq = ++assetsSeqRef.current;

    setLoadingAssets(true);
    setAssetsError(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/unit-assets`, {
        cache: "no-store",
        signal: controller.signal,
      });
      const data = (await res.json()) as {
        existingBlocks?: string[];
        existingUnitCodesByBlock?: Record<string, string[]>;
        unitPhotos?: ProjectUnitAssetItem[];
        floorPlans?: ProjectUnitAssetItem[];
        error?: string;
      };
      if (seq !== assetsSeqRef.current) return;
      if (!res.ok) {
        setAssetsError(
          data.error ?? "Gagal memuat pustaka foto & denah properti ini."
        );
        return;
      }
      setExistingBlocks(data.existingBlocks ?? []);
      setExistingUnitCodesByBlock(data.existingUnitCodesByBlock ?? {});
      setUnitPhotos(data.unitPhotos ?? []);
      setFloorPlans(data.floorPlans ?? []);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      if (seq !== assetsSeqRef.current) return;
      setAssetsError(
        "Tidak dapat terhubung ke server untuk memuat pustaka aset properti."
      );
    } finally {
      if (seq === assetsSeqRef.current) {
        setLoadingAssets(false);
      }
    }
  }, []);

  useEffect(() => {
    return () => {
      assetsAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!activeProject?.id) return;
    const timer = window.setTimeout(() => {
      void loadProjectAssets(activeProject.id);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [activeProject?.id, loadProjectAssets]);

  function handleProjectChange(nextId: string) {
    const nextProject = projects.find((p) => p.id === nextId);
    const nextDefaultStatus = getDefaultBuildingStatus(
      nextProject?.propertyType ?? "perumahan"
    );
    setSelectedProjectId(nextId);
    setExistingBlocks([]);
    setExistingUnitCodesByBlock({});
    setUnitPhotos([]);
    setFloorPlans([]);
    setSessionBlock("");
    setAllowExistingBlock(false);
    setRows([createEmptyRow(nextDefaultStatus)]);
    setProjectError(null);
    setRowFieldErrors({});
    setServerUnitCodeErrors({});
    setSubmitError(null);
    setSuccessMsg(null);
    setUploadStatusMsg(null);
  }

  function clearAutoFilledUnitCodes() {
    setRows((prev) => {
      if (!prev.some((row) => row.unitCodeAutoFilled)) return prev;
      return prev.map((row) =>
        row.unitCodeAutoFilled
          ? { ...row, unitCode: "", unitCodeAutoFilled: false }
          : row
      );
    });
  }

  function handleSessionBlockChange(nextBlock: string) {
    setSessionBlock(nextBlock);
    setAllowExistingBlock(false);
    setServerUnitCodeErrors({});
    clearAutoFilledUnitCodes();
  }

  const sessionBlockDuplicate = useMemo(() => {
    const key = normalizeBlockKey(sessionBlock);
    if (!key) return null;
    const found = existingBlocks.find((b) => normalizeBlockKey(b) === key);
    if (!found) return null;
    const existingLabel = found.trim().replace(/\s+/g, " ");
    return {
      existingLabel,
      message: `Nama blok "${existingLabel}" sudah tersedia di properti ini.`,
    };
  }, [sessionBlock, existingBlocks]);

  const isBlockedByDuplicate = Boolean(
    sessionBlockDuplicate && !allowExistingBlock
  );

  const activeBlockName =
    sessionBlockDuplicate && allowExistingBlock
      ? sessionBlockDuplicate.existingLabel
      : sessionBlock.trim() || null;

  const activeBlockExistingCodes = useMemo(
    () => existingUnitCodesByBlock[normalizeBlockKey(activeBlockName)] ?? [],
    [existingUnitCodesByBlock, activeBlockName]
  );

  const lastExistingUnitCode = useMemo(
    () => findLastUnitCode(activeBlockExistingCodes),
    [activeBlockExistingCodes]
  );

  const nextSuggestedUnitCode = useMemo(
    () => suggestNextAvailableUnitCode(activeBlockExistingCodes),
    [activeBlockExistingCodes]
  );

  const liveUnitCodeErrors = useMemo(
    () =>
      validateBatchUnitCodes(
        existingUnitCodesByBlock,
        rows.map((row) => ({
          blockName: activeBlockName,
          unitCode: row.unitCode,
        }))
      ).errorsByIndex,
    [existingUnitCodesByBlock, rows, activeBlockName]
  );

  const mergedUnitCodeErrors = useMemo(() => {
    const merged: Record<number, string> = {};
    rows.forEach((row, idx) => {
      const serverMsg = serverUnitCodeErrors[row.localId];
      if (serverMsg) merged[idx] = serverMsg;
    });
    return {
      ...merged,
      ...liveUnitCodeErrors,
    };
  }, [rows, serverUnitCodeErrors, liveUnitCodeErrors]);

  const hasUnitCodeErrors = Object.keys(mergedUnitCodeErrors).length > 0;

  function handleConfirmExistingBlock() {
    if (!sessionBlockDuplicate) return;
    const existingLabel = sessionBlockDuplicate.existingLabel;
    const existingCodes =
      existingUnitCodesByBlock[normalizeBlockKey(existingLabel)] ?? [];
    setAllowExistingBlock(true);
    setSessionBlock(existingLabel);
    setServerUnitCodeErrors({});
    setSubmitError(null);
    setRows((prev) => {
      const usedSoFar = [
        ...existingCodes,
        ...prev.map((row) => row.unitCode).filter((code) => code.trim()),
      ];
      return prev.map((row) => {
        if (row.unitCode.trim()) return row;
        const next = suggestNextAvailableUnitCode(usedSoFar);
        if (!next) return row;
        usedSoFar.push(next);
        return {
          ...row,
          unitCode: next,
          unitCodeAutoFilled: true,
        };
      });
    });
  }

  function handleCancelExistingBlock() {
    setAllowExistingBlock(false);
    setServerUnitCodeErrors({});
    clearAutoFilledUnitCodes();
  }

  async function runUploadAssetFiles(files: File[], kind: UnitAssetKind) {
    if (!activeProject?.id || files.length === 0) return;
    if (!isOnline) {
      setSubmitError(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    setUploadingKind(kind);
    setAssetsError(null);
    setSubmitError(null);
    const folder = `data-properti/projects/${activeProject.id}/unit-assets`;
    let uploadedCount = 0;

    try {
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        setUploadStatusMsg(
          `Mengunggah ${kind === "floor_plan" ? "denah" : "foto unit"} ${i + 1}/${files.length}: ${file.name}...`
        );

        const uploaded = await compressAndUploadPhoto({
          file,
          folder,
          assetCategory: kind === "floor_plan" ? "floor_plan" : "unit_photo",
        });

        const baseName = file.name.replace(/\.[^/.]+$/, "").trim();
        const label = baseName ? baseName.slice(0, 80) : null;

        let savedAsset: ProjectUnitAssetItem;
        try {
          const saveRes = await fetch(
            `/api/projects/${activeProject.id}/unit-assets`,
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

          const saveData = (await saveRes.json()) as {
            asset?: ProjectUnitAssetItem;
            error?: string;
          };

          if (!saveRes.ok || !saveData.asset) {
            throw new Error(
              saveData.error ??
                `Gagal menyimpan metadata ${kind === "floor_plan" ? "denah" : "foto"} ke database.`
            );
          }

          savedAsset = saveData.asset;
        } catch (saveErr) {
          void discardDraftUploads([uploaded.cloudinaryPublicId]);
          throw saveErr;
        }
        if (kind === "floor_plan") {
          setFloorPlans((prev) => [savedAsset, ...prev]);
        } else {
          setUnitPhotos((prev) => [savedAsset, ...prev]);
        }
        uploadedCount += 1;
      }

      setUploadStatusMsg(
        `${uploadedCount} ${kind === "floor_plan" ? "denah" : "foto unit"} berhasil ditambahkan ke pustaka ${activeProject.name}.`
      );
      emitRealtimeDataUpdate();
    } catch (error) {
      setAssetsError(
        error instanceof Error
          ? error.message
          : "Gagal mengunggah aset ke pustaka properti."
      );
    } finally {
      setUploadingKind(null);
    }
  }

  async function uploadAssetFiles(files: File[], kind: UnitAssetKind) {
    if (!activeProject?.id || files.length === 0) return;
    await watermarkReminder.guardPhotoUpload(() =>
      runUploadAssetFiles(files, kind)
    );
  }

  function handleFileInputChange(
    e: ChangeEvent<HTMLInputElement>,
    kind: UnitAssetKind
  ) {
    const selected = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = "";
    if (selected.length > 0) {
      void uploadAssetFiles(selected, kind);
    }
  }

  async function handleDeleteAsset(asset: ProjectUnitAssetItem) {
    if (!activeProject?.id) return;
    if (!isOnline) {
      setSubmitError(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    setDeletingAssetId(asset.id);
    setAssetsError(null);
    try {
      const res = await fetch(
        `/api/projects/${activeProject.id}/unit-assets/${asset.id}`,
        { method: "DELETE" }
      );
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setAssetsError(data.error ?? "Gagal menghapus aset dari pustaka.");
        return;
      }
      if (asset.kind === "floor_plan") {
        setFloorPlans((prev) => prev.filter((item) => item.id !== asset.id));
        setRows((prev) =>
          prev.map((row) => ({
            ...row,
            floorPlanAssetIds: row.floorPlanAssetIds.filter(
              (id) => id !== asset.id
            ),
          }))
        );
      } else {
        setUnitPhotos((prev) => prev.filter((item) => item.id !== asset.id));
        setRows((prev) =>
          prev.map((row) => ({
            ...row,
            photoAssetIds: row.photoAssetIds.filter((id) => id !== asset.id),
          }))
        );
      }
      emitRealtimeDataUpdate();
    } catch {
      setAssetsError("Koneksi terputus saat menghapus aset.");
    } finally {
      setDeletingAssetId(null);
    }
  }

  function updateRow(localId: string, patch: Partial<DraftUnitRow>) {
    setRows((prev) =>
      prev.map((row) =>
        row.localId === localId ? { ...row, ...patch } : row
      )
    );
  }

  function toggleRowAsset(
    localId: string,
    kind: UnitAssetKind,
    assetId: string
  ) {
    setRows((prev) =>
      prev.map((row) => {
        if (row.localId !== localId) return row;
        const field =
          kind === "floor_plan" ? "floorPlanAssetIds" : "photoAssetIds";
        const current = row[field];
        const exists = current.includes(assetId);
        return {
          ...row,
          [field]: exists
            ? current.filter((id) => id !== assetId)
            : [...current, assetId],
        };
      })
    );
  }

  function validateBeforeRowAction(actionPhrase: string): boolean {
    const validation = validateUnitBatchForm({
      projectId: activeProject?.id ?? "",
      propertyType: activePropertyType,
      rows,
    });
    if (validation.hasErrors) {
      setProjectError(validation.projectError);
      setRowFieldErrors(validation.rowFieldErrors);
      setSubmitError(
        `Lengkapi semua inputan wajib yang ditandai merah sebelum ${actionPhrase}.`
      );
      return false;
    }
    setSubmitError(null);
    setProjectError(null);
    setRowFieldErrors({});
    return true;
  }

  function handleAddEmptyRow() {
    if (!validateBeforeRowAction("menambah unit baru")) return;
    setRows((prev) => {
      if (sessionBlockDuplicate && allowExistingBlock) {
        const nextCode = suggestNextAvailableUnitCode([
          ...activeBlockExistingCodes,
          ...prev.map((r) => r.unitCode),
        ]);
        return [
          ...prev,
          {
            ...createEmptyRow(defaultBuildingStatus),
            unitCode: nextCode,
            unitCodeAutoFilled: Boolean(nextCode),
          },
        ];
      }
      return [...prev, createEmptyRow(defaultBuildingStatus)];
    });
  }

  function handleDuplicateRow(sourceIndex: number) {
    const source = rows[sourceIndex];
    if (!source) return;
    if (!validateBeforeRowAction("menduplikat unit")) return;
    const nextCode = suggestNextAvailableUnitCode(
      [...activeBlockExistingCodes, ...rows.map((r) => r.unitCode)],
      source.unitCode
    );
    const duplicated: DraftUnitRow = {
      ...source,
      localId: createEmptyRow(defaultBuildingStatus).localId,
      unitCode: nextCode,
      unitCodeAutoFilled: Boolean(nextCode),
      photoAssetIds: [...source.photoAssetIds],
      floorPlanAssetIds: [...source.floorPlanAssetIds],
    };
    setRows((prev) => {
      const next = [...prev];
      next.splice(sourceIndex + 1, 0, duplicated);
      return next;
    });
  }

  function handleRemoveRow(localId: string) {
    setRowFieldErrors({});
    setServerUnitCodeErrors((prev) => {
      if (!(localId in prev)) return prev;
      const next = { ...prev };
      delete next[localId];
      return next;
    });
    setRows((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((r) => r.localId !== localId);
    });
  }

  async function handleSaveAll() {
    if (!activeProject?.id) {
      setSubmitError("Pilih properti terlebih dahulu.");
      return;
    }
    setSubmitError(null);
    setSuccessMsg(null);
    setProjectError(null);
    setRowFieldErrors({});
    setServerUnitCodeErrors({});

    if (!isOnline) {
      setSubmitError(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    if (isBlockedByDuplicate && sessionBlockDuplicate) {
      setSubmitError(
        `${sessionBlockDuplicate.message} Klik "Tambah Unit ke ${sessionBlockDuplicate.existingLabel}" atau ganti nama blok.`
      );
      return;
    }

    if (hasUnitCodeErrors) {
      setSubmitError(
        "Perbaiki kode unit yang duplikat pada baris yang ditandai merah sebelum menyimpan."
      );
      return;
    }

    const validation = validateUnitBatchForm({
      projectId: activeProject?.id ?? "",
      propertyType: activePropertyType,
      rows,
    });

    if (validation.hasErrors) {
      setProjectError(validation.projectError);
      setRowFieldErrors(validation.rowFieldErrors);
      setSubmitError(
        "Lengkapi semua inputan wajib yang ditandai merah sebelum menyimpan."
      );
      return;
    }

    setSaving(true);
    try {
      const payload = {
        allowExistingBlock: Boolean(
          sessionBlockDuplicate && allowExistingBlock
        ),
        units: rows.map((row) => ({
          blockName:
            sessionBlockDuplicate && allowExistingBlock
              ? sessionBlockDuplicate.existingLabel
              : sessionBlock.trim() || null,
          unitCode: row.unitCode.trim() || null,
          typeName: row.typeName.trim(),
          buildingStatus: specRules.showBuildingStatus
            ? row.buildingStatus
            : "siap_bangun",
          price: row.priceInput.trim()
            ? parseThousandDots(row.priceInput)
            : null,
          rentPeriod: specRules.showRentPeriod ? row.rentPeriod : null,
          landArea: specRules.showLandArea
            ? row.landAreaInput.trim() || null
            : null,
          buildingArea: specRules.showBuildingArea
            ? row.buildingAreaInput.trim() || null
            : null,
          bedrooms: specRules.showBedrooms
            ? row.bedroomsInput.trim() || null
            : null,
          bathrooms: specRules.showBathrooms
            ? row.bathroomsInput.trim() || null
            : null,
          notes: row.notes.trim() ? row.notes : null,
          photoAssetIds: row.photoAssetIds,
          floorPlanAssetIds: row.floorPlanAssetIds,
        })),
      };

      const res = await fetch(`/api/projects/${activeProject.id}/units/batch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as {
        count?: number;
        error?: string;
        blockErrors?: Record<string, string>;
        unitCodeErrors?: Record<string, string>;
      };

      if (!res.ok) {
        if (data.unitCodeErrors && Object.keys(data.unitCodeErrors).length > 0) {
          const mappedErrors: Record<string, string> = {};
          for (const [k, msg] of Object.entries(data.unitCodeErrors)) {
            const idx = Number(k);
            const targetRow = Number.isInteger(idx) ? rows[idx] : undefined;
            if (targetRow) {
              mappedErrors[targetRow.localId] = msg;
            }
          }
          setServerUnitCodeErrors(mappedErrors);
          void loadProjectAssets(activeProject.id);
        }
        setSubmitError(
          data.error ?? "Gagal menyimpan daftar unit. Periksa kembali isian Anda."
        );
        return;
      }

      const savedCount = data.count ?? rows.length;
      emitRealtimeDataUpdate();
      setSuccessMsg(
        `Berhasil menyimpan ${savedCount} unit ke ${activeProject.name}. Mengarahkan kembali...`
      );
      const targetHref = returnHrefOnSaved
        ? returnHrefOnSaved(activeProject.id)
        : `/perumahan/${activeProject.id}`;
      router.push(targetHref);
      router.refresh();
    } catch {
      setSubmitError(
        "Koneksi terputus saat menyimpan unit. Input Anda tetap aman, silakan coba lagi."
      );
    } finally {
      setSaving(false);
    }
  }

  const lightboxPhotos: UnitMediaItem[] = unitPhotos.map((a) => ({
    id: a.id,
    assetId: a.id,
    kind: "unit_photo",
    label: a.label,
    thumbnailUrl: a.thumbnailUrl,
    fullUrl: a.fullUrl,
  }));
  const lightboxFloorPlans: UnitMediaItem[] = floorPlans.map((a) => ({
    id: a.id,
    assetId: a.id,
    kind: "floor_plan",
    label: a.label,
    thumbnailUrl: a.thumbnailUrl,
    fullUrl: a.fullUrl,
  }));

  const isBusy = saving || Boolean(uploadingKind);

  return (
    <div className="flex flex-col gap-4 pb-44 lg:pb-24">
      {/* Bagian 1: Identitas Perumahan & Blok Bawaan Sesi */}
      <ScrollReveal as="section" interactive hoverY={-2} className="bento-tile flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="bento-tile-title">
              1. Properti &amp; Blok Sesi Input
            </h2>
            <p className="bento-muted !text-[12.5px]">
              Foto unit dan denah tersimpan terpisah khusus untuk properti yang
              dipilih. Setiap unit baru dihitung sebagai 1 unit individual dan
              stok properti diakumulasikan otomatis.
            </p>
          </div>
          {loadingAssets ? (
            <span className="bento-badge">
              <Loader2 size={12} className="animate-spin" aria-hidden="true" />
              <span>Memuat aset...</span>
            </span>
          ) : null}
        </div>

          {unitCopy.modeBanner ? (
            <div className="bento-banner bento-banner--info" role="status">
              <span>{unitCopy.modeBanner}</span>
            </div>
          ) : null}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {fixedProject ? (
            <div className="bento-field">
              <span className="bento-label">Properti Aktif</span>
              <div className="bento-input flex items-center justify-between gap-2 bg-black/[0.02] dark:bg-white/[0.03]">
                <span className="font-semibold truncate">
                  {fixedProject.name}
                </span>
                <span className="bento-muted !text-[12px] shrink-0">
                  {formatPropertyType(activePropertyType)} · {fixedProject.area}
                </span>
              </div>
            </div>
          ) : (
            <div className="bento-field">
              <label className="bento-label" htmlFor="batch-project-select">
                Pilih Properti *
              </label>
              <ProjectSearchSelect
                id="batch-project-select"
                projects={projects}
                value={selectedProjectId}
                onChange={handleProjectChange}
                disabled={isBusy}
                invalid={Boolean(projectError)}
                emptyLabel="Belum ada properti"
              />
              {projectError ? (
                <span className="bento-err" role="alert">
                  {projectError}
                </span>
              ) : null}
            </div>
          )}

          <div className="bento-field">
            <label className="bento-label" htmlFor="batch-session-block">
              {unitCopy.blockLabel}
            </label>
            <input
              id="batch-session-block"
              type="text"
              className={`bento-input ${
                isBlockedByDuplicate ? "!border-[#B91C1C]" : ""
              }`}
              placeholder={unitCopy.blockPlaceholder}
              value={sessionBlock}
              onChange={(e) => handleSessionBlockChange(e.target.value)}
              disabled={isBusy || !activeProject}
            />
            {isBlockedByDuplicate && sessionBlockDuplicate ? (
              <div className="flex flex-col gap-1.5 mt-0.5">
                <span className="bento-err" role="alert">
                  {sessionBlockDuplicate.message}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handleConfirmExistingBlock}
                    className="vk-btn dp-catalog-btn"
                  >
                    <Plus size={13} aria-hidden="true" />
                    <span>
                      Tambah Unit ke {sessionBlockDuplicate.existingLabel}
                    </span>
                  </button>
                  <span className="bento-hint" style={{ margin: 0 }}>
                    atau ganti nama blok di atas.
                  </span>
                </div>
              </div>
            ) : sessionBlockDuplicate && allowExistingBlock ? (
              <div className="flex flex-wrap items-center justify-between gap-2 mt-0.5">
                <span className="text-[12px] font-medium text-[#134E3A] dark:text-[#6EE7B7]">
                  Menambahkan unit baru ke{" "}
                  <strong>{sessionBlockDuplicate.existingLabel}</strong> yang
                  sudah ada
                  {lastExistingUnitCode && nextSuggestedUnitCode
                    ? ` (kode terakhir: ${lastExistingUnitCode}, otomatis dilanjutkan dari ${nextSuggestedUnitCode}).`
                    : "."}
                </span>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleCancelExistingBlock}
                  className="bg-transparent border-0 p-0 text-[12px] font-semibold underline text-[#575049] dark:text-[#B5AEA3] cursor-pointer"
                >
                  Batalkan
                </button>
              </div>
            ) : (
              <span className="bento-hint">
                Berlaku untuk seluruh unit pada sesi input ini. Jika ingin
                mengisi blok lain, simpan sesi ini dulu lalu tambah sesi
                berikutnya.
              </span>
            )}
          </div>
        </div>

        {existingBlocks.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--vk-color-border)]">
            <span className="text-[12px] font-semibold text-[#575049] dark:text-[#B5AEA3] mr-1">
              Blok sudah ada di {activeProject?.name}:
            </span>
            {existingBlocks.map((block) => (
              <span key={block} className="bento-badge bento-badge--warn">
                {block}
              </span>
            ))}
          </div>
        ) : activeProject && !loadingAssets ? (
          <p className="bento-hint" style={{ margin: 0 }}>
            Belum ada blok terdaftar di {activeProject.name}. Anda bebas mulai
            dari blok pertama (misal Blok A).
          </p>
        ) : null}
      </ScrollReveal>

      {/* Bagian 2: Pustaka Foto Unit & Denah (Upload Sekali, Pilih Berulang) */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Pustaka Foto Unit */}
        <ScrollReveal interactive hoverY={-2} className="bento-tile flex flex-col gap-3 h-full">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5">
            <div className="min-w-0 flex-1">
              <h2 className="bento-tile-title">
                {unitCopy.photoLibraryTitle} ({unitPhotos.length})
              </h2>
              <p className="bento-muted !text-[12px]">
                Unggah banyak foto sekaligus khusus{" "}
                <strong>{activeProject?.name ?? "properti ini"}</strong>.
              </p>
            </div>
            <div className="flex items-center justify-end gap-1.5 shrink-0 self-end lg:self-auto">
              <button
                type="button"
                disabled={isBusy || !activeProject}
                onClick={() => setCameraOpenKind("unit_photo")}
                className="vk-btn dp-catalog-btn"
              >
                <Camera size={14} aria-hidden="true" />
                <span>Kamera</span>
              </button>
              <button
                type="button"
                disabled={isBusy || !activeProject}
                onClick={() => photoFileInputRef.current?.click()}
                className="vk-btn vk-btn--primary dp-catalog-btn"
              >
                <ImagePlus size={14} aria-hidden="true" />
                <span>
                  {uploadingKind === "unit_photo"
                    ? "Mengunggah..."
                    : "Upload Foto"}
                </span>
              </button>
            </div>
            <input
              ref={photoFileInputRef}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => handleFileInputChange(e, "unit_photo")}
            />
            <input
              ref={photoCameraFallbackInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              disabled={isBusy || !activeProject}
              onChange={(e) => handleFileInputChange(e, "unit_photo")}
              className="sr-only"
              aria-hidden="true"
              tabIndex={-1}
            />
          </div>

          {unitPhotos.length === 0 ? (
            <div className="flex-1 flex items-center justify-center rounded-xl border border-dashed border-[var(--vk-color-border)] p-5 text-center text-[12.5px] text-[#575049] dark:text-[#B5AEA3]">
              Belum ada foto unit untuk properti ini. Upload sekali, lalu pilih
              berulang di setiap unit di bawah.
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {unitPhotos.map((asset, idx) => (
                <div
                  key={asset.id}
                  className="group relative rounded-lg overflow-hidden border border-[var(--vk-color-border)] bg-black/[0.03]"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewLightbox({ tab: "unit_photo", index: idx })
                    }
                    className="block w-full aspect-[4/3] p-0 border-0 bg-transparent cursor-zoom-in"
                    aria-label={`Lihat foto ${asset.label ?? idx + 1}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={asset.thumbnailUrl}
                      alt={asset.label ?? `Foto unit ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                  <button
                    type="button"
                    disabled={deletingAssetId === asset.id || isBusy}
                    onClick={() => void handleDeleteAsset(asset)}
                    className="absolute top-1 right-1 w-6 h-6 rounded-md bg-black/65 hover:bg-[#B91C1C] text-white flex items-center justify-center cursor-pointer"
                    aria-label={`Hapus foto ${asset.label ?? idx + 1}`}
                    title="Hapus dari pustaka properti"
                  >
                    <Trash2 size={12} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </ScrollReveal>

        {/* Pustaka Denah */}
        <ScrollReveal interactive hoverY={-2} className="bento-tile flex flex-col gap-3 h-full">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5">
            <div className="min-w-0 flex-1">
              <h2 className="bento-tile-title">
                {unitCopy.floorPlanLibraryTitle} ({floorPlans.length})
              </h2>
              <p className="bento-muted !text-[12px]">
                Unggah 1 atau lebih gambar denah/peta khusus{" "}
                <strong>{activeProject?.name ?? "properti ini"}</strong>.
              </p>
            </div>
            <div className="flex items-center justify-end gap-1.5 shrink-0 self-end lg:self-auto">
              <button
                type="button"
                disabled={isBusy || !activeProject}
                onClick={() => setCameraOpenKind("floor_plan")}
                className="vk-btn dp-catalog-btn"
              >
                <Camera size={14} aria-hidden="true" />
                <span>Kamera</span>
              </button>
              <button
                type="button"
                disabled={isBusy || !activeProject}
                onClick={() => floorPlanFileInputRef.current?.click()}
                className="vk-btn vk-btn--primary dp-catalog-btn"
              >
                <LayoutGrid size={14} aria-hidden="true" />
                <span>
                  {uploadingKind === "floor_plan"
                    ? "Mengunggah..."
                    : "Upload Denah"}
                </span>
              </button>
            </div>
            <input
              ref={floorPlanFileInputRef}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => handleFileInputChange(e, "floor_plan")}
            />
            <input
              ref={floorPlanCameraFallbackInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              disabled={isBusy || !activeProject}
              onChange={(e) => handleFileInputChange(e, "floor_plan")}
              className="sr-only"
              aria-hidden="true"
              tabIndex={-1}
            />
          </div>

          {floorPlans.length === 0 ? (
            <div className="flex-1 flex items-center justify-center rounded-xl border border-dashed border-[var(--vk-color-border)] p-5 text-center text-[12.5px] text-[#575049] dark:text-[#B5AEA3]">
              Belum ada gambar denah untuk properti ini. Upload sekali, lalu
              tinggal centang untuk unit yang menggunakan denah tersebut.
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {floorPlans.map((asset, idx) => (
                <div
                  key={asset.id}
                  className="group relative rounded-lg overflow-hidden border border-[var(--vk-color-border)] bg-black/[0.03]"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewLightbox({ tab: "floor_plan", index: idx })
                    }
                    className="block w-full aspect-[4/3] p-0 border-0 bg-transparent cursor-zoom-in"
                    aria-label={`Lihat denah ${asset.label ?? idx + 1}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={asset.thumbnailUrl}
                      alt={asset.label ?? `Denah ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                  <button
                    type="button"
                    disabled={deletingAssetId === asset.id || isBusy}
                    onClick={() => void handleDeleteAsset(asset)}
                    className="absolute top-1 right-1 w-6 h-6 rounded-md bg-black/65 hover:bg-[#B91C1C] text-white flex items-center justify-center cursor-pointer"
                    aria-label={`Hapus denah ${asset.label ?? idx + 1}`}
                    title="Hapus dari pustaka properti"
                  >
                    <Trash2 size={12} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </ScrollReveal>
      </section>

      {uploadStatusMsg ? (
        <div className="bento-banner bento-banner--ok" role="status">
          <CheckCircle2 aria-hidden="true" style={{ flexShrink: 0 }} />
          <span>{uploadStatusMsg}</span>
        </div>
      ) : null}

      {assetsError ? (
        <div className="bento-banner bento-banner--err" role="alert">
          <AlertTriangle aria-hidden="true" style={{ flexShrink: 0 }} />
          <span>{assetsError}</span>
        </div>
      ) : null}

      {/* Bagian 3: Antrean Input Unit 1-per-1 */}
      <section className="flex flex-col gap-3">
        <ScrollReveal className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-[19px] font-bold">
              3. Daftar Unit Baru ({rows.length} Unit)
            </h2>
            <p className="bento-muted !text-[12.5px]">
              Isi unit satu per satu lalu klik <strong>+ Tambah Unit</strong>{" "}
              atau <strong>Duplikat</strong> untuk menambah unit berikutnya
              sebelum menekan <strong>Simpan Semua</strong>.
            </p>
          </div>
          <div className="flex w-full sm:w-auto flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleDuplicateRow(rows.length - 1)}
              className="vk-btn dp-catalog-btn"
            >
              <Copy size={14} aria-hidden="true" />
              <span>Duplikat Terakhir</span>
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={handleAddEmptyRow}
              className="vk-btn vk-btn--primary dp-catalog-btn"
            >
              <Plus size={14} aria-hidden="true" />
              <span>Tambah Unit</span>
            </button>
          </div>
        </ScrollReveal>

        <div className="flex flex-col gap-3">
          {rows.map((row, idx) => {
            const fieldErrs = rowFieldErrors[idx] ?? {};
            const hasRowFieldErrors = Object.keys(fieldErrs).length > 0;
            const unitCodeErr = mergedUnitCodeErrors[idx];

            const clearRowFieldError = (field: UnitBatchRowFieldKey) => {
              if (!rowFieldErrors[idx]?.[field]) return;
              setRowFieldErrors((prev) => {
                const current = { ...(prev[idx] ?? {}) };
                delete current[field];
                const next = { ...prev };
                if (Object.keys(current).length === 0) {
                  delete next[idx];
                } else {
                  next[idx] = current;
                }
                return next;
              });
            };

            return (
              <ScrollReveal
                key={row.localId}
                as="article"
                interactive
                hoverY={-2}
                className={`bento-tile flex flex-col gap-3 ${
                  hasRowFieldErrors || unitCodeErr ? "!border-[#B91C1C]" : ""
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--vk-color-border)]">
                  <div className="flex items-center gap-2">
                    <span className="bento-badge bento-badge--komersil">
                      Unit #{idx + 1}
                    </span>
                    <span className="text-[12.5px] text-[#575049] dark:text-[#B5AEA3]">
                      {sessionBlock.trim() || "Tanpa blok"}
                      {row.unitCode.trim() ? ` · ${row.unitCode.trim()}` : ""}
                      {row.typeName.trim() ? ` · Tipe ${row.typeName.trim()}` : ""}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDuplicateRow(idx)}
                      className="vk-btn dp-catalog-btn"
                      title="Salin tipe, harga, foto, dan denah lalu naikkan nomor unit"
                    >
                      <Copy size={13} aria-hidden="true" />
                      <span>Duplikat</span>
                    </button>
                    {rows.length > 1 ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRemoveRow(row.localId)}
                        className="vk-btn vk-btn--ghost dp-catalog-btn"
                        style={{ color: "var(--vk-color-danger-text)" }}
                        aria-label={`Hapus Unit #${idx + 1}`}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">

                  <div className="bento-field">
                    <label
                      className="bento-label"
                      htmlFor={`${row.localId}-code`}
                    >
                      {unitCopy.unitCodeLabel}
                    </label>
                    <input
                      id={`${row.localId}-code`}
                      type="text"
                      className={`bento-input ${
                        unitCodeErr ? "!border-[#B91C1C]" : ""
                      }`}
                      aria-invalid={Boolean(unitCodeErr)}
                      placeholder={unitCopy.unitCodePlaceholder}
                      value={row.unitCode}
                      onChange={(e) => {
                        updateRow(row.localId, {
                          unitCode: e.target.value,
                          unitCodeAutoFilled: false,
                        });
                        if (serverUnitCodeErrors[row.localId]) {
                          setServerUnitCodeErrors((prev) => {
                            const copy = { ...prev };
                            delete copy[row.localId];
                            return copy;
                          });
                        }
                      }}
                      disabled={isBusy}
                    />
                    {unitCodeErr ? (
                      <span className="bento-err" role="alert">
                        {unitCodeErr}
                      </span>
                    ) : null}
                  </div>

                  <div className="bento-field">
                    <label
                      className="bento-label"
                      htmlFor={`${row.localId}-type`}
                    >
                      {unitCopy.typeNameLabel}
                    </label>
                    <input
                      id={`${row.localId}-type`}
                      type="text"
                      className={`bento-input ${
                        fieldErrs.typeName ? "!border-[#B91C1C]" : ""
                      }`}
                      aria-invalid={Boolean(fieldErrs.typeName)}
                      placeholder={`Mis. ${getUnitTypePlaceholder(activePropertyType)}`}
                      value={row.typeName}
                      onChange={(e) => {
                        updateRow(row.localId, { typeName: e.target.value });
                        clearRowFieldError("typeName");
                      }}
                      disabled={isBusy}
                    />
                    {fieldErrs.typeName ? (
                      <span className="bento-err" role="alert">
                        {fieldErrs.typeName}
                      </span>
                    ) : null}
                  </div>

                  {specRules.showBuildingStatus ? (
                    <div className="bento-field">
                      <label
                        className="bento-label"
                        htmlFor={`${row.localId}-status`}
                      >
                        Kondisi Bangunan
                      </label>
                      <select
                        id={`${row.localId}-status`}
                        className="bento-select"
                        value={row.buildingStatus}
                        onChange={(e) =>
                          updateRow(row.localId, {
                            buildingStatus: e.target
                              .value as DraftUnitRow["buildingStatus"],
                          })
                        }
                        disabled={isBusy}
                      >
                        <option value="siap_bangun">Siap Bangun</option>
                        <option value="siap_huni">Siap Huni</option>
                        <option value="indent">Indent</option>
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
                    <label
                      className="bento-label"
                      htmlFor={`${row.localId}-price`}
                    >
                      {unitCopy.priceLabel}
                    </label>
                    <input
                      id={`${row.localId}-price`}
                      type="text"
                      inputMode="numeric"
                      className="bento-input bento-num"
                      placeholder={unitCopy.pricePlaceholder}
                      value={row.priceInput}
                      onChange={(e) =>
                        updateRow(row.localId, {
                          priceInput: formatThousandDots(e.target.value),
                        })
                      }
                      disabled={isBusy}
                    />
                  </div>
                </div>

                {specRules.showRentPeriod ? (
                  <div className="bento-field">
                    <span className="bento-label">Periode Sewa</span>
                    <div className="grid grid-cols-2 gap-2 max-w-[360px]">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          updateRow(row.localId, { rentPeriod: "monthly" })
                        }
                        className={`vk-btn ${
                          row.rentPeriod === "monthly" ? "vk-btn--primary" : ""
                        }`}
                        aria-pressed={row.rentPeriod === "monthly"}
                      >
                        Per Bulan (/bulan)
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          updateRow(row.localId, { rentPeriod: "yearly" })
                        }
                        className={`vk-btn ${
                          row.rentPeriod === "yearly" ? "vk-btn--primary" : ""
                        }`}
                        aria-pressed={row.rentPeriod === "yearly"}
                      >
                        Per Tahun (/tahun)
                      </button>
                    </div>
                  </div>
                ) : null}

                <div
                  className={`grid gap-2.5 items-start ${
                    specRules.showBuildingArea ||
                    specRules.showBedrooms ||
                    specRules.showBathrooms
                      ? "grid-cols-2 sm:grid-cols-4"
                      : "grid-cols-1 sm:grid-cols-2"
                  }`}
                >
                  {specRules.showBuildingArea ? (
                    <div
                      className={`bento-field ${
                        activePropertyType === "kontrakan" ? "order-3" : "order-1"
                      }`}
                    >
                      <label
                        className="bento-label"
                        htmlFor={`${row.localId}-building-area`}
                      >
                        Luas Bangunan (m²)
                        {specRules.requireBuildingArea ? " *" : " (Opsional)"}
                      </label>
                      <input
                        id={`${row.localId}-building-area`}
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={100000}
                        aria-invalid={Boolean(fieldErrs.buildingAreaInput)}
                        className={`bento-input bento-num ${
                          fieldErrs.buildingAreaInput ? "!border-[#B91C1C]" : ""
                        }`}
                        placeholder="Mis. 36"
                        value={row.buildingAreaInput}
                        onChange={(e) => {
                          updateRow(row.localId, {
                            buildingAreaInput: e.target.value,
                          });
                          clearRowFieldError("buildingAreaInput");
                        }}
                        disabled={isBusy}
                      />
                      {fieldErrs.buildingAreaInput ? (
                        <span className="bento-err" role="alert">
                          {fieldErrs.buildingAreaInput}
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
                      <label
                        className="bento-label"
                        htmlFor={`${row.localId}-land-area`}
                      >
                        Luas Tanah (m²)
                        {specRules.requireLandArea ? " *" : " (Opsional)"}
                      </label>
                      <input
                        id={`${row.localId}-land-area`}
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={100000}
                        aria-invalid={Boolean(fieldErrs.landAreaInput)}
                        className={`bento-input bento-num ${
                          fieldErrs.landAreaInput ? "!border-[#B91C1C]" : ""
                        }`}
                        placeholder={
                          activePropertyType === "kavling" ? "Mis. 100" : "Mis. 60"
                        }
                        value={row.landAreaInput}
                        onChange={(e) => {
                          updateRow(row.localId, {
                            landAreaInput: e.target.value,
                          });
                          clearRowFieldError("landAreaInput");
                        }}
                        disabled={isBusy}
                      />
                      {fieldErrs.landAreaInput ? (
                        <span className="bento-err" role="alert">
                          {fieldErrs.landAreaInput}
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
                      <label
                        className="bento-label"
                        htmlFor={`${row.localId}-bedrooms`}
                      >
                        Kamar Tidur
                        {specRules.requireBedrooms ? " *" : " (Opsional)"}
                      </label>
                      <input
                        id={`${row.localId}-bedrooms`}
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={99}
                        aria-invalid={Boolean(fieldErrs.bedroomsInput)}
                        className={`bento-input bento-num ${
                          fieldErrs.bedroomsInput ? "!border-[#B91C1C]" : ""
                        }`}
                        placeholder="Mis. 2"
                        value={row.bedroomsInput}
                        onChange={(e) => {
                          updateRow(row.localId, {
                            bedroomsInput: e.target.value,
                          });
                          clearRowFieldError("bedroomsInput");
                        }}
                        disabled={isBusy}
                      />
                      {fieldErrs.bedroomsInput ? (
                        <span className="bento-err" role="alert">
                          {fieldErrs.bedroomsInput}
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
                      <label
                        className="bento-label"
                        htmlFor={`${row.localId}-bathrooms`}
                      >
                        Kamar Mandi
                        {specRules.requireBathrooms ? " *" : " (Opsional)"}
                      </label>
                      <input
                        id={`${row.localId}-bathrooms`}
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={99}
                        aria-invalid={Boolean(fieldErrs.bathroomsInput)}
                        className={`bento-input bento-num ${
                          fieldErrs.bathroomsInput ? "!border-[#B91C1C]" : ""
                        }`}
                        placeholder="Mis. 1"
                        value={row.bathroomsInput}
                        onChange={(e) => {
                          updateRow(row.localId, {
                            bathroomsInput: e.target.value,
                          });
                          clearRowFieldError("bathroomsInput");
                        }}
                        disabled={isBusy}
                      />
                      {fieldErrs.bathroomsInput ? (
                        <span className="bento-err" role="alert">
                          {fieldErrs.bathroomsInput}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                <div className="bento-field">
                  <label
                    className="bento-label"
                    htmlFor={`${row.localId}-notes`}
                  >
                    Keterangan / Catatan Unit (Opsional)
                  </label>
                  <textarea
                    id={`${row.localId}-notes`}
                    rows={3}
                    className="bento-textarea"
                    placeholder={unitCopy.notesPlaceholder}
                    value={row.notes}
                    onChange={(e) =>
                      updateRow(row.localId, { notes: e.target.value })
                    }
                    disabled={isBusy}
                  />
                </div>

                {/* Pemilih Foto Unit & Denah dari Pustaka Perumahan */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[var(--vk-color-border)]">
                  <div className="flex flex-col gap-1.5">
                    <span className="bento-label">
                      Pilih Foto Unit ({row.photoAssetIds.length} dipilih)
                    </span>
                    {unitPhotos.length === 0 ? (
                      <span className="bento-hint" style={{ margin: 0 }}>
                        Upload foto pada panel 2A terlebih dahulu.
                      </span>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {unitPhotos.map((asset) => {
                          const orderIdx = row.photoAssetIds.indexOf(asset.id);
                          const selected = orderIdx !== -1;
                          return (
                            <button
                              key={asset.id}
                              type="button"
                              onClick={() =>
                                toggleRowAsset(
                                  row.localId,
                                  "unit_photo",
                                  asset.id
                                )
                              }
                              className={`relative w-16 h-12 rounded-lg overflow-hidden border-2 p-0 cursor-pointer transition-all ${
                                selected
                                  ? "border-[#134E3A] ring-2 ring-[#134E3A]/30"
                                  : "border-[var(--vk-color-border)] opacity-75 hover:opacity-100"
                              }`}
                              aria-pressed={selected}
                              title={
                                selected
                                  ? orderIdx === 0
                                    ? "Foto #1 (Sampul kartu)"
                                    : `Foto #${orderIdx + 1}`
                                  : "Klik untuk memilih foto ini"
                              }
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={asset.thumbnailUrl}
                                alt={asset.label ?? "Foto unit"}
                                className="w-full h-full object-cover"
                              />
                              {selected ? (
                                <span className="absolute top-0.5 left-0.5 rounded bg-[#134E3A] text-white text-[10px] font-bold px-1 leading-tight">
                                  {orderIdx === 0 ? "#1" : `#${orderIdx + 1}`}
                                </span>
                              ) : null}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="bento-label">
                      Pilih Denah ({row.floorPlanAssetIds.length} dipilih)
                    </span>
                    {floorPlans.length === 0 ? (
                      <span className="bento-hint" style={{ margin: 0 }}>
                        Upload denah pada panel 2B terlebih dahulu.
                      </span>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {floorPlans.map((asset) => {
                          const selected = row.floorPlanAssetIds.includes(
                            asset.id
                          );
                          return (
                            <button
                              key={asset.id}
                              type="button"
                              onClick={() =>
                                toggleRowAsset(
                                  row.localId,
                                  "floor_plan",
                                  asset.id
                                )
                              }
                              className={`relative w-16 h-12 rounded-lg overflow-hidden border-2 p-0 cursor-pointer transition-all ${
                                selected
                                  ? "border-[#134E3A] ring-2 ring-[#134E3A]/30"
                                  : "border-[var(--vk-color-border)] opacity-75 hover:opacity-100"
                              }`}
                              aria-pressed={selected}
                              title={
                                selected
                                  ? "Denah dipilih"
                                  : "Klik untuk memilih denah ini"
                              }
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
                  </div>
                </div>
              </ScrollReveal>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1 sm:flex sm:flex-wrap sm:items-center">
          <button
            type="button"
            disabled={isBusy}
            onClick={handleAddEmptyRow}
            className="vk-btn vk-btn--primary w-full justify-center max-sm:!min-h-[42px] max-sm:!px-2.5 max-sm:!text-[12.5px] sm:w-auto"
          >
            <Plus size={15} aria-hidden="true" />
            <span className="sm:hidden">Tambah Unit</span>
            <span className="hidden sm:inline">Tambah Unit Baru</span>
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => handleDuplicateRow(rows.length - 1)}
            className="vk-btn w-full justify-center max-sm:!min-h-[42px] max-sm:!px-2.5 max-sm:!text-[12.5px] sm:w-auto"
          >
            <Copy size={15} aria-hidden="true" />
            <span className="sm:hidden">Duplikat</span>
            <span className="hidden sm:inline">Duplikat Unit Terakhir</span>
          </button>
        </div>
      </section>

      {submitError ? (
        <div className="bento-banner bento-banner--err" role="alert">
          <AlertTriangle aria-hidden="true" style={{ flexShrink: 0 }} />
          <span>{submitError}</span>
        </div>
      ) : null}

      {successMsg ? (
        <div className="bento-banner bento-banner--ok" role="status">
          <CheckCircle2 aria-hidden="true" style={{ flexShrink: 0 }} />
          <span>{successMsg}</span>
        </div>
      ) : null}

      {/* Bagian 4: Sticky Bar Simpan Semua */}
      <div className="fixed bottom-0 inset-x-0 z-30 border-t border-[var(--vk-color-border)] bg-[var(--vk-color-bg)]/95 backdrop-blur-md shadow-[0_-6px_24px_rgba(15,23,20,0.08)] lg:left-[204px]">
        <div className="mx-auto max-w-[1140px] px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] lg:pb-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0">
            <p className="font-semibold text-[13.5px] truncate">
              Siap menyimpan {rows.length} unit
              {activeProject ? ` ke ${activeProject.name}` : ""}
            </p>
            {isBlockedByDuplicate && sessionBlockDuplicate ? (
              <p className="text-[12px] text-[#B91C1C] dark:text-[#FCA5A5] truncate">
                Klik &quot;Tambah Unit ke {sessionBlockDuplicate.existingLabel}
                &quot; atau ganti nama blok.
              </p>
            ) : hasUnitCodeErrors ? (
              <p className="text-[12px] text-[#B91C1C] dark:text-[#FCA5A5] truncate">
                Perbaiki kode unit duplikat sebelum menyimpan.
              </p>
            ) : sessionBlockDuplicate && allowExistingBlock ? (
              <p className="text-[12px] text-[#134E3A] dark:text-[#6EE7B7] truncate">
                Akan ditambahkan ke {sessionBlockDuplicate.existingLabel} yang
                sudah ada.
              </p>
            ) : (
              <p className="bento-muted !text-[12px] truncate">
                Otomatis terakumulasi ke total stok properti.
              </p>
            )}
          </div>

          <div className="flex w-full sm:w-auto items-center gap-2 shrink-0">
            <Link
              href={backHref}
              className="vk-btn"
            >
              Batal
            </Link>
            <button
              type="button"
              disabled={
                isBusy ||
                !activeProject ||
                isBlockedByDuplicate ||
                hasUnitCodeErrors
              }
              onClick={() => void handleSaveAll()}
              className="vk-btn vk-btn--primary flex-1 sm:flex-none justify-center"
            >
              {saving ? (
                <>
                  <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <span>Simpan Semua ({rows.length} Unit)</span>
              )}
            </button>
          </div>
        </div>
      </div>

      <CameraCaptureModal
        open={Boolean(cameraOpenKind)}
        onClose={() => setCameraOpenKind(null)}
        title={
          cameraOpenKind === "floor_plan"
            ? "Ambil Foto Denah"
            : "Ambil Foto Unit"
        }
        onCapture={(file) => {
          const targetKind = cameraOpenKind ?? "unit_photo";
          setCameraOpenKind(null);
          void uploadAssetFiles([file], targetKind);
        }}
        onFallbackFilePicker={() => {
          const targetKind = cameraOpenKind ?? "unit_photo";
          setCameraOpenKind(null);
          if (targetKind === "floor_plan") {
            floorPlanCameraFallbackInputRef.current?.click();
          } else {
            photoCameraFallbackInputRef.current?.click();
          }
        }}
      />

      <UnitMediaLightbox
        open={Boolean(previewLightbox)}
        onClose={() => setPreviewLightbox(null)}
        title={activeProject?.name ?? "Pustaka Aset Unit"}
        subtitle="Pratinjau pustaka foto & denah properti"
        projectName={activeProject?.name}
        unitPhotos={lightboxPhotos}
        floorPlans={lightboxFloorPlans}
        initialTab={previewLightbox?.tab ?? "unit_photo"}
        initialIndex={previewLightbox?.index ?? 0}
      />

      <WatermarkReminderModal {...watermarkReminder.modalProps} />
    </div>
  );
}
