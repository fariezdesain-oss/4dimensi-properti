"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { ImagePlus, Plus, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { RevealCard, RevealSection } from "@/components/motion";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import {
  useWizardDraft,
  type WizardCoverPhotoDraft,
  type WizardUnitDraft,
} from "@/components/wizard/WizardContext";
import { formatBuildingStatus, formatRupiah } from "@/lib/format";
import { compressAndUploadPhoto } from "@/lib/image-upload";
import { unitListingSchema } from "@/lib/validators";

const BUILDING_OPTIONS = [
  { value: "siap_huni", label: "Siap Huni" },
  { value: "indent", label: "Indent" },
  { value: "siap_bangun", label: "Siap Bangun" },
] as const;

export default function PerumahanBaruLangkah2Page() {
  const router = useRouter();
  const { draft, hydrated, setUnits } = useWizardDraft();

  const [blockName, setBlockName] = useState("");
  const [typeName, setTypeName] = useState("");
  const [buildingStatus, setBuildingStatus] =
    useState<WizardUnitDraft["buildingStatus"]>("siap_huni");
  const [unitsTotal, setUnitsTotal] = useState("10");
  const [unitsAvailable, setUnitsAvailable] = useState("10");
  const [price, setPrice] = useState("");
  const [notes, setNotes] = useState("");
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [unitPhoto, setUnitPhoto] = useState<WizardCoverPhotoDraft | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoStatusMsg, setPhotoStatusMsg] = useState<string | null>(null);

  const [formError, setFormError] = useState<string | null>(null);
  const [navError, setNavError] = useState<string | null>(null);
  const [loadingNav, setLoadingNav] = useState(false);

  const [unitToDelete, setUnitToDelete] = useState<WizardUnitDraft | null>(null);

  const totalAvailableCount = draft.units.reduce(
    (sum, item) => sum + item.unitsAvailable,
    0
  );

  async function handleUnitPhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      setPhotoPreviewUrl(null);
      setUnitPhoto(null);
      setPhotoStatusMsg(null);
      return;
    }
    setFormError(null);
    setUploadingPhoto(true);
    setPhotoStatusMsg("Mengompres foto unit di browser (maks. 1200 px)...");
    const preview = URL.createObjectURL(file);
    setPhotoPreviewUrl(preview);

    try {
      const uploaded = await compressAndUploadPhoto({
        file,
        folder: "data-properti/units",
        onProgress: (info) => setPhotoStatusMsg(info.message),
      });
      setUnitPhoto({
        cloudinaryPublicId: uploaded.cloudinaryPublicId,
        url: uploaded.url,
        width: uploaded.width,
        height: uploaded.height,
        previewUrl: preview,
      });
      setPhotoStatusMsg(
        `Foto unit terkompres (${uploaded.compressedSizeKb} KB) siap disimpan.`
      );
    } catch (err) {
      setUnitPhoto(null);
      setPhotoStatusMsg(null);
      setFormError(
        err instanceof Error
          ? `${err.message} Isian data unit tetap terjaga.`
          : "Gagal mengunggah foto unit. Isian data unit tetap terjaga."
      );
    } finally {
      setUploadingPhoto(false);
      event.target.value = "";
    }
  }

  function handleAddUnit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setNavError(null);

    if (unitsTotal.trim() === "" || unitsAvailable.trim() === "") {
      setFormError("Jumlah total unit dan stok tersedia wajib diisi.");
      return;
    }

    const totalNum = Number(unitsTotal);
    const availNum = Number(unitsAvailable);
    if (Number.isFinite(totalNum) && Number.isFinite(availNum)) {
      if (availNum < 0) {
        setFormError("Stok tersedia tidak boleh kurang dari 0.");
        return;
      }
      if (availNum > totalNum) {
        setFormError(
          `Stok tersedia (${availNum}) melebihi jumlah total unit (${totalNum}). Kurangi stok tersedia agar sesuai.`
        );
        return;
      }
    }

    const parsed = unitListingSchema.safeParse({
      blockName: blockName.trim() || null,
      typeName,
      buildingStatus,
      unitsTotal,
      unitsAvailable,
      price: price.trim() === "" ? null : price,
      notes: notes.trim() || null,
    });

    if (!parsed.success) {
      setFormError(
        parsed.error.issues[0]?.message ??
          "Periksa kembali isian data unit sebelum ditambahkan."
      );
      return;
    }

    const newUnit: WizardUnitDraft = {
      localId: `unit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      blockName: parsed.data.blockName ?? "",
      typeName: parsed.data.typeName,
      buildingStatus: parsed.data.buildingStatus,
      unitsTotal: parsed.data.unitsTotal,
      unitsAvailable: parsed.data.unitsAvailable,
      price:
        parsed.data.price !== null && parsed.data.price !== undefined
          ? String(parsed.data.price)
          : "",
      notes: parsed.data.notes ?? "",
      photoPreviewUrl,
      photo: unitPhoto,
    };

    setUnits([...draft.units, newUnit]);
    setBlockName("");
    setTypeName("");
    setUnitsTotal("10");
    setUnitsAvailable("10");
    setPrice("");
    setNotes("");
    setPhotoPreviewUrl(null);
    setUnitPhoto(null);
    setPhotoStatusMsg(null);
  }

  function confirmDeleteUnit() {
    if (!unitToDelete) return;
    setUnits(draft.units.filter((item) => item.localId !== unitToDelete.localId));
    setUnitToDelete(null);
  }

  function handleNextStep() {
    setNavError(null);
    if (draft.units.length === 0) {
      setNavError(
        "Tambahkan minimal satu tipe unit terlebih dahulu sebelum lanjut ke langkah pembayaran."
      );
      return;
    }
    setLoadingNav(true);
    router.push("/perumahan/baru/pembayaran");
  }

  const step1Incomplete =
    hydrated && (!draft.name.trim() || !draft.developerId.trim() || !draft.area.trim());

  return (
    <AppShell
      title="Tambah Perumahan: Unit"
      subtitle={`Langkah 2 dari 3 · ${draft.name.trim() || "Draf Perumahan"} · Tambahkan tipe unit, stok, dan harga`}
      backHref="/perumahan/baru"
      backLabel="Kembali ke Langkah 1 Data Dasar"
      hideMobileNav
    >
      <div className="bento-grid">
        <div className="bento-span-12">
          <ol className="bento-stepper" aria-label="Tahapan tambah perumahan">
            <li className="bento-step" data-done="">
              <span className="bento-step-num">01</span>
              <span>Data Dasar</span>
            </li>
            <li className="bento-step" aria-current="step">
              <span className="bento-step-num">02</span>
              <span>Daftar Unit</span>
            </li>
            <li className="bento-step">
              <span className="bento-step-num">03</span>
              <span>Pembayaran</span>
            </li>
          </ol>
        </div>

        {step1Incomplete ? (
          <div className="bento-span-12">
            <div className="bento-banner bento-banner--warn" role="status">
              <span>
                Data dasar perumahan di Langkah 1 belum lengkap. Anda tetap bisa
                menyiapkan daftar unit sekarang, lalu lengkapi Langkah 1 sebelum
                menyimpan.
              </span>
            </div>
          </div>
        ) : null}

        <RevealSection className="bento-span-7">
          <RevealCard className="bento-tile">
            <div className="bento-tile-head">
              <div>
                <h2 className="bento-tile-title">Form Tambah Unit</h2>
                <p className="bento-muted">
                  Blok bersifat opsional. Stok tersedia tidak boleh melebihi
                  jumlah total unit, dan harga boleh dikosongkan.
                </p>
              </div>
            </div>

            <form
              onSubmit={handleAddUnit}
              style={{ display: "flex", flexDirection: "column", gap: 14 }}
              noValidate
            >
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))",
                  gap: 12,
                }}
              >
                <div className="bento-field">
                  <label className="bento-label" htmlFor="u-blok">
                    Blok (Opsional)
                  </label>
                  <input
                    className="bento-input"
                    id="u-blok"
                    name="block_name"
                    type="text"
                    placeholder="Contoh: Blok A"
                    value={blockName}
                    onChange={(e) => setBlockName(e.target.value)}
                  />
                </div>
                <div className="bento-field">
                  <label className="bento-label" htmlFor="u-tipe">
                    Tipe Unit
                  </label>
                  <input
                    className="bento-input"
                    id="u-tipe"
                    name="type_name"
                    type="text"
                    placeholder="Contoh: 36/72"
                    value={typeName}
                    onChange={(e) => setTypeName(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="bento-field">
                <span className="bento-label">Jenis Bangunan</span>
                <div
                  className="bento-chips"
                  role="group"
                  aria-label="Pilihan jenis bangunan"
                >
                  {BUILDING_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className="bento-chip"
                      aria-pressed={buildingStatus === opt.value}
                      onClick={() => setBuildingStatus(opt.value)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))",
                  gap: 12,
                }}
              >
                <div className="bento-field">
                  <label className="bento-label" htmlFor="u-total">
                    Jumlah Total
                  </label>
                  <input
                    className="bento-input bento-num"
                    id="u-total"
                    name="units_total"
                    type="number"
                    min={0}
                    step={1}
                    placeholder="15"
                    value={unitsTotal}
                    onChange={(e) => setUnitsTotal(e.target.value)}
                    required
                  />
                </div>
                <div className="bento-field">
                  <label className="bento-label" htmlFor="u-stok">
                    Stok Tersedia
                  </label>
                  <input
                    className="bento-input bento-num"
                    id="u-stok"
                    name="units_available"
                    type="number"
                    min={0}
                    step={1}
                    placeholder="6"
                    value={unitsAvailable}
                    onChange={(e) => setUnitsAvailable(e.target.value)}
                    required
                  />
                </div>
                <div className="bento-field">
                  <label className="bento-label" htmlFor="u-harga">
                    Harga (Rp, Opsional)
                  </label>
                  <input
                    className="bento-input bento-num"
                    id="u-harga"
                    name="price"
                    type="number"
                    min={0}
                    step={100000}
                    placeholder="185000000"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                  />
                </div>
              </div>

              <div className="bento-field">
                <label className="bento-label" htmlFor="u-catatan">
                  Catatan Unit (Opsional)
                </label>
                <input
                  className="bento-input"
                  id="u-catatan"
                  name="notes"
                  type="text"
                  placeholder="Contoh: Hook menghadap timur, bonus kanopi"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <div className="bento-field">
                <label className="bento-label" htmlFor="u-foto">
                  Foto Tipe Unit (Opsional)
                </label>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    flexWrap: "wrap",
                  }}
                >
                  <label className="vk-btn" htmlFor="u-foto">
                    <ImagePlus aria-hidden="true" />
                    <span>Pilih Foto Unit</span>
                  </label>
                  <input
                    id="u-foto"
                    name="unit_photo"
                    type="file"
                    accept="image/*"
                    onChange={handleUnitPhotoChange}
                    disabled={uploadingPhoto}
                    style={{ position: "absolute", opacity: 0, width: 1, height: 1 }}
                  />
                  {unitPhoto ? (
                    <span className="bento-badge bento-badge--ok">
                      Foto unit siap tersimpan
                    </span>
                  ) : photoPreviewUrl ? (
                    <span className="bento-badge bento-badge--warn">
                      {photoStatusMsg ?? "Memproses foto..."}
                    </span>
                  ) : (
                    <span className="bento-hint">
                      {photoStatusMsg ??
                        "Otomatis dikompres ke lebar maks. 1200 px sebelum diunggah."}
                    </span>
                  )}
                </div>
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

              <button type="submit" className="vk-btn vk-btn--ink vk-btn--lg">
                <Plus aria-hidden="true" />
                <span>Tambah Unit ke Daftar</span>
              </button>
            </form>
          </RevealCard>
        </RevealSection>

        <RevealSection className="bento-span-5">
          <RevealCard className="bento-tile">
            <div className="bento-tile-head">
              <div>
                <h2 className="bento-tile-title">Unit Ditambahkan</h2>
                <p className="bento-muted">
                  {draft.units.length} kelompok unit · {totalAvailableCount} unit
                  tersedia
                </p>
              </div>
              <span className="bento-badge bento-badge--subsidi">Draf</span>
            </div>

            {!hydrated || loadingNav ? (
              <div
                className="bento-banner bento-banner--info"
                data-state="loading"
                role="status"
              >
                <span>
                  {loadingNav
                    ? "Membuka langkah pembayaran..."
                    : "Memuat draf daftar unit dari penyimpanan sementara..."}
                </span>
              </div>
            ) : null}

            {hydrated && draft.units.length === 0 ? (
              <div className="bento-state" data-state="empty">
                <strong>Belum ada unit yang ditambahkan</strong>
                <p className="bento-muted">
                  Isi minimal satu tipe unit di formulir sebelah kiri agar
                  perumahan bisa dilanjutkan ke langkah pembayaran.
                </p>
              </div>
            ) : null}

            {hydrated && draft.units.length > 0 ? (
              <div>
                {draft.units.map((unit) => (
                  <div key={unit.localId} className="bento-row">
                    <div>
                      <strong>
                        {unit.blockName
                          ? `${unit.blockName} · Tipe ${unit.typeName}`
                          : `Tipe ${unit.typeName}`}
                      </strong>
                      <p className="bento-muted">
                        {formatBuildingStatus(unit.buildingStatus)} ·{" "}
                        <span className="bento-num">
                          {unit.unitsAvailable} / {unit.unitsTotal}
                        </span>{" "}
                        unit
                      </p>
                      {unit.notes ? (
                        <p className="bento-hint" style={{ margin: "2px 0 0" }}>
                          {unit.notes}
                        </p>
                      ) : null}
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div className="bento-num">
                        {formatRupiah(unit.price ? Number(unit.price) : null)}
                      </div>
                      <button
                        type="button"
                        onClick={() => setUnitToDelete(unit)}
                        className="vk-btn vk-btn--ghost"
                        style={{
                          minHeight: 36,
                          padding: "0 10px",
                          color: "var(--vk-color-danger)",
                        }}
                      >
                        <Trash2 aria-hidden="true" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            {navError ? (
              <div
                className="bento-banner bento-banner--err"
                data-state="error"
                role="alert"
              >
                <span>{navError}</span>
              </div>
            ) : null}
          </RevealCard>
        </RevealSection>
      </div>

      <div className="bento-actionbar">
        <Link href="/perumahan/baru" className="vk-btn vk-btn--lg">
          Kembali ke Langkah 1
        </Link>
        <button
          type="button"
          onClick={handleNextStep}
          disabled={!hydrated || loadingNav}
          className="vk-btn vk-btn--primary vk-btn--lg"
          style={{ flex: 1 }}
        >
          {loadingNav
            ? "Melanjutkan..."
            : "Lanjut ke Langkah 3: Pembayaran"}
        </button>
      </div>

      <AccessibleModal
        open={Boolean(unitToDelete)}
        onClose={() => setUnitToDelete(null)}
        title="Hapus Unit dari Draf?"
      >
        <p className="bento-muted">
          Unit{" "}
          <strong>
            {unitToDelete?.blockName
              ? `${unitToDelete.blockName} · Tipe ${unitToDelete.typeName}`
              : `Tipe ${unitToDelete?.typeName ?? ""}`}
          </strong>{" "}
          akan dihapus dari daftar sementara sebelum perumahan disimpan.
        </p>
        <div className="vk-modal-actions">
          <button
            type="button"
            className="vk-btn"
            onClick={() => setUnitToDelete(null)}
          >
            Batal
          </button>
          <button
            type="button"
            className="vk-btn vk-btn--danger"
            onClick={confirmDeleteUnit}
          >
            Hapus dari Draf
          </button>
        </div>
      </AccessibleModal>
    </AppShell>
  );
}

