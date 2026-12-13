"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ExternalLink, MapPin } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { RevealCard, RevealSection } from "@/components/motion";
import { ProjectCoverArtwork } from "@/components/perumahan/ProjectCoverArtwork";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import {
  formatBuildingStatus,
  formatPaymentMethod,
  formatRupiah,
} from "@/lib/format";
import { projectSchema } from "@/lib/validators";

interface ProjectDetailData {
  id: string;
  name: string;
  developerId: string;
  developerName: string;
  area: string;
  address: string | null;
  mapsUrl: string | null;
  housingType: "subsidi" | "komersil";
  status: "active" | "sold_out";
  description: string | null;
  updatedByName: string | null;
  coverUrl: string | null;
  photos: Array<{ id: string; url: string }>;
  units: Array<{
    id: string;
    blockName: string | null;
    typeName: string;
    buildingStatus: "siap_huni" | "indent" | "siap_bangun";
    unitsTotal: number;
    unitsAvailable: number;
    price: number | null;
  }>;
  payments: Array<{
    id: string;
    method: "kpr" | "cash" | "tempo";
    downPayment: number | null;
    tenorMonths: number | null;
    installmentEstimate: number | null;
    notes: string | null;
  }>;
}

export default function DetailPerumahanPage() {
  const params = useParams<{ id: string }>();
  const projectId = params?.id ?? "";

  const [detail, setDetail] = useState<ProjectDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);

  const [editName, setEditName] = useState("");
  const [editArea, setEditArea] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editMapsUrl, setEditMapsUrl] = useState("");
  const [editHousingType, setEditHousingType] = useState<"subsidi" | "komersil">(
    "subsidi"
  );
  const [editStatus, setEditStatus] = useState<"active" | "sold_out">(
    "active"
  );
  const [editDescription, setEditDescription] = useState("");
  const [editError, setEditError] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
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
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadDetail();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadDetail]);

  function openEditModal() {
    if (!detail) return;
    setEditName(detail.name);
    setEditArea(detail.area);
    setEditAddress(detail.address ?? "");
    setEditMapsUrl(detail.mapsUrl ?? "");
    setEditHousingType(detail.housingType);
    setEditStatus(detail.status);
    setEditDescription(detail.description ?? "");
    setEditError(null);
    setEditOpen(true);
  }

  async function handleSaveEdit(event: FormEvent) {
    event.preventDefault();
    if (!detail) return;
    setEditError(null);

    const parsed = projectSchema.safeParse({
      name: editName,
      developerId: detail.developerId,
      area: editArea,
      address: editAddress,
      mapsUrl: editMapsUrl,
      housingType: editHousingType,
      status: editStatus,
      description: editDescription,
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

  const units = detail?.units ?? [];
  const payments = detail?.payments ?? [];
  const totalAvailable = units.reduce((sum, u) => sum + u.unitsAvailable, 0);
  const totalUnits = units.reduce((sum, u) => sum + u.unitsTotal, 0);
  const pricedUnits = units
    .map((u) => u.price)
    .filter((p): p is number => typeof p === "number" && p > 0);
  const minPrice = pricedUnits.length > 0 ? Math.min(...pricedUnits) : null;

  return (
    <AppShell
      title={detail?.name ?? "Detail Perumahan"}
      subtitle={
        detail
          ? `${detail.area} · ${detail.developerName}`
          : "Memuat informasi perumahan"
      }
      backHref="/"
      backLabel="Kembali ke Katalog Perumahan"
      actions={
        detail ? (
          <>
            <Link href={`/perumahan/${projectId}/brosur`} className="vk-btn">
              Buka Brosur
            </Link>
            <button type="button" onClick={openEditModal} className="vk-btn">
              Ubah Data
            </button>
            <Link
              href={`/perumahan/${projectId}/unit`}
              className="vk-btn vk-btn--primary"
            >
              Kelola Unit
            </Link>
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
            Mengambil stok unit dan tautan thumbnail terbaru dari server...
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

      {detail ? (
        <>
          <div className="bento-grid">
            <RevealCard
              className="bento-tile bento-tile--flush bento-span-7 vk-card"
              spotlight
            >
              <ProjectCoverArtwork
                housingType={detail.housingType}
                status={detail.status}
                name={detail.name}
                coverUrl={detail.coverUrl}
              />
              <div className="bento-pad">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap gap-2">
                    <span
                      className={`bento-badge ${
                        detail.housingType === "subsidi"
                          ? "bento-badge--subsidi"
                          : "bento-badge--komersil"
                      }`}
                    >
                      {detail.housingType === "subsidi"
                        ? "Subsidi"
                        : "Komersil"}
                    </span>
                    <span
                      className={`bento-badge ${
                        detail.status === "sold_out"
                          ? "bento-badge--danger"
                          : "bento-badge--ok"
                      }`}
                    >
                      {detail.status === "sold_out"
                        ? "Habis Terjual"
                        : "Aktif Dijual"}
                    </span>
                  </div>
                  <Link
                    href={`/perumahan/${projectId}/foto`}
                    className="vk-btn"
                  >
                    Kelola {detail.photos.length} Foto
                  </Link>
                </div>
                {detail.description ? (
                  <p className="bento-muted">{detail.description}</p>
                ) : null}
              </div>
            </RevealCard>

            <RevealCard
              className="bento-tile bento-tile--ink bento-span-5"
              spotlight
            >
              <div className="bento-tile-head">
                <span className="bento-badge bento-badge--ink">
                  Status Stok &amp; Lokasi
                </span>
                <span className="bento-muted" style={{ fontSize: "12px" }}>
                  Diperbarui: {detail.updatedByName ?? "Tim Sales"}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="bento-kpi" style={{ color: "#FFFFFF" }}>
                    {totalAvailable}
                  </p>
                  <p className="bento-muted">
                    Unit tersedia dari {totalUnits}
                  </p>
                </div>
                <div>
                  <p
                    className="bento-kpi"
                    style={{ color: "#FFFFFF", fontSize: "24px" }}
                  >
                    {formatRupiah(minPrice)}
                  </p>
                  <p className="bento-muted">Harga mulai</p>
                </div>
              </div>
              <div
                className="flex flex-col gap-2 pt-3"
                style={{ borderTop: "1px solid rgba(255,255,255,0.18)" }}
              >
                <p
                  className="bento-muted flex items-start gap-1.5"
                  style={{ color: "#EFF6FF" }}
                >
                  <MapPin
                    size={16}
                    className="mt-1 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{detail.address || detail.area}</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {detail.mapsUrl ? (
                    <a
                      href={detail.mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="vk-btn vk-btn--primary"
                    >
                      <span>Buka di Google Maps</span>
                      <ExternalLink aria-hidden="true" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={openEditModal}
                      className="vk-btn"
                    >
                      Tambah Tautan Maps
                    </button>
                  )}
                  <Link href="/riwayat" className="vk-btn">
                    Riwayat Perubahan
                  </Link>
                </div>
              </div>
            </RevealCard>
          </div>

          <RevealSection className="bento-grid mt-4" refreshKey={units.length}>
            <RevealCard className="bento-tile bento-span-7" spotlight>
              <div className="bento-tile-head">
                <div>
                  <h2 className="bento-tile-title">Ringkasan Unit Tersedia</h2>
                  <p className="bento-muted">
                    Ketuk Kelola Unit untuk mencatat unit terjual atau tambah
                    tipe baru.
                  </p>
                </div>
                <Link href={`/perumahan/${projectId}/unit`} className="vk-btn">
                  Semua Unit
                </Link>
              </div>

              {units.length === 0 ? (
                <div className="bento-state">
                  <p className="bento-muted">
                    Belum ada tipe unit yang dicatat untuk perumahan ini.
                  </p>
                  <Link
                    href={`/perumahan/${projectId}/unit`}
                    className="vk-btn vk-btn--primary"
                  >
                    Tambah Unit Pertama
                  </Link>
                </div>
              ) : (
                <div>
                  {units.map((unit) => {
                    const lowStock =
                      unit.unitsAvailable > 0 && unit.unitsAvailable <= 3;
                    const soldOut = unit.unitsAvailable === 0;
                    return (
                      <div key={unit.id} className="bento-row">
                        <div>
                          <strong>
                            {unit.blockName ? `${unit.blockName} · ` : ""}
                            {unit.typeName}
                          </strong>
                          <p className="bento-muted">
                            {formatBuildingStatus(unit.buildingStatus)} · Sisa{" "}
                            {unit.unitsAvailable} dari {unit.unitsTotal} unit
                          </p>
                        </div>
                        <div className="text-right">
                          <div className="bento-num">
                            {formatRupiah(unit.price)}
                          </div>
                          <span
                            className={`bento-badge ${
                              soldOut
                                ? "bento-badge--danger"
                                : lowStock
                                  ? "bento-badge--warn"
                                  : "bento-badge--ok"
                            }`}
                          >
                            {soldOut
                              ? "Habis"
                              : lowStock
                                ? "Stok Menipis"
                                : "Tersedia"}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </RevealCard>

            <RevealCard className="bento-tile bento-span-5" spotlight>
              <div className="bento-tile-head">
                <h2 className="bento-tile-title">Metode Pembayaran</h2>
                <Link
                  href={`/perumahan/${projectId}/unit`}
                  className="vk-btn !min-h-[36px] !px-3"
                >
                  Atur
                </Link>
              </div>
              {payments.length === 0 ? (
                <p className="bento-muted">
                  Belum ada metode pembayaran ditambahkan.
                </p>
              ) : (
                <div>
                  {payments.map((pay) => (
                    <div key={pay.id} className="bento-row">
                      <div>
                        <strong>{formatPaymentMethod(pay.method)}</strong>
                        <p className="bento-muted">
                          {[
                            pay.downPayment !== null
                              ? `DP ${formatRupiah(pay.downPayment)}`
                              : null,
                            pay.tenorMonths
                              ? `Tenor ${pay.tenorMonths} bulan`
                              : null,
                            pay.notes,
                          ]
                            .filter(Boolean)
                            .join(" · ") || "Sesuai ketentuan developer"}
                        </p>
                      </div>
                      {pay.installmentEstimate ? (
                        <span className="bento-num">
                          ~{formatRupiah(pay.installmentEstimate)}/bln
                        </span>
                      ) : (
                        <span className="bento-badge bento-badge--ok">
                          Aktif
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </RevealCard>
          </RevealSection>
        </>
      ) : null}

      <AccessibleModal
        open={editOpen}
        onClose={() => !saving && setEditOpen(false)}
        title="Ubah Data Perumahan"
      >
        <form onSubmit={handleSaveEdit} className="vk-form-grid" noValidate>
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
              <label className="bento-label" htmlFor="edit-proj-type">
                Jenis
              </label>
              <select
                id="edit-proj-type"
                className="bento-select"
                value={editHousingType}
                onChange={(e) =>
                  setEditHousingType(
                    e.target.value as "subsidi" | "komersil"
                  )
                }
              >
                <option value="subsidi">Subsidi</option>
                <option value="komersil">Komersil</option>
              </select>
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
              Tautan Google Maps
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
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="edit-proj-desc">
              Deskripsi Singkat
            </label>
            <textarea
              id="edit-proj-desc"
              className="bento-textarea"
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
            />
          </div>
          {editError ? (
            <p className="bento-err" role="alert">
              {editError}
            </p>
          ) : null}
          <div className="vk-modal-actions">
            <button
              type="button"
              disabled={saving}
              onClick={() => setEditOpen(false)}
              className="vk-btn"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="vk-btn vk-btn--primary"
            >
              {saving ? "Menyimpan..." : "Simpan Perubahan"}
            </button>
          </div>
        </form>
      </AccessibleModal>
    </AppShell>
  );
}
