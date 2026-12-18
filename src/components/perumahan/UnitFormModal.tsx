"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Camera, ImagePlus, Trash2 } from "lucide-react";
import { CameraCaptureModal } from "@/components/media/CameraCaptureModal";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import { compressAndUploadPhoto } from "@/lib/image-upload";
import { formatThousandDots, parseThousandDots } from "@/lib/format";
import { OFFLINE_MUTATION_MESSAGE, useOnlineStatus } from "@/lib/use-online-status";
import { unitListingSchema } from "@/lib/validators";

export interface UnitItem {
  id: string;
  blockName: string | null;
  typeName: string;
  buildingStatus: "siap_huni" | "indent" | "siap_bangun";
  unitsTotal: number;
  unitsAvailable: number;
  price: number | null;
  notes?: string | null;
  photoUrl?: string | null;
  photoFullUrl?: string | null;
}

export interface ProjectOption {
  id: string;
  name: string;
  area: string;
}

interface UploadedUnitPhoto {
  cloudinaryPublicId: string;
  url: string;
  width?: number | null;
  height?: number | null;
}

export interface UnitFormModalProps {
  open: boolean;
  onClose: () => void;
  mode: "create" | "edit";
  projectId?: string;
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
  projects?: ProjectOption[];
  initialUnit?: UnitItem | null;
  onClose: () => void;
  onSaved: UnitFormModalProps["onSaved"];
}

function UnitFormBody({
  open,
  mode,
  fixedProjectId,
  projects,
  initialUnit,
  onClose,
  onSaved,
}: UnitFormBodyProps) {
  const isOnline = useOnlineStatus();
  const cameraFallbackInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedProjectId, setSelectedProjectId] = useState(
    fixedProjectId ?? projects?.[0]?.id ?? ""
  );
  const [blockName, setBlockName] = useState(initialUnit?.blockName ?? "");
  const [typeName, setTypeName] = useState(initialUnit?.typeName ?? "");
  const [buildingStatus, setBuildingStatus] = useState<
    UnitItem["buildingStatus"]
  >(initialUnit?.buildingStatus ?? "siap_huni");
  const [unitsTotal, setUnitsTotal] = useState(
    initialUnit ? String(initialUnit.unitsTotal) : "10"
  );
  const [unitsAvailable, setUnitsAvailable] = useState(
    initialUnit ? String(initialUnit.unitsAvailable) : "10"
  );
  const [price, setPrice] = useState(
    formatThousandDots(initialUnit?.price)
  );
  const [notes, setNotes] = useState(initialUnit?.notes ?? "");

  const [uploadedPhoto, setUploadedPhoto] = useState<UploadedUnitPhoto | null>(
    null
  );
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(
    initialUnit?.photoUrl ?? null
  );
  const [photoCleared, setPhotoCleared] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoStatusMsg, setPhotoStatusMsg] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const needsProjectPicker = mode === "create" && !fixedProjectId;

  async function processUnitFile(file: File) {
    if (!isOnline) {
      setFormError(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    setFormError(null);
    setUploadingPhoto(true);
    setPhotoStatusMsg("Mengompres foto unit (kualitas HD hingga 2560 px)...");
    const localPreview = URL.createObjectURL(file);
    setPhotoPreviewUrl(localPreview);
    setPhotoCleared(false);

    try {
      const uploaded = await compressAndUploadPhoto({
        file,
        folder: "data-properti/units",
        onProgress: (info) => setPhotoStatusMsg(info.message),
      });
      setUploadedPhoto({
        cloudinaryPublicId: uploaded.cloudinaryPublicId,
        url: uploaded.url,
        width: uploaded.width,
        height: uploaded.height,
      });
      setPhotoStatusMsg(
        `Foto unit terkompres (${uploaded.compressedSizeKb} KB) siap disimpan.`
      );
    } catch (err) {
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

  async function handleFileInputChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    await processUnitFile(file);
  }

  function handleClearPhoto() {
    setUploadedPhoto(null);
    setPhotoPreviewUrl(null);
    setPhotoStatusMsg(null);
    setPhotoCleared(true);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    if (uploadingPhoto) {
      setFormError("Tunggu sebentar, unggahan foto unit masih berlangsung.");
      return;
    }

    if (!isOnline) {
      setFormError(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    const targetProjectId = fixedProjectId ?? selectedProjectId;
    if (!targetProjectId) {
      setFormError("Pilih perumahan tujuan terlebih dahulu.");
      return;
    }

    const parsed = unitListingSchema.safeParse({
      blockName: blockName.trim() || null,
      typeName,
      buildingStatus,
      unitsTotal,
      unitsAvailable,
      price: parseThousandDots(price),
      notes: notes.trim() || null,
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
            typeName: parsed.data.typeName,
            buildingStatus: parsed.data.buildingStatus,
            unitsTotal: parsed.data.unitsTotal,
            unitsAvailable: parsed.data.unitsAvailable,
            price: parsed.data.price ?? null,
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
        typeName: parsed.data.typeName,
        buildingStatus: parsed.data.buildingStatus,
        unitsTotal: parsed.data.unitsTotal,
        unitsAvailable: parsed.data.unitsAvailable,
        price: parsed.data.price ?? null,
        notes: parsed.data.notes ?? null,
      };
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
        onClose={onClose}
        title={mode === "create" ? "Tambah Unit Perum" : "Ubah Data Unit Perum"}
        maxWidth="540px"
        footer={
          <>
            <button
              type="button"
              className="vk-btn vk-btn--lg"
              disabled={submitting || uploadingPhoto}
              onClick={onClose}
            >
              Batal
            </button>
            <button
              type="submit"
              form="unit-form-modal-form"
              className="vk-btn vk-btn--primary vk-btn--lg"
              disabled={submitting || uploadingPhoto}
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
              Pilih Perumahan
            </label>
            <select
              id="uf-project"
              className="bento-select"
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              required
            >
              <option value="">Pilih perumahan...</option>
              {(projects ?? []).map((proj) => (
                <option key={proj.id} value={proj.id}>
                  {proj.name} ({proj.area})
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="bento-field">
            <label className="bento-label" htmlFor="uf-blok">
              Blok (Opsional)
            </label>
            <input
              id="uf-blok"
              className="bento-input"
              type="text"
              placeholder="Contoh: Blok A"
              value={blockName}
              onChange={(e) => setBlockName(e.target.value)}
            />
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="uf-tipe">
              Tipe Unit
            </label>
            <input
              id="uf-tipe"
              className="bento-input"
              type="text"
              placeholder="Contoh: 36/72"
              value={typeName}
              onChange={(e) => setTypeName(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="bento-field">
            <label className="bento-label" htmlFor="uf-status">
              Jenis Bangunan
            </label>
            <select
              id="uf-status"
              className="bento-select"
              value={buildingStatus}
              onChange={(e) =>
                setBuildingStatus(e.target.value as UnitItem["buildingStatus"])
              }
            >
              <option value="siap_huni">Siap Huni</option>
              <option value="indent">Indent</option>
              <option value="siap_bangun">Siap Bangun</option>
            </select>
          </div>

          <div className="bento-field">
            <label className="bento-label" htmlFor="uf-harga">
              Harga (Rp, Opsional)
            </label>
            <input
              id="uf-harga"
              className="bento-input bento-num"
              type="text"
              inputMode="numeric"
              placeholder="185.000.000"
              value={price}
              onChange={(e) => setPrice(formatThousandDots(e.target.value))}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="bento-field">
            <label className="bento-label" htmlFor="uf-total">
              Jumlah Total Unit
            </label>
            <input
              id="uf-total"
              className="bento-input bento-num"
              type="number"
              min={0}
              value={unitsTotal}
              onChange={(e) => setUnitsTotal(e.target.value)}
              required
            />
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="uf-stok">
              Stok Tersedia
            </label>
            <input
              id="uf-stok"
              className="bento-input bento-num"
              type="number"
              min={0}
              value={unitsAvailable}
              onChange={(e) => setUnitsAvailable(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="bento-field">
          <label className="bento-label" htmlFor="uf-notes">
            Catatan Unit (Opsional)
          </label>
          <input
            id="uf-notes"
            className="bento-input"
            type="text"
            placeholder="Contoh: Hook menghadap taman, bonus kanopi"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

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
                  style={{ color: "var(--vk-color-danger)" }}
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
              onClick={() => setCameraOpen(true)}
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
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(file) => {
          void processUnitFile(file);
        }}
        onFallbackFilePicker={() => {
          setCameraOpen(false);
          cameraFallbackInputRef.current?.click();
        }}
        title="Ambil Foto Tipe Unit"
      />
    </>
  );
}

export function UnitFormModal({
  open,
  onClose,
  mode,
  projectId,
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
      projects={projects}
      initialUnit={initialUnit}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}
