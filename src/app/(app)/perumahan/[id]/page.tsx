"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ExternalLink, MapPin, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { RevealCard } from "@/components/motion";
import { ProjectCoverArtwork } from "@/components/perumahan/ProjectCoverArtwork";
import { ProjectUnitsPanel } from "@/components/perumahan/ProjectUnitsPanel";
import type { UnitItem } from "@/components/perumahan/UnitFormModal";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import { formatPaymentMethod, formatRupiah } from "@/lib/format";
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
  housingType: "subsidi" | "komersil";
  status: "active" | "sold_out";
  description: string | null;
  updatedByName: string | null;
  coverUrl: string | null;
  photos: Array<{ id: string; url: string }>;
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

  const [editName, setEditName] = useState("");
  const [editDeveloperId, setEditDeveloperId] = useState("");
  const [editArea, setEditArea] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editMapsUrl, setEditMapsUrl] = useState("");
  const [editHousingType, setEditHousingType] = useState<"subsidi" | "komersil">(
    "komersil"
  );
  const [editStatus, setEditStatus] = useState<"active" | "sold_out">(
    "active"
  );
  const [editDescription, setEditDescription] = useState("");
  const [editPaymentMethods, setEditPaymentMethods] = useState<
    PaymentMethodKey[]
  >([]);
  const [editPaymentNotes, setEditPaymentNotes] = useState("");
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

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (typeof window !== "undefined") {
        const sp = new URLSearchParams(window.location.search);
        if (sp.get("created") === "1") {
          setStatusMsg(
            "Perumahan berhasil disimpan. Tambahkan unit perum pertama di bawah ini."
          );
          window.history.replaceState(null, "", window.location.pathname);
        }
      }
      void loadDetail();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadDetail]);

  function openEditModal() {
    if (!detail) return;
    setEditName(detail.name);
    setEditDeveloperId(detail.developerId ?? "");
    setEditArea(detail.area);
    setEditAddress(detail.address ?? "");
    setEditMapsUrl(detail.mapsUrl ?? "");
    setEditHousingType(detail.housingType);
    setEditStatus(detail.status);
    setEditDescription(detail.description ?? "");
    setEditPaymentMethods(
      Array.from(new Set(detail.payments.map((p) => p.method)))
    );
    setEditPaymentNotes(
      detail.payments.find((p) => p.notes)?.notes ?? ""
    );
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

  async function handleSaveEdit(event: FormEvent) {
    event.preventDefault();
    if (!detail) return;
    setEditError(null);

    if (!isOnline) {
      setEditError(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    const parsed = updateProjectSchema.safeParse({
      name: editName,
      developerId: editDeveloperId || null,
      area: editArea,
      address: editAddress,
      mapsUrl: editMapsUrl,
      housingType: editHousingType,
      status: editStatus,
      description: editDescription,
      paymentMethods: editPaymentMethods,
      paymentNotes: editPaymentNotes.trim() || null,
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

  const units = detail?.units ?? [];
  const payments = detail?.payments ?? [];
  const uniqueMethods = Array.from(new Set(payments.map((p) => p.method)));
  const paymentNoteText = payments.find((p) => p.notes)?.notes ?? null;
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
            <Link href={`/perumahan/${projectId}/brosur`} className="vk-btn">
              Buka Brosur
            </Link>
            <button type="button" onClick={openEditModal} className="vk-btn">
              Ubah Data
            </button>
            <button
              type="button"
              onClick={() => {
                setDeleteError(null);
                setDeleteOpen(true);
              }}
              className="vk-btn vk-btn--ghost"
              style={{ color: "var(--vk-color-danger)" }}
            >
              <Trash2 aria-hidden="true" />
              <span>Hapus</span>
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
                  <p className="bento-muted whitespace-pre-wrap break-words">
                    {detail.description}
                  </p>
                ) : null}

                <div
                  className="flex flex-col gap-1.5 pt-2"
                  style={{ borderTop: "1px solid var(--vk-color-border)" }}
                >
                  <span className="bento-meta-label">
                    Keterangan Metode Pembayaran
                  </span>
                  {uniqueMethods.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {uniqueMethods.map((method) => (
                        <span key={method} className="bento-badge">
                          {formatPaymentMethod(method)}
                        </span>
                      ))}
                      {paymentNoteText ? (
                        <span className="bento-hint" style={{ margin: 0 }}>
                          {paymentNoteText}
                        </span>
                      ) : null}
                    </div>
                  ) : (
                    <span className="bento-hint">
                      {paymentNoteText ??
                        "Belum ada keterangan metode pembayaran. Klik Ubah Data untuk menambahkan."}
                    </span>
                  )}
                </div>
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
                    {units.length === 0
                      ? "Belum ada unit dicatat"
                      : `Unit tersedia dari ${totalUnits}`}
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
                  style={{ color: "var(--vk-ink-muted)" }}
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

          <section className="mt-4">
            <ProjectUnitsPanel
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
          </section>
        </>
      ) : null}

      <AccessibleModal
        open={editOpen}
        onClose={() => !saving && setEditOpen(false)}
        title="Ubah Data Perumahan"
        maxWidth="540px"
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
                <option value="komersil">Komersil</option>
                <option value="subsidi">Subsidi</option>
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
          {editError ? (
            <p className="bento-err" role="alert">
              {editError}
            </p>
          ) : null}
          <div className="vk-modal-actions" style={{ flexWrap: "wrap" }}>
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
              disabled={saving}
              className="vk-btn vk-btn--primary vk-btn--lg"
            >
              {saving ? "Menyimpan..." : "Simpan Perubahan"}
            </button>
          </div>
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
    </AppShell>
  );
}
