"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  History,
  MinusCircle,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { RevealCard, RevealSection } from "@/components/motion";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import { formatBuildingStatus, formatRupiah } from "@/lib/format";
import { OFFLINE_MUTATION_MESSAGE, useOnlineStatus } from "@/lib/use-online-status";
import { unitListingSchema } from "@/lib/validators";

interface UnitItem {
  id: string;
  blockName: string | null;
  typeName: string;
  buildingStatus: "siap_huni" | "indent" | "siap_bangun";
  unitsTotal: number;
  unitsAvailable: number;
  price: number | null;
  notes?: string | null;
}

const SAMPLE_UNITS: UnitItem[] = [
  {
    id: "sample-unit-1",
    blockName: "Blok A",
    typeName: "36/72",
    buildingStatus: "siap_huni",
    unitsTotal: 15,
    unitsAvailable: 6,
    price: 185000000,
    notes: "Dekat gerbang utama dan taman bermain.",
  },
  {
    id: "sample-unit-2",
    blockName: "Blok B",
    typeName: "36/84 Hook",
    buildingStatus: "indent",
    unitsTotal: 5,
    unitsAvailable: 2,
    price: 215000000,
    notes: "Sisa kavling sudut, estimasi serah terima 3 bulan.",
  },
];

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function KelolaUnitPage() {
  const params = useParams<{ id: string }>();
  const projectId = params?.id ?? "contoh";
  const isOnline = useOnlineStatus();

  const [projectName, setProjectName] = useState("Perumahan");
  const [units, setUnits] = useState<UnitItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [mutating, setMutating] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [lastActivityNote, setLastActivityNote] = useState<string>(
    "Ketuk Terjual 1 Unit pada unit yang laku. Pelaku konfirmasi dan waktu tercatat otomatis."
  );

  // Modals
  const [addOpen, setAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<UnitItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UnitItem | null>(null);
  const [soldTarget, setSoldTarget] = useState<UnitItem | null>(null);
  const [undoTarget, setUndoTarget] = useState<UnitItem | null>(null);

  // Add/Edit form states
  const [formBlock, setFormBlock] = useState("");
  const [formType, setFormType] = useState("");
  const [formBuilding, setFormBuilding] =
    useState<UnitItem["buildingStatus"]>("siap_huni");
  const [formTotal, setFormTotal] = useState("10");
  const [formAvailable, setFormAvailable] = useState("10");
  const [formPrice, setFormPrice] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const loadUnits = useCallback(async () => {
    setLoading(true);
    setLoadError(null);

    if (!UUID_RE.test(projectId)) {
      setProjectName("Griya Asri Cibinong (Contoh)");
      setUnits(SAMPLE_UNITS);
      setLoading(false);
      return;
    }

    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as {
        project?: {
          name?: string;
          units?: UnitItem[];
        };
        error?: string;
      };
      if (!res.ok || !data.project) {
        setLoadError(
          data.error ??
            "Gagal memuat daftar unit perumahan. Periksa koneksi lalu coba lagi."
        );
        return;
      }
      setProjectName(data.project.name ?? "Perumahan");
      setUnits(data.project.units ?? []);
    } catch {
      setLoadError(
        "Koneksi terputus saat memuat unit perumahan. Periksa jaringan lalu ketuk Coba Lagi."
      );
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadUnits();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadUnits]);

  const totalUnits = units.reduce((sum, u) => sum + u.unitsTotal, 0);
  const totalAvailable = units.reduce((sum, u) => sum + u.unitsAvailable, 0);

  function openAddModal() {
    setFormBlock("");
    setFormType("");
    setFormBuilding("siap_huni");
    setFormTotal("10");
    setFormAvailable("10");
    setFormPrice("");
    setFormNotes("");
    setFormError(null);
    setAddOpen(true);
  }

  function openEditModal(unit: UnitItem) {
    setFormBlock(unit.blockName ?? "");
    setFormType(unit.typeName);
    setFormBuilding(unit.buildingStatus);
    setFormTotal(String(unit.unitsTotal));
    setFormAvailable(String(unit.unitsAvailable));
    setFormPrice(unit.price !== null ? String(unit.price) : "");
    setFormNotes(unit.notes ?? "");
    setFormError(null);
    setEditTarget(unit);
  }

  async function handleAddSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setActionError(null);

    if (!isOnline) {
      setFormError(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    const parsed = unitListingSchema.safeParse({
      blockName: formBlock.trim() || null,
      typeName: formType,
      buildingStatus: formBuilding,
      unitsTotal: formTotal,
      unitsAvailable: formAvailable,
      price: formPrice.trim() === "" ? null : formPrice,
      notes: formNotes.trim() || null,
    });

    if (!parsed.success) {
      setFormError(
        parsed.error.issues[0]?.message ?? "Periksa kembali isian unit."
      );
      return;
    }

    if (!UUID_RE.test(projectId)) {
      const created: UnitItem = {
        id: `local-unit-${Date.now()}`,
        blockName: parsed.data.blockName ?? null,
        typeName: parsed.data.typeName,
        buildingStatus: parsed.data.buildingStatus,
        unitsTotal: parsed.data.unitsTotal,
        unitsAvailable: parsed.data.unitsAvailable,
        price: parsed.data.price ?? null,
        notes: parsed.data.notes ?? null,
      };
      setUnits((prev) => [...prev, created]);
      setSuccessMsg(
        `Unit ${created.blockName ? `${created.blockName} · ` : ""}Tipe ${created.typeName} ditambahkan.`
      );
      setAddOpen(false);
      return;
    }

    setMutating(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/units`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const data = (await res.json()) as { unit?: UnitItem; error?: string };
      if (!res.ok || !data.unit) {
        setFormError(
          data.error ?? "Gagal menambah unit baru. Periksa koneksi Anda."
        );
        return;
      }
      setUnits((prev) => [...prev, data.unit!]);
      setSuccessMsg(
        `Unit ${data.unit.blockName ? `${data.unit.blockName} · ` : ""}Tipe ${data.unit.typeName} berhasil ditambahkan.`
      );
      setLastActivityNote(
        `Unit baru Tipe ${data.unit.typeName} ditambahkan dengan ${data.unit.unitsAvailable} unit tersedia.`
      );
      setAddOpen(false);
    } catch {
      setFormError(
        "Koneksi terputus saat menambahkan unit. Periksa sinyal lalu coba lagi."
      );
    } finally {
      setMutating(false);
    }
  }

  async function handleEditSubmit(event: FormEvent) {
    event.preventDefault();
    if (!editTarget) return;
    setFormError(null);
    setActionError(null);

    if (!isOnline) {
      setFormError(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    const parsed = unitListingSchema.safeParse({
      blockName: formBlock.trim() || null,
      typeName: formType,
      buildingStatus: formBuilding,
      unitsTotal: formTotal,
      unitsAvailable: formAvailable,
      price: formPrice.trim() === "" ? null : formPrice,
      notes: formNotes.trim() || null,
    });

    if (!parsed.success) {
      setFormError(
        parsed.error.issues[0]?.message ?? "Periksa kembali perubahan data unit."
      );
      return;
    }

    if (!UUID_RE.test(projectId)) {
      setUnits((prev) =>
        prev.map((item) =>
          item.id === editTarget.id
            ? {
                ...item,
                blockName: parsed.data.blockName ?? null,
                typeName: parsed.data.typeName,
                buildingStatus: parsed.data.buildingStatus,
                unitsTotal: parsed.data.unitsTotal,
                unitsAvailable: parsed.data.unitsAvailable,
                price: parsed.data.price ?? null,
                notes: parsed.data.notes ?? null,
              }
            : item
        )
      );
      setEditTarget(null);
      return;
    }

    setMutating(true);
    try {
      const res = await fetch(`/api/units/${editTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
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
      setUnits((prev) =>
        prev.map((item) => (item.id === editTarget.id ? data.unit! : item))
      );
      setSuccessMsg(
        `Perubahan unit ${data.unit.blockName ? `${data.unit.blockName} · ` : ""}Tipe ${data.unit.typeName} disimpan${data.projectStatus === "sold_out" ? " (Perumahan berstatus Habis Terjual)." : "."}`
      );
      setEditTarget(null);
    } catch {
      setFormError(
        "Koneksi terputus saat menyimpan perubahan unit. Silakan coba lagi."
      );
    } finally {
      setMutating(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setActionError(null);

    if (!isOnline) {
      setActionError(OFFLINE_MUTATION_MESSAGE);
      setDeleteTarget(null);
      return;
    }

    if (!UUID_RE.test(projectId)) {
      setUnits((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setDeleteTarget(null);
      return;
    }

    setMutating(true);
    try {
      const res = await fetch(`/api/units/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setActionError(data.error ?? "Gagal menghapus kelompok unit.");
        setDeleteTarget(null);
        return;
      }
      setUnits((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setSuccessMsg(
        `Unit ${deleteTarget.blockName ? `${deleteTarget.blockName} · ` : ""}Tipe ${deleteTarget.typeName} telah dihapus.`
      );
      setDeleteTarget(null);
    } catch {
      setActionError(
        "Koneksi terputus saat menghapus unit. Periksa jaringan lalu coba lagi."
      );
    } finally {
      setMutating(false);
    }
  }

  async function handleConfirmSold() {
    if (!soldTarget) return;
    if (!isOnline) {
      setActionError(OFFLINE_MUTATION_MESSAGE);
      setSoldTarget(null);
      return;
    }
    if (soldTarget.unitsAvailable <= 0) {
      setActionError("Stok unit ini sudah habis (0 unit tersisa).");
      setSoldTarget(null);
      return;
    }
    setActionError(null);
    setSuccessMsg(null);

    if (!UUID_RE.test(projectId)) {
      const nextAvailable = soldTarget.unitsAvailable - 1;
      setUnits((prev) =>
        prev.map((item) =>
          item.id === soldTarget.id
            ? { ...item, unitsAvailable: nextAvailable }
            : item
        )
      );
      setSoldTarget(null);
      return;
    }

    setMutating(true);
    try {
      const res = await fetch(`/api/units/${soldTarget.id}/sold`, {
        method: "POST",
      });
      const data = (await res.json()) as {
        unit?: UnitItem;
        projectStatus?: "active" | "sold_out";
        error?: string;
      };
      if (!res.ok || !data.unit) {
        setActionError(
          data.error ??
            "Gagal menandai unit terjual. Periksa sinyal lalu ketuk ulang."
        );
        setSoldTarget(null);
        return;
      }
      setUnits((prev) =>
        prev.map((item) => (item.id === soldTarget.id ? data.unit! : item))
      );
      const unitLabel = data.unit.blockName
        ? `${data.unit.blockName} Tipe ${data.unit.typeName}`
        : `Tipe ${data.unit.typeName}`;
      setSuccessMsg(
        `1 unit ${unitLabel} berhasil ditandai terjual (sisa ${data.unit.unitsAvailable} unit).${data.projectStatus === "sold_out" ? " Seluruh stok habis: status perumahan otomatis Habis Terjual." : " Notifikasi dikirim ke seluruh tim sales."}`
      );
      setLastActivityNote(
        `Baru saja: 1 unit ${unitLabel} ditandai terjual (sisa ${data.unit.unitsAvailable} unit).`
      );
      setSoldTarget(null);
    } catch {
      setActionError(
        "Perubahan stok wajib dilakukan saat online. Periksa sinyal lalu coba ketuk lagi."
      );
    } finally {
      setMutating(false);
    }
  }

  async function handleConfirmUndoSold() {
    if (!undoTarget) return;
    if (!isOnline) {
      setActionError(OFFLINE_MUTATION_MESSAGE);
      setUndoTarget(null);
      return;
    }
    if (undoTarget.unitsAvailable >= undoTarget.unitsTotal) {
      setActionError(
        "Stok tersedia sudah sama dengan jumlah total unit sehingga tidak dapat dibatalkan."
      );
      setUndoTarget(null);
      return;
    }
    setActionError(null);
    setSuccessMsg(null);

    if (!UUID_RE.test(projectId)) {
      const nextAvailable = undoTarget.unitsAvailable + 1;
      setUnits((prev) =>
        prev.map((item) =>
          item.id === undoTarget.id
            ? { ...item, unitsAvailable: nextAvailable }
            : item
        )
      );
      setUndoTarget(null);
      return;
    }

    setMutating(true);
    try {
      const res = await fetch(`/api/units/${undoTarget.id}/undo-sold`, {
        method: "POST",
      });
      const data = (await res.json()) as {
        unit?: UnitItem;
        projectStatus?: "active" | "sold_out";
        error?: string;
      };
      if (!res.ok || !data.unit) {
        setActionError(
          data.error ?? "Gagal membatalkan status terjual unit."
        );
        setUndoTarget(null);
        return;
      }
      setUnits((prev) =>
        prev.map((item) => (item.id === undoTarget.id ? data.unit! : item))
      );
      const unitLabel = data.unit.blockName
        ? `${data.unit.blockName} Tipe ${data.unit.typeName}`
        : `Tipe ${data.unit.typeName}`;
      setSuccessMsg(
        `Koreksi Batalkan Terjual diterapkan pada ${unitLabel}. Stok kembali menjadi ${data.unit.unitsAvailable} unit.`
      );
      setLastActivityNote(
        `Koreksi Batalkan Terjual dilakukan pada ${unitLabel} (stok kini ${data.unit.unitsAvailable} unit).`
      );
      setUndoTarget(null);
    } catch {
      setActionError(
        "Perubahan stok wajib dilakukan saat online. Periksa sinyal lalu coba ketuk lagi."
      );
    } finally {
      setMutating(false);
    }
  }

  function formatUnitLabel(unit: UnitItem) {
    return unit.blockName
      ? `${unit.blockName} · Tipe ${unit.typeName}`
      : `Tipe ${unit.typeName}`;
  }

  return (
    <AppShell
      title="Kelola Unit"
      subtitle={`${projectName} · Kurangi stok dengan satu ketukan dan catat nama sales`}
      backHref={`/perumahan/${projectId}`}
      backLabel="Kembali ke Detail Perumahan"
      actions={
        <button
          type="button"
          onClick={openAddModal}
          className="vk-btn vk-btn--primary"
        >
          <Plus aria-hidden="true" />
          <span>Tambah Unit</span>
        </button>
      }
    >
      <div className="bento-grid">
        <RevealSection className="bento-span-4">
          <RevealCard className="bento-tile bento-tile--ink">
            <span className="bento-badge bento-badge--ink">Stok Perumahan</span>
            <p className="bento-kpi" style={{ color: "#FFFFFF" }}>
              {totalAvailable} / {totalUnits}
            </p>
            <p className="bento-muted">
              Unit tersedia saat ini. Status perumahan otomatis menjadi Habis
              Terjual bila seluruh stok mencapai 0.
            </p>
          </RevealCard>
        </RevealSection>

        <RevealSection className="bento-span-8">
          <RevealCard className="bento-tile">
            <div className="bento-tile-head">
              <div>
                <h2 className="bento-tile-title">
                  Konfirmasi Terakhir &amp; Status
                </h2>
                <p className="bento-muted">{lastActivityNote}</p>
              </div>
              <Link href="/riwayat" className="vk-btn">
                <History aria-hidden="true" />
                <span>Lihat Riwayat</span>
              </Link>
            </div>

            {successMsg ? (
              <div
                className="bento-banner bento-banner--ok"
                data-state="success"
                role="status"
              >
                <CheckCircle2 aria-hidden="true" style={{ flexShrink: 0 }} />
                <span>{successMsg}</span>
              </div>
            ) : null}

            {actionError ? (
              <div
                className="bento-banner bento-banner--err"
                data-state="error"
                role="alert"
              >
                <AlertTriangle aria-hidden="true" style={{ flexShrink: 0 }} />
                <span>{actionError}</span>
              </div>
            ) : null}
          </RevealCard>
        </RevealSection>

        {loading || mutating ? (
          <div className="bento-span-12">
            <div className="bento-tile" data-state="loading" role="status">
              <h2 className="bento-tile-title">Memproses Pembaruan Stok</h2>
              <p className="bento-muted">
                {mutating
                  ? "Mencatat pelaku konfirmasi terjual dan memperbarui stok unit..."
                  : "Memuat daftar blok dan tipe unit dari server..."}
              </p>
            </div>
          </div>
        ) : null}

        {loadError ? (
          <div className="bento-span-12">
            <div className="bento-tile" data-state="error" role="alert">
              <h2 className="bento-tile-title">Gagal Memuat Daftar Unit</h2>
              <p className="bento-muted">{loadError}</p>
              <div>
                <button
                  type="button"
                  onClick={() => void loadUnits()}
                  className="vk-btn vk-btn--primary"
                >
                  Coba Lagi
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {!loading && !loadError && units.length === 0 ? (
          <div className="bento-span-12">
            <div className="bento-tile bento-tile--soft" data-state="empty">
              <h2 className="bento-tile-title">Belum Ada Unit</h2>
              <p className="bento-muted">
                Tambahkan tipe unit pertama agar tim sales bisa mencatat unit
                terjual dan agent AI dapat mengecek ketersediaan stok.
              </p>
              <div>
                <button
                  type="button"
                  onClick={openAddModal}
                  className="vk-btn vk-btn--primary"
                >
                  <Plus aria-hidden="true" />
                  <span>Tambah Unit Pertama</span>
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {!loading &&
          !loadError &&
          units.map((unit) => {
            const isOut = unit.unitsAvailable <= 0;
            const isLow = unit.unitsAvailable > 0 && unit.unitsAvailable <= 3;

            return (
              <RevealSection key={unit.id} className="bento-span-6">
                <RevealCard
                  className={`bento-tile vk-card ${
                    isLow ? "bento-tile--warm" : ""
                  }`}
                >
                  <div className="bento-tile-head">
                    <div>
                      <h2 className="bento-tile-title">
                        {formatUnitLabel(unit)}
                      </h2>
                      <p className="bento-muted">
                        {formatBuildingStatus(unit.buildingStatus)} · Harga{" "}
                        <span className="bento-num">
                          {formatRupiah(unit.price)}
                        </span>
                      </p>
                      {unit.notes ? (
                        <p className="bento-hint" style={{ margin: "4px 0 0" }}>
                          {unit.notes}
                        </p>
                      ) : null}
                    </div>
                    <span
                      className={`bento-badge ${
                        isOut
                          ? "bento-badge--danger"
                          : isLow
                            ? "bento-badge--warn"
                            : "bento-badge--ok"
                      }`}
                    >
                      {isOut
                        ? `Habis (0 / ${unit.unitsTotal})`
                        : isLow
                          ? `Stok Menipis: ${unit.unitsAvailable} / ${unit.unitsTotal}`
                          : `Sisa ${unit.unitsAvailable} / ${unit.unitsTotal}`}
                    </span>
                  </div>

                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      disabled={isOut || mutating}
                      onClick={() => setSoldTarget(unit)}
                      className={`vk-btn vk-btn--lg ${
                        isLow ? "vk-btn--accent" : "vk-btn--primary"
                      }`}
                    >
                      <MinusCircle aria-hidden="true" />
                      <span>Terjual 1 Unit</span>
                    </button>
                    <button
                      type="button"
                      disabled={unit.unitsAvailable >= unit.unitsTotal || mutating}
                      onClick={() => setUndoTarget(unit)}
                      className="vk-btn"
                    >
                      <RotateCcw aria-hidden="true" />
                      <span>Batalkan Terjual</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(unit)}
                      className="vk-btn"
                    >
                      <Edit3 aria-hidden="true" />
                      <span>Ubah</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(unit)}
                      className="vk-btn vk-btn--ghost"
                      style={{ color: "var(--vk-color-danger)" }}
                    >
                      <Trash2 aria-hidden="true" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </RevealCard>
              </RevealSection>
            );
          })}
      </div>

      {/* Modal Tambah Unit */}
      <AccessibleModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Tambah Kelompok Unit"
      >
        <form onSubmit={handleAddSubmit} className="vk-form-grid" noValidate>
          <div className="bento-field">
            <label className="bento-label" htmlFor="tu-blok">
              Blok (Opsional)
            </label>
            <input
              className="bento-input"
              id="tu-blok"
              type="text"
              placeholder="Contoh: Blok C"
              value={formBlock}
              onChange={(e) => setFormBlock(e.target.value)}
            />
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="tu-tipe">
              Tipe Unit
            </label>
            <input
              className="bento-input"
              id="tu-tipe"
              type="text"
              placeholder="Contoh: 45/90"
              value={formType}
              onChange={(e) => setFormType(e.target.value)}
              required
            />
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="tu-status">
              Jenis Bangunan
            </label>
            <select
              className="bento-select"
              id="tu-status"
              value={formBuilding}
              onChange={(e) =>
                setFormBuilding(e.target.value as UnitItem["buildingStatus"])
              }
            >
              <option value="siap_huni">Siap Huni</option>
              <option value="indent">Indent</option>
              <option value="siap_bangun">Siap Bangun</option>
            </select>
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 10,
            }}
          >
            <div className="bento-field">
              <label className="bento-label" htmlFor="tu-total">
                Jumlah Total
              </label>
              <input
                className="bento-input bento-num"
                id="tu-total"
                type="number"
                min={0}
                value={formTotal}
                onChange={(e) => setFormTotal(e.target.value)}
                required
              />
            </div>
            <div className="bento-field">
              <label className="bento-label" htmlFor="tu-stok">
                Stok Tersedia
              </label>
              <input
                className="bento-input bento-num"
                id="tu-stok"
                type="number"
                min={0}
                value={formAvailable}
                onChange={(e) => setFormAvailable(e.target.value)}
                required
              />
            </div>
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="tu-harga">
              Harga (Rp, Opsional)
            </label>
            <input
              className="bento-input bento-num"
              id="tu-harga"
              type="number"
              min={0}
              placeholder="250000000"
              value={formPrice}
              onChange={(e) => setFormPrice(e.target.value)}
            />
          </div>
          {formError ? (
            <p className="bento-err" role="alert">
              {formError}
            </p>
          ) : null}
          <div className="vk-modal-actions">
            <button
              type="button"
              className="vk-btn"
              onClick={() => setAddOpen(false)}
            >
              Batal
            </button>
            <button type="submit" className="vk-btn vk-btn--primary">
              Simpan Unit
            </button>
          </div>
        </form>
      </AccessibleModal>

      {/* Modal Ubah Unit */}
      <AccessibleModal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title="Ubah Data Unit"
      >
        <form onSubmit={handleEditSubmit} className="vk-form-grid" noValidate>
          <div className="bento-field">
            <label className="bento-label" htmlFor="uu-blok">
              Blok (Opsional)
            </label>
            <input
              className="bento-input"
              id="uu-blok"
              type="text"
              value={formBlock}
              onChange={(e) => setFormBlock(e.target.value)}
            />
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="uu-tipe">
              Tipe Unit
            </label>
            <input
              className="bento-input"
              id="uu-tipe"
              type="text"
              value={formType}
              onChange={(e) => setFormType(e.target.value)}
              required
            />
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="uu-status">
              Jenis Bangunan
            </label>
            <select
              className="bento-select"
              id="uu-status"
              value={formBuilding}
              onChange={(e) =>
                setFormBuilding(e.target.value as UnitItem["buildingStatus"])
              }
            >
              <option value="siap_huni">Siap Huni</option>
              <option value="indent">Indent</option>
              <option value="siap_bangun">Siap Bangun</option>
            </select>
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 10,
            }}
          >
            <div className="bento-field">
              <label className="bento-label" htmlFor="uu-total">
                Jumlah Total
              </label>
              <input
                className="bento-input bento-num"
                id="uu-total"
                type="number"
                min={0}
                value={formTotal}
                onChange={(e) => setFormTotal(e.target.value)}
                required
              />
            </div>
            <div className="bento-field">
              <label className="bento-label" htmlFor="uu-stok">
                Stok Tersedia
              </label>
              <input
                className="bento-input bento-num"
                id="uu-stok"
                type="number"
                min={0}
                value={formAvailable}
                onChange={(e) => setFormAvailable(e.target.value)}
                required
              />
            </div>
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="uu-harga">
              Harga (Rp, Opsional)
            </label>
            <input
              className="bento-input bento-num"
              id="uu-harga"
              type="number"
              min={0}
              value={formPrice}
              onChange={(e) => setFormPrice(e.target.value)}
            />
          </div>
          {formError ? (
            <p className="bento-err" role="alert">
              {formError}
            </p>
          ) : null}
          <div className="vk-modal-actions">
            <button
              type="button"
              className="vk-btn"
              onClick={() => setEditTarget(null)}
            >
              Batal
            </button>
            <button type="submit" className="vk-btn vk-btn--primary">
              Simpan Perubahan
            </button>
          </div>
        </form>
      </AccessibleModal>

      {/* Modal Hapus Unit */}
      <AccessibleModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Kelompok Unit?"
      >
        <p className="bento-muted">
          Anda akan menghapus{" "}
          <strong>{deleteTarget ? formatUnitLabel(deleteTarget) : ""}</strong>{" "}
          dari {projectName}. Data stok unit ini tidak lagi dibaca oleh tim
          maupun agent AI.
        </p>
        <div className="vk-modal-actions">
          <button
            type="button"
            className="vk-btn"
            onClick={() => setDeleteTarget(null)}
          >
            Batal
          </button>
          <button
            type="button"
            className="vk-btn vk-btn--danger"
            onClick={handleConfirmDelete}
          >
            Hapus Unit
          </button>
        </div>
      </AccessibleModal>

      {/* Modal Konfirmasi Terjual 1 Unit */}
      <AccessibleModal
        open={Boolean(soldTarget)}
        onClose={() => setSoldTarget(null)}
        title="Konfirmasi Terjual 1 Unit"
      >
        <p className="bento-muted">
          Stok{" "}
          <strong>{soldTarget ? formatUnitLabel(soldTarget) : ""}</strong> akan
          berkurang dari {soldTarget?.unitsAvailable ?? 0} menjadi{" "}
          {Math.max(0, (soldTarget?.unitsAvailable ?? 1) - 1)} unit, tercatat
          atas nama akun Anda, dan notifikasi dikirim ke seluruh tim sales.
        </p>
        <div className="vk-modal-actions">
          <button
            type="button"
            className="vk-btn"
            onClick={() => setSoldTarget(null)}
          >
            Batal
          </button>
          <button
            type="button"
            className="vk-btn vk-btn--primary"
            onClick={handleConfirmSold}
          >
            Ya, Tandai Terjual
          </button>
        </div>
      </AccessibleModal>

      {/* Modal Batalkan Terjual */}
      <AccessibleModal
        open={Boolean(undoTarget)}
        onClose={() => setUndoTarget(null)}
        title="Batalkan Terjual 1 Unit"
      >
        <p className="bento-muted">
          Gunakan aksi ini untuk koreksi salah ketuk. Stok{" "}
          <strong>{undoTarget ? formatUnitLabel(undoTarget) : ""}</strong> akan
          dikembalikan (+1) dan tercatat di riwayat.
        </p>
        <div className="vk-modal-actions">
          <button
            type="button"
            className="vk-btn"
            onClick={() => setUndoTarget(null)}
          >
            Batal
          </button>
          <button
            type="button"
            className="vk-btn vk-btn--ink"
            onClick={handleConfirmUndoSold}
          >
            Konfirmasi Pembatalan
          </button>
        </div>
      </AccessibleModal>
    </AppShell>
  );
}

