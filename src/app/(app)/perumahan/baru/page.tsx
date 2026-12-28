"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { Camera, ImagePlus, Map as MapIcon, Plus, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { CameraCaptureModal } from "@/components/media/CameraCaptureModal";
import { RevealCard } from "@/components/motion";
import {
  useWatermarkReminder,
  WatermarkReminderModal,
} from "@/components/settings/WatermarkReminderModal";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import {
  hasHousingType,
  toggleHousingTypeSelection,
  type HousingType,
} from "@/lib/format";
import {
  formatPropertyType,
  getAllowedPaymentMethods,
  getPropertyFormCopy,
  PROPERTY_TYPES,
  supportsHousingType,
  supportsSiteplan,
  type PropertyType,
} from "@/lib/property-type";
import { useDraftUploads } from "@/lib/draft-uploads";
import { compressAndUploadPhoto } from "@/lib/image-upload";
import { OFFLINE_MUTATION_MESSAGE, useOnlineStatus } from "@/lib/use-online-status";
import { emitRealtimeDataUpdate } from "@/lib/use-realtime-sync";
import { createProjectSchema, developerSchema } from "@/lib/validators";

interface DevOption {
  id: string;
  name: string;
}

interface CoverPhotoDraft {
  cloudinaryPublicId: string;
  url: string;
  width?: number | null;
  height?: number | null;
  previewUrl?: string;
  isWatermarked?: boolean;
}

type PaymentMethodKey = "kpr" | "cash" | "tempo";

const PAYMENT_METHOD_CHOICES: Array<{ id: PaymentMethodKey; label: string }> = [
  { id: "kpr", label: "KPR" },
  { id: "cash", label: "Cash" },
  { id: "tempo", label: "Cash Tempo" },
];

export default function PerumahanBaruPage() {
  const router = useRouter();
  const isOnline = useOnlineStatus();
  const draftUploads = useDraftUploads();
  const watermarkReminder = useWatermarkReminder({
    autoPromptOnOpen: true,
    contextLabel: "Tambah Properti",
  });

  const [developers, setDevelopers] = useState<DevOption[]>([]);
  const [loadingDevs, setLoadingDevs] = useState(true);

  const [name, setName] = useState("");
  const [developerId, setDeveloperId] = useState("");
  const [area, setArea] = useState("");
  const [address, setAddress] = useState("");
  const [mapsUrl, setMapsUrl] = useState("");
  const [hideMaps, setHideMaps] = useState(false);
  const [propertyType, setPropertyType] = useState<PropertyType>("perumahan");
  const [housingType, setHousingType] = useState<HousingType>("komersil");
  const formCopy = getPropertyFormCopy(propertyType);
  const allowedPaymentMethods = getAllowedPaymentMethods(propertyType);
  const showSiteplanSection = supportsSiteplan(propertyType);
  const [description, setDescription] = useState("");
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodKey[]>([]);
  const [paymentNotes, setPaymentNotes] = useState("");
  const [coverPhoto, setCoverPhoto] = useState<CoverPhotoDraft | null>(null);
  const [siteplanDraft, setSiteplanDraft] = useState<CoverPhotoDraft | null>(
    null
  );

  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoStatusMsg, setPhotoStatusMsg] = useState<string | null>(null);
  const [uploadingSiteplan, setUploadingSiteplan] = useState(false);
  const [siteplanStatusMsg, setSiteplanStatusMsg] = useState<string | null>(
    null
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    area?: string;
  }>({});

  const cameraFallbackInputRef = useRef<HTMLInputElement | null>(null);
  const blobUrlsRef = useRef<Set<string>>(new Set());
  const [cameraOpen, setCameraOpen] = useState(false);

  const trackBlobUrl = useCallback((url: string) => {
    if (url.startsWith("blob:")) {
      blobUrlsRef.current.add(url);
    }
    return url;
  }, []);

  const revokeBlobUrl = useCallback((url: string | null | undefined) => {
    if (!url || !url.startsWith("blob:")) return;
    blobUrlsRef.current.delete(url);
    URL.revokeObjectURL(url);
  }, []);

  useEffect(() => {
    const activeUrls = blobUrlsRef.current;
    return () => {
      for (const url of activeUrls) {
        URL.revokeObjectURL(url);
      }
      activeUrls.clear();
    };
  }, []);

  const [devModalOpen, setDevModalOpen] = useState(false);
  const [savingDev, setSavingDev] = useState(false);
  const [newDevName, setNewDevName] = useState("");
  const [newDevContact, setNewDevContact] = useState("");
  const [newDevPhone, setNewDevPhone] = useState("");
  const [devError, setDevError] = useState<string | null>(null);

  const loadDevelopers = useCallback(async () => {
    setLoadingDevs(true);
    try {
      const res = await fetch("/api/developers", { cache: "no-store" });
      const data = (await res.json()) as {
        developers?: DevOption[];
      };
      if (res.ok && data.developers) {
        setDevelopers(data.developers);
        const preselectedId =
          typeof window !== "undefined"
            ? new URLSearchParams(window.location.search).get("developerId")
            : null;
        if (
          preselectedId &&
          data.developers.some((dev) => dev.id === preselectedId)
        ) {
          setDeveloperId((current) => current || preselectedId);
        }
      }
    } catch {
      // Tetap biarkan form aktif agar user bisa coba ulang atau buat developer baru
    } finally {
      setLoadingDevs(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadDevelopers();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadDevelopers]);

  async function runProcessCoverFile(file: File) {
    if (!isOnline) {
      setErrorMsg(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    const prevPublicId = coverPhoto?.cloudinaryPublicId;
    const prevPreviewUrl = coverPhoto?.previewUrl;
    setErrorMsg(null);
    setUploadingPhoto(true);
    setPhotoStatusMsg("Mengompres foto sampul (kualitas HD hingga 2560 px)...");
    const previewUrl = trackBlobUrl(URL.createObjectURL(file));
    if (prevPreviewUrl && prevPreviewUrl !== previewUrl) {
      revokeBlobUrl(prevPreviewUrl);
    }

    setCoverPhoto({
      cloudinaryPublicId: `draft-${Date.now()}`,
      url: previewUrl,
      previewUrl,
    });

    try {
      const uploaded = await compressAndUploadPhoto({
        file,
        folder: "data-properti/covers",
        assetCategory: "property_photo",
        createPreviewUrl: true,
        onProgress: (info) => setPhotoStatusMsg(info.message),
      });
      if (uploaded.previewBlobUrl && uploaded.previewBlobUrl !== previewUrl) {
        trackBlobUrl(uploaded.previewBlobUrl);
        revokeBlobUrl(previewUrl);
      }
      draftUploads.replace(prevPublicId, uploaded.cloudinaryPublicId);
      setCoverPhoto({
        cloudinaryPublicId: uploaded.cloudinaryPublicId,
        url: uploaded.url,
        width: uploaded.width,
        height: uploaded.height,
        previewUrl: uploaded.previewBlobUrl ?? previewUrl,
        isWatermarked: Boolean(uploaded.watermarked),
      });
      setPhotoStatusMsg(
        uploaded.watermarked
          ? `Foto sampul berwatermark (${uploaded.compressedSizeKb} KB) siap disimpan.`
          : `Foto sampul terkompres (${uploaded.compressedSizeKb} KB) siap disimpan.`
      );
    } catch (err) {
      revokeBlobUrl(previewUrl);
      setCoverPhoto(null);
      setPhotoStatusMsg(null);
      setErrorMsg(
        err instanceof Error
          ? `${err.message} Isian data properti tetap terjaga.`
          : "Gagal mengunggah foto sampul. Isian data properti tetap terjaga."
      );
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function processCoverFile(file: File) {
    await watermarkReminder.guardPhotoUpload(() => runProcessCoverFile(file));
  }

  async function handlePhotoSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    await processCoverFile(file);
  }

  async function runProcessSiteplanFile(file: File) {

    if (!isOnline) {
      setErrorMsg(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    const prevPublicId = siteplanDraft?.cloudinaryPublicId;
    const prevPreviewUrl = siteplanDraft?.previewUrl;
    setErrorMsg(null);
    setUploadingSiteplan(true);
    setSiteplanStatusMsg("Mengompres gambar siteplan (HD hingga 2560 px)...");
    const previewUrl = trackBlobUrl(URL.createObjectURL(file));
    if (prevPreviewUrl && prevPreviewUrl !== previewUrl) {
      revokeBlobUrl(prevPreviewUrl);
    }
    setSiteplanDraft({
      cloudinaryPublicId: `draft-sp-${Date.now()}`,
      url: previewUrl,
      previewUrl,
    });

    try {
      const uploaded = await compressAndUploadPhoto({
        file,
        folder: "data-properti/siteplans",
        assetCategory: "siteplan",
        createPreviewUrl: true,
        onProgress: (info) => setSiteplanStatusMsg(info.message),
      });
      if (uploaded.previewBlobUrl && uploaded.previewBlobUrl !== previewUrl) {
        trackBlobUrl(uploaded.previewBlobUrl);
        revokeBlobUrl(previewUrl);
      }
      draftUploads.replace(prevPublicId, uploaded.cloudinaryPublicId);
      setSiteplanDraft({
        cloudinaryPublicId: uploaded.cloudinaryPublicId,
        url: uploaded.url,
        width: uploaded.width,
        height: uploaded.height,
        previewUrl: uploaded.previewBlobUrl ?? previewUrl,
        isWatermarked: Boolean(uploaded.watermarked),
      });
      setSiteplanStatusMsg(
        uploaded.watermarked
          ? `Siteplan berwatermark resolusi asli (${uploaded.compressedSizeKb} KB) siap disimpan.`
          : `Siteplan resolusi asli (${uploaded.compressedSizeKb} KB) siap disimpan.`
      );
    } catch (err) {
      revokeBlobUrl(previewUrl);
      setSiteplanDraft(null);
      setSiteplanStatusMsg(null);
      setErrorMsg(
        err instanceof Error
          ? `${err.message} Isian data properti tetap terjaga.`
          : "Gagal mengunggah gambar siteplan."
      );
    } finally {
      setUploadingSiteplan(false);
    }
  }

  async function handleSiteplanSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    await watermarkReminder.guardPhotoUpload(() => runProcessSiteplanFile(file));
  }

  function togglePaymentMethod(method: PaymentMethodKey) {
    setPaymentMethods((prev) =>
      prev.includes(method)
        ? prev.filter((item) => item !== method)
        : [...prev, method]
    );
  }

  async function handleQuickCreateDeveloper(event: FormEvent) {
    event.preventDefault();
    setDevError(null);

    if (!isOnline) {
      setDevError(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    const parsed = developerSchema.safeParse({
      name: newDevName,
      contactName: newDevContact,
      phone: newDevPhone,
    });
    if (!parsed.success) {
      setDevError(
        parsed.error.issues[0]?.message ?? "Periksa kembali nama developer."
      );
      return;
    }

    setSavingDev(true);
    try {
      const res = await fetch("/api/developers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const data = (await res.json()) as {
        developer?: DevOption;
        error?: string;
      };
      if (!res.ok || !data.developer) {
        setDevError(data.error ?? "Gagal menyimpan developer baru.");
        return;
      }

      const created = data.developer;
      setDevelopers((prev) => [created, ...prev]);
      setDeveloperId(created.id);
      setNewDevName("");
      setNewDevContact("");
      setNewDevPhone("");
      setDevModalOpen(false);
      emitRealtimeDataUpdate();
    } catch {
      setDevError(
        "Koneksi terputus saat menyimpan developer. Input Anda tetap terjaga, coba lagi."
      );
    } finally {
      setSavingDev(false);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMsg(null);

    if (uploadingPhoto || uploadingSiteplan) {
      setErrorMsg("Tunggu sebentar, unggahan gambar masih berlangsung.");
      return;
    }

    if (!isOnline) {
      setErrorMsg(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    const validCoverPhoto =
      coverPhoto && !coverPhoto.cloudinaryPublicId.startsWith("draft-")
        ? {
            cloudinaryPublicId: coverPhoto.cloudinaryPublicId,
            url: coverPhoto.url,
            width: coverPhoto.width ?? null,
            height: coverPhoto.height ?? null,
            sortOrder: 0,
            isCover: true,
            isWatermarked: Boolean(coverPhoto.isWatermarked),
          }
        : null;

    const validSiteplan =
      showSiteplanSection &&
      siteplanDraft &&
      !siteplanDraft.cloudinaryPublicId.startsWith("draft-")
        ? {
            cloudinaryPublicId: siteplanDraft.cloudinaryPublicId,
            url: siteplanDraft.url,
            isWatermarked: Boolean(siteplanDraft.isWatermarked),
          }
        : null;

    const nextFieldErrors: { name?: string; area?: string } = {};
    if (!name.trim()) {
      nextFieldErrors.name = "Nama properti harus diisi.";
    } else if (name.trim().length < 2) {
      nextFieldErrors.name = "Nama properti minimal 2 karakter.";
    }
    if (!area.trim()) {
      nextFieldErrors.area = "Daerah harus diisi.";
    } else if (area.trim().length < 2) {
      nextFieldErrors.area = "Daerah minimal 2 karakter.";
    }
    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setErrorMsg("Lengkapi data properti wajib yang ditandai merah.");
      return;
    }
    setFieldErrors({});

    const parsed = createProjectSchema.safeParse({
      name,
      developerId,
      area,
      address,
      mapsUrl,
      hideMaps,
      propertyType,
      housingType: supportsHousingType(propertyType) ? housingType : "komersil",
      description,
      coverPhoto: validCoverPhoto,
      siteplan: validSiteplan,
      paymentMethods: paymentMethods.filter((method) =>
        allowedPaymentMethods.includes(method)
      ),
      paymentNotes: paymentNotes.trim() || null,
    });

    if (!parsed.success) {
      setErrorMsg(
        parsed.error.issues[0]?.message ??
          "Lengkapi data properti terlebih dahulu."
      );
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const data = (await res.json()) as {
        project?: { id: string };
        error?: string;
      };
      if (!res.ok || !data.project) {
        setErrorMsg(data.error ?? "Gagal menyimpan data properti.");
        return;
      }

      draftUploads.commit();
      emitRealtimeDataUpdate();
      router.replace(`/perumahan/${data.project.id}?created=1`);
    } catch {
      setErrorMsg(
        "Koneksi terputus saat menyimpan properti. Isian Anda tetap terjaga, coba lagi."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell
      title="Tambah Properti Baru"
      subtitle="Pilih kategori (Perumahan, Kavling, atau Kontrakan) lalu kelola unit di dalamnya"
      backHref="/"
      backLabel="Kembali ke Katalog Properti"
      hideMobileNav
    >
      <form onSubmit={handleSubmit} className="bento-grid" noValidate>
        <RevealCard className="bento-tile bento-span-7" spotlight>
          <h2 className="bento-tile-title">Informasi Properti</h2>

          <div className="bento-field">
            <span className="bento-label">Kategori Properti *</span>
            <div
              className="grid grid-cols-3 gap-2"
              role="group"
              aria-label="Pilih kategori properti"
            >
              {PROPERTY_TYPES.map((typeKey) => {
                const active = propertyType === typeKey;
                return (
                  <button
                    key={typeKey}
                    type="button"
                    onClick={() => {
                      setPropertyType(typeKey);
                      const nextAllowed = getAllowedPaymentMethods(typeKey);
                      setPaymentMethods((prev) =>
                        prev.filter((method) => nextAllowed.includes(method))
                      );
                      if (!supportsSiteplan(typeKey) && siteplanDraft) {
                        if (siteplanDraft.cloudinaryPublicId) {
                          void draftUploads.discard(
                            siteplanDraft.cloudinaryPublicId
                          );
                        }
                        setSiteplanDraft(null);
                        setSiteplanStatusMsg(null);
                      }
                    }}
                    className={`vk-btn vk-btn--lg justify-center ${
                      active ? "vk-btn--primary" : ""
                    }`}
                    aria-pressed={active}
                  >
                    {formatPropertyType(typeKey)}
                  </button>
                );
              })}
            </div>
            <span className="bento-hint">
              {propertyType === "kavling"
                ? "Kavling tanah: input unit fokus pada luas tanah (LT), tanpa subsidi/komersil."
                : propertyType === "kontrakan"
                  ? "Kontrakan sewa: harga per bulan atau per tahun, status tersewa, KT & KM wajib."
                  : "Perumahan: dukung jenis Subsidi, Komersil, atau keduanya dengan spesifikasi lengkap."}
            </span>
          </div>

          <div className="bento-field">
            <label className="bento-label" htmlFor="p-nama">
              Nama Properti *
            </label>
            <input
              className={`bento-input ${
                fieldErrors.name ? "!border-[#B91C1C]" : ""
              }`}
              aria-invalid={Boolean(fieldErrors.name)}
              id="p-nama"
              name="name"
              type="text"
              placeholder={
                propertyType === "kavling"
                  ? "Contoh: Kavling Bukit Asri"
                  : propertyType === "kontrakan"
                    ? "Contoh: Kontrakan Berkah Mandiri"
                    : "Contoh: Griya Asri Cibinong"
              }
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (fieldErrors.name) {
                  setFieldErrors((prev) => ({ ...prev, name: undefined }));
                }
              }}
              required
            />
            {fieldErrors.name ? (
              <span className="bento-err" role="alert">
                {fieldErrors.name}
              </span>
            ) : null}
          </div>

          <div className="bento-field">
            <label className="bento-label" htmlFor="p-dev">
              {formCopy.developerLabel}
            </label>
            <div className="flex gap-2">
              <select
                className="bento-select"
                id="p-dev"
                name="developer_id"
                value={developerId}
                onChange={(e) => setDeveloperId(e.target.value)}
              >
                <option value="">
                  {loadingDevs
                    ? "Memuat daftar developer..."
                    : formCopy.developerEmptyOption}
                </option>
                {developers.map((dev) => (
                  <option key={dev.id} value={dev.id}>
                    {dev.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  setDevError(null);
                  setDevModalOpen(true);
                }}
                className="vk-btn vk-btn--lg shrink-0"
              >
                <Plus aria-hidden="true" />
                <span>Baru</span>
              </button>
            </div>
          </div>

          <div
            className={`grid grid-cols-1 gap-3 ${
              supportsHousingType(propertyType) ? "sm:grid-cols-2" : ""
            }`}
          >
            <div className="bento-field">
              <label className="bento-label" htmlFor="p-daerah">
                Daerah (Kota / Kecamatan) *
              </label>
              <input
                className={`bento-input ${
                  fieldErrors.area ? "!border-[#B91C1C]" : ""
                }`}
                aria-invalid={Boolean(fieldErrors.area)}
                id="p-daerah"
                name="area"
                type="text"
                placeholder="Contoh: Cibinong, Bogor"
                value={area}
                onChange={(e) => {
                  setArea(e.target.value);
                  if (fieldErrors.area) {
                    setFieldErrors((prev) => ({ ...prev, area: undefined }));
                  }
                }}
                required
              />
              {fieldErrors.area ? (
                <span className="bento-err" role="alert">
                  {fieldErrors.area}
                </span>
              ) : null}
            </div>

            {supportsHousingType(propertyType) ? (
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
                      setHousingType((prev) =>
                        toggleHousingTypeSelection(prev, "komersil")
                      )
                    }
                    className={`vk-btn vk-btn--lg ${
                      hasHousingType(housingType, "komersil")
                        ? "vk-btn--accent"
                        : ""
                    }`}
                    aria-pressed={hasHousingType(housingType, "komersil")}
                  >
                    Komersil
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setHousingType((prev) =>
                        toggleHousingTypeSelection(prev, "subsidi")
                      )
                    }
                    className={`vk-btn vk-btn--lg ${
                      hasHousingType(housingType, "subsidi")
                        ? "vk-btn--primary"
                        : ""
                    }`}
                    aria-pressed={hasHousingType(housingType, "subsidi")}
                  >
                    Subsidi
                  </button>
                </div>
                <span className="bento-hint">
                  Bisa pilih salah satu atau keduanya.
                </span>
              </div>
            ) : null}
          </div>

          <div className="bento-field">
            <label className="bento-label" htmlFor="p-alamat">
              Alamat Lengkap
            </label>
            <textarea
              className="bento-textarea"
              id="p-alamat"
              name="address"
              placeholder="Tuliskan patokan jalan utama atau stasiun terdekat..."
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>

          <div className="bento-field">
            <label className="bento-label" htmlFor="p-desc">
              Deskripsi Singkat (Opsional)
            </label>
            <textarea
              className="bento-textarea whitespace-pre-wrap"
              id="p-desc"
              name="description"
              placeholder={formCopy.descriptionPlaceholder}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </RevealCard>

        <RevealCard className="bento-tile bento-span-5" spotlight>
          <h2 className="bento-tile-title">
            Lokasi, Keterangan Pembayaran &amp; Sampul
          </h2>

          <div className="bento-field">
            <label className="bento-label" htmlFor="p-maps">
              Tautan Google Maps (Opsional)
            </label>
            <input
              className="bento-input"
              id="p-maps"
              name="maps_url"
              type="url"
              placeholder="https://maps.app.goo.gl/..."
              value={mapsUrl}
              onChange={(e) => setMapsUrl(e.target.value)}
            />
            <span className="bento-hint">
              Tautan ini dibagikan otomatis oleh agent AI saat pelanggan
              menanyakan lokasi (kecuali jika disembunyikan).
            </span>
            <label
              className="mt-2 flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#E6E1D8] bg-[#FAF8F5] px-3 py-2.5 dark:border-[#2D2924] dark:bg-[#1A1815]"
              htmlFor="p-hide-maps"
            >
              <input
                id="p-hide-maps"
                type="checkbox"
                checked={hideMaps}
                onChange={(e) => setHideMaps(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-[#0F5132]"
              />
              <span className="flex flex-col gap-0.5 text-[12.5px] leading-snug">
                <span className="font-semibold text-[#171412] dark:text-[#F5F2EC]">
                  Sembunyikan Google Maps dari klien
                </span>
                <span className="text-[#575049] dark:text-[#B5AEA3]">
                  Tautan tetap tersimpan, namun saat diklik di halaman publik akan
                  memunculkan pop-up kontak sales. Agent AI tidak akan membagikan
                  link maps dan mengirim notifikasi permintaan lokasi.
                </span>
              </span>
            </label>
          </div>

          <div className="bento-field">
            <span className="bento-label">
              {formCopy.paymentSectionLabel}
            </span>
            {allowedPaymentMethods.length > 0 ? (
              <div
                className="bento-chips max-lg:justify-end"
                role="group"
                aria-label="Keterangan metode pembayaran tersedia"
              >
                {PAYMENT_METHOD_CHOICES.filter((opt) =>
                  allowedPaymentMethods.includes(opt.id)
                ).map((opt) => {
                  const active = paymentMethods.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      className="bento-chip"
                      aria-pressed={active}
                      onClick={() => togglePaymentMethod(opt.id)}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            ) : null}
            <input
              className="bento-input"
              id="p-pay-notes"
              type="text"
              placeholder={formCopy.paymentNotesPlaceholder}
              value={paymentNotes}
              onChange={(e) => setPaymentNotes(e.target.value)}
            />
            <span className="bento-hint">
              Hanya sebagai keterangan informasi di katalog, brosur, dan agent AI.
            </span>
          </div>

          <div className="bento-field">
            <span className="bento-label">Foto Sampul Properti</span>
            <div
              className="bento-media"
              style={{ aspectRatio: "16/9" }}
              role="img"
              aria-label="Area pratinjau foto sampul"
            >
              {coverPhoto?.previewUrl || coverPhoto?.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={coverPhoto.previewUrl ?? coverPhoto.url}
                  alt="Pratinjau foto sampul properti"
                  width={480}
                  height={270}
                />
              ) : (
                <svg
                  viewBox="0 0 480 270"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <rect width="480" height="270" fill="var(--vk-color-surface-alt)" />
                  <rect
                    x="190"
                    y="92"
                    width="100"
                    height="72"
                    rx="12"
                    fill="var(--vk-color-primary-soft)"
                    stroke="var(--vk-color-primary-text)"
                    strokeWidth="3"
                  />
                  <circle
                    cx="240"
                    cy="128"
                    r="18"
                    stroke="var(--vk-color-primary-text)"
                    strokeWidth="3"
                  />
                </svg>
              )}
            </div>

            <div className="flex flex-wrap gap-2 max-lg:justify-end">
              <button
                type="button"
                className="vk-btn vk-btn--lg"
                disabled={uploadingPhoto}
                onClick={() => setCameraOpen(true)}
              >
                <Camera aria-hidden="true" />
                <span>{uploadingPhoto ? "Mengunggah..." : "Kamera"}</span>
              </button>
              <input
                ref={cameraFallbackInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                disabled={uploadingPhoto}
                onChange={handlePhotoSelect}
                className="sr-only"
                aria-hidden="true"
                tabIndex={-1}
              />
              <label
                className="vk-btn vk-btn--lg"
                aria-disabled={uploadingPhoto}
              >
                <ImagePlus aria-hidden="true" />
                <span>Galeri</span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingPhoto}
                  onChange={handlePhotoSelect}
                  className="sr-only"
                />
              </label>
              {coverPhoto ? (
                <button
                  type="button"
                  className="vk-btn vk-btn--ghost vk-btn--lg max-lg:order-first"
                  disabled={uploadingPhoto}
                  onClick={() => {
                    if (coverPhoto?.cloudinaryPublicId) {
                      void draftUploads.discard(coverPhoto.cloudinaryPublicId);
                    }
                    setCoverPhoto(null);
                    setPhotoStatusMsg(null);
                  }}
                  style={{ color: "var(--vk-color-danger-text)" }}
                >
                  <Trash2 aria-hidden="true" />
                  <span>Hapus Foto</span>
                </button>
              ) : null}
            </div>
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

          {showSiteplanSection ? (
            <div className="bento-field">
              <span className="bento-label">
                Gambar Siteplan Kawasan (Opsional)
              </span>
              {siteplanDraft?.previewUrl || siteplanDraft?.url ? (
                <div className="overflow-hidden rounded-xl border border-black/10 bg-black/[0.03] max-h-[220px]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={siteplanDraft.previewUrl ?? siteplanDraft.url}
                    alt="Pratinjau siteplan kawasan"
                    className="w-full max-h-[220px] object-contain"
                  />
                </div>
              ) : null}

              <div className="flex flex-wrap gap-2 max-lg:justify-end">
                <label
                  className="vk-btn"
                  aria-disabled={uploadingSiteplan}
                >
                  <MapIcon aria-hidden="true" />
                  <span>
                    {uploadingSiteplan
                      ? "Mengunggah..."
                      : siteplanDraft
                        ? "Ganti Siteplan"
                        : "Unggah Siteplan"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingSiteplan}
                    onChange={handleSiteplanSelect}
                    className="sr-only"
                  />
                </label>
                {siteplanDraft ? (
                  <button
                    type="button"
                    className="vk-btn vk-btn--ghost max-lg:order-first"
                    disabled={uploadingSiteplan}
                    onClick={() => {
                      if (siteplanDraft?.cloudinaryPublicId) {
                        void draftUploads.discard(siteplanDraft.cloudinaryPublicId);
                      }
                      setSiteplanDraft(null);
                      setSiteplanStatusMsg(null);
                    }}
                    style={{ color: "var(--vk-color-danger-text)" }}
                  >
                    <Trash2 aria-hidden="true" />
                    <span>Hapus Siteplan</span>
                  </button>
                ) : null}
              </div>
              {siteplanStatusMsg ? (
                <p className="bento-hint" role="status">
                  {siteplanStatusMsg}
                </p>
              ) : (
                <span className="bento-hint">{formCopy.siteplanHint}</span>
              )}
            </div>
          ) : null}

          <div>
            {saving ? (
              <div
                className="bento-banner bento-banner--info"
                data-state="loading"
                role="status"
              >
                <span>Menyimpan data properti...</span>
              </div>
            ) : null}
            {errorMsg ? (
              <div
                className="bento-banner bento-banner--err"
                data-state="error"
                role="alert"
              >
                <span>{errorMsg}</span>
              </div>
            ) : null}
          </div>
        </RevealCard>

        <div className="bento-actionbar">
          <Link
            href="/"
            onClick={() => void draftUploads.discardAll()}
            className="vk-btn vk-btn--lg sm:min-w-[96px]"
          >
            Batal
          </Link>
          <button
            type="submit"
            disabled={saving || uploadingPhoto || uploadingSiteplan}
            className="vk-btn vk-btn--primary vk-btn--lg flex-1 sm:flex-none sm:min-w-[184px] sm:px-6"
          >
            {uploadingPhoto
              ? "Mengunggah Foto..."
              : uploadingSiteplan
                ? "Mengunggah Siteplan..."
                : saving
                  ? "Menyimpan..."
                  : "Simpan Properti"}
          </button>
        </div>
      </form>

      <AccessibleModal
        open={devModalOpen}
        onClose={() => !savingDev && setDevModalOpen(false)}
        title={
          propertyType === "kontrakan"
            ? "Tambah Pemilik / Pengelola Baru"
            : "Tambah Developer Baru"
        }
      >
        <form
          onSubmit={handleQuickCreateDeveloper}
          className="vk-form-grid"
          noValidate
        >
          <div className="bento-field">
            <label className="bento-label" htmlFor="m-dev-nama">
              {propertyType === "kontrakan"
                ? "Nama Pemilik / Pengelola"
                : "Nama Developer"}
            </label>
            <input
              className="bento-input"
              id="m-dev-nama"
              type="text"
              placeholder={
                propertyType === "kontrakan"
                  ? "Contoh: Pak Budi / Pengelola Kontrakan"
                  : "Contoh: PT Graha Mulia"
              }
              value={newDevName}
              onChange={(e) => setNewDevName(e.target.value)}
              required
            />
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="m-dev-kontak">
              Nama Kontak PIC
            </label>
            <input
              className="bento-input"
              id="m-dev-kontak"
              type="text"
              placeholder="Contoh: Hendra Wijaya"
              value={newDevContact}
              onChange={(e) => setNewDevContact(e.target.value)}
            />
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="m-dev-telp">
              Nomor Telepon
            </label>
            <input
              className="bento-input"
              id="m-dev-telp"
              type="tel"
              placeholder="0812-xxxx-xxxx"
              value={newDevPhone}
              onChange={(e) => setNewDevPhone(e.target.value)}
            />
          </div>
          {devError ? (
            <p className="bento-err" role="alert">
              {devError}
            </p>
          ) : null}
          <div className="vk-modal-actions">
            <button
              type="button"
              disabled={savingDev}
              onClick={() => setDevModalOpen(false)}
              className="vk-btn vk-btn--lg"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingDev}
              className="vk-btn vk-btn--primary vk-btn--lg"
            >
              {savingDev ? "Menyimpan..." : "Simpan Developer"}
            </button>
          </div>
        </form>
      </AccessibleModal>

      <CameraCaptureModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(file) => {
          void processCoverFile(file);
        }}
        onFallbackFilePicker={() => {
          setCameraOpen(false);
          cameraFallbackInputRef.current?.click();
        }}
        title="Ambil Foto Sampul"
      />

      <WatermarkReminderModal {...watermarkReminder.modalProps} />
    </AppShell>
  );
}
