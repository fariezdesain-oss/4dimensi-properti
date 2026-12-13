"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { Camera, ImagePlus, Plus } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { RevealCard, RevealSection } from "@/components/motion";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import { useWizardDraft } from "@/components/wizard/WizardContext";
import { developerSchema, projectSchema } from "@/lib/validators";

interface DevOption {
  id: string;
  name: string;
}

export default function PerumahanBaruLangkah1Page() {
  const router = useRouter();
  const { draft, updateStep1 } = useWizardDraft();
  const [developers, setDevelopers] = useState<DevOption[]>([]);
  const [loadingDevs, setLoadingDevs] = useState(true);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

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
        error?: string;
      };
      if (res.ok && data.developers) {
        setDevelopers(data.developers);
      }
    } catch {
      // Tetap biarkan input form terjaga; sales bisa tambah developer cepat atau coba ulang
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

  function handlePhotoSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const previewUrl = URL.createObjectURL(file);
    updateStep1({
      coverPhoto: {
        cloudinaryPublicId: `draft-${Date.now()}`,
        url: previewUrl,
        previewUrl,
      },
    });
  }

  async function handleQuickCreateDeveloper(event: FormEvent) {
    event.preventDefault();
    setDevError(null);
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
      updateStep1({ developerId: created.id, developerName: created.name });
      setNewDevName("");
      setNewDevContact("");
      setNewDevPhone("");
      setDevModalOpen(false);
    } catch {
      setDevError(
        "Koneksi terputus saat menyimpan developer. Input Anda tetap terjaga, coba lagi."
      );
    } finally {
      setSavingDev(false);
    }
  }

  function handleNext(event: FormEvent) {
    event.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const parsed = projectSchema.safeParse({
      name: draft.name,
      developerId: draft.developerId,
      area: draft.area,
      address: draft.address,
      mapsUrl: draft.mapsUrl,
      housingType: draft.housingType,
      description: draft.description,
    });

    if (!parsed.success) {
      setErrorMsg(
        parsed.error.issues[0]?.message ??
          "Lengkapi data dasar perumahan terlebih dahulu."
      );
      return;
    }

    setLoading(true);
    setSuccessMsg(
      "Data dasar tersimpan. Lanjutkan ke penambahan daftar unit."
    );
    router.push("/perumahan/baru/unit");
  }

  return (
    <AppShell
      title="Tambah Perumahan: Data Dasar"
      subtitle="Langkah 1 dari 3 · Identitas perumahan, developer, lokasi Maps, dan foto sampul"
      backHref="/"
      backLabel="Batal dan kembali ke Katalog Perumahan"
      hideMobileNav
    >
      <form onSubmit={handleNext} className="bento-grid pb-20" noValidate>
        <div className="bento-span-12">
          <ol className="bento-stepper" aria-label="Tahapan tambah perumahan">
            <li className="bento-step" aria-current="step">
              <span className="bento-step-num">01</span>
              <span>Data Dasar</span>
            </li>
            <li className="bento-step">
              <span className="bento-step-num">02</span>
              <span>Daftar Unit</span>
            </li>
            <li className="bento-step">
              <span className="bento-step-num">03</span>
              <span>Pembayaran</span>
            </li>
          </ol>
        </div>

        <RevealCard className="bento-tile bento-span-7" spotlight>
          <h2 className="bento-tile-title">Informasi Perumahan</h2>

          <div className="bento-field">
            <label className="bento-label" htmlFor="p-nama">
              Nama Perumahan
            </label>
            <input
              className="bento-input"
              id="p-nama"
              name="name"
              type="text"
              placeholder="Contoh: Griya Asri Cibinong"
              value={draft.name}
              onChange={(e) => updateStep1({ name: e.target.value })}
              required
            />
          </div>

          <div className="bento-field">
            <label className="bento-label" htmlFor="p-dev">
              Developer
            </label>
            <div className="flex gap-2">
              <select
                className="bento-select"
                id="p-dev"
                name="developer_id"
                value={draft.developerId}
                onChange={(e) => {
                  const dev = developers.find((d) => d.id === e.target.value);
                  updateStep1({
                    developerId: e.target.value,
                    developerName: dev?.name ?? "",
                  });
                }}
                required
              >
                <option value="">
                  {loadingDevs
                    ? "Memuat daftar developer..."
                    : "Pilih developer..."}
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
                className="vk-btn shrink-0"
              >
                <Plus aria-hidden="true" />
                <span>Baru</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="bento-field">
              <label className="bento-label" htmlFor="p-daerah">
                Daerah (Kota / Kecamatan)
              </label>
              <input
                className="bento-input"
                id="p-daerah"
                name="area"
                type="text"
                placeholder="Contoh: Cibinong, Bogor"
                value={draft.area}
                onChange={(e) => updateStep1({ area: e.target.value })}
                required
              />
            </div>

            <div className="bento-field">
              <span className="bento-label">Jenis Perumahan</span>
              <div
                className="grid grid-cols-2 gap-2"
                role="group"
                aria-label="Pilih jenis perumahan"
              >
                <button
                  type="button"
                  onClick={() => updateStep1({ housingType: "subsidi" })}
                  className={`vk-btn vk-btn--lg ${
                    draft.housingType === "subsidi" ? "vk-btn--primary" : ""
                  }`}
                  aria-pressed={draft.housingType === "subsidi"}
                >
                  Subsidi
                </button>
                <button
                  type="button"
                  onClick={() => updateStep1({ housingType: "komersil" })}
                  className={`vk-btn vk-btn--lg ${
                    draft.housingType === "komersil" ? "vk-btn--accent" : ""
                  }`}
                  aria-pressed={draft.housingType === "komersil"}
                >
                  Komersil
                </button>
              </div>
            </div>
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
              value={draft.address}
              onChange={(e) => updateStep1({ address: e.target.value })}
            />
          </div>
        </RevealCard>

        <RevealCard className="bento-tile bento-span-5" spotlight>
          <h2 className="bento-tile-title">
            Lokasi Google Maps &amp; Foto Sampul
          </h2>

          <div className="bento-field">
            <label className="bento-label" htmlFor="p-maps">
              Tautan Google Maps
            </label>
            <input
              className="bento-input"
              id="p-maps"
              name="maps_url"
              type="url"
              placeholder="https://maps.app.goo.gl/..."
              value={draft.mapsUrl}
              onChange={(e) => updateStep1({ mapsUrl: e.target.value })}
            />
            <span className="bento-hint">
              Tautan ini dibagikan otomatis oleh agent AI saat pelanggan
              menanyakan lokasi.
            </span>
          </div>

          <div className="bento-field">
            <span className="bento-label">Foto Sampul Perumahan</span>
            <div
              className="bento-media"
              style={{ aspectRatio: "16/9" }}
              role="img"
              aria-label="Area pratinjau foto sampul"
            >
              {draft.coverPhoto?.previewUrl || draft.coverPhoto?.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={draft.coverPhoto.previewUrl ?? draft.coverPhoto.url}
                  alt="Pratinjau foto sampul perumahan"
                  width={480}
                  height={270}
                />
              ) : (
                <svg
                  viewBox="0 0 480 270"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <rect width="480" height="270" fill="#EFF6FF" />
                  <rect
                    x="190"
                    y="92"
                    width="100"
                    height="72"
                    rx="12"
                    fill="#DBEAFE"
                    stroke="#1D4ED8"
                    strokeWidth="3"
                  />
                  <circle
                    cx="240"
                    cy="128"
                    r="18"
                    stroke="#1D4ED8"
                    strokeWidth="3"
                  />
                </svg>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="vk-btn vk-btn--lg cursor-pointer">
                <Camera aria-hidden="true" />
                <span>Kamera</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoSelect}
                  className="sr-only"
                />
              </label>
              <label className="vk-btn vk-btn--lg cursor-pointer">
                <ImagePlus aria-hidden="true" />
                <span>Galeri</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoSelect}
                  className="sr-only"
                />
              </label>
            </div>
            <span className="bento-hint">
              Otomatis dikompres di browser (maks. 1200 px) sebelum diunggah ke
              Cloudinary.
            </span>
          </div>

          <RevealSection>
            {loading ? (
              <div
                className="bento-banner bento-banner--info"
                data-state="loading"
                role="status"
              >
                <span>Menyiapkan draf langkah 1...</span>
              </div>
            ) : null}
            {successMsg ? (
              <div
                className="bento-banner bento-banner--ok"
                data-state="success"
                role="status"
              >
                <span>{successMsg}</span>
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
          </RevealSection>
        </RevealCard>

        <div className="bento-actionbar">
          <Link href="/" className="vk-btn vk-btn--lg">
            Batal
          </Link>
          <button
            type="submit"
            disabled={loading}
            className="vk-btn vk-btn--primary vk-btn--lg flex-1"
          >
            Lanjut ke Langkah 2: Unit
          </button>
        </div>
      </form>

      <AccessibleModal
        open={devModalOpen}
        onClose={() => !savingDev && setDevModalOpen(false)}
        title="Tambah Developer Baru"
      >
        <form
          onSubmit={handleQuickCreateDeveloper}
          className="vk-form-grid"
          noValidate
        >
          <div className="bento-field">
            <label className="bento-label" htmlFor="m-dev-nama">
              Nama Developer
            </label>
            <input
              className="bento-input"
              id="m-dev-nama"
              type="text"
              placeholder="Contoh: PT Graha Mulia"
              value={newDevName}
              onChange={(e) => setNewDevName(e.target.value)}
              required
            />
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="m-dev-pic">
              Nama Kontak (PIC)
            </label>
            <input
              className="bento-input"
              id="m-dev-pic"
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
              className="vk-btn"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingDev}
              className="vk-btn vk-btn--primary"
            >
              {savingDev ? "Menyimpan..." : "Simpan Developer"}
            </button>
          </div>
        </form>
      </AccessibleModal>
    </AppShell>
  );
}
