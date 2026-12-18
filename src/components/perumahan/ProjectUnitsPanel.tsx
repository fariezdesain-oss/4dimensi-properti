"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { RevealCard } from "@/components/motion";
import {
  UnitCatalogCard,
  getUnitCatalogGridClass,
} from "@/components/perumahan/UnitCatalogCard";
import { UnitFormModal, type UnitItem } from "@/components/perumahan/UnitFormModal";
import type { PublicUnitCardStyle } from "@/components/public-project/PublicUnitCatalog";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import { OFFLINE_MUTATION_MESSAGE, useOnlineStatus } from "@/lib/use-online-status";

type UnitFilterKey = "all" | "available" | "siap_huni" | "indent" | "siap_bangun";
type UnitSortKey = "default" | "price_asc" | "stock_desc";

export interface ProjectUnitsPanelProps {
  projectId: string;
  projectName: string;
  units: UnitItem[];
  onUnitsChanged: (
    nextUnits: UnitItem[],
    meta?: { projectStatus?: "active" | "sold_out"; message?: string }
  ) => void;
  title?: string;
  subtitle?: string;
  embedded?: boolean;
  layoutMode?: "wide" | "column";
  cardStyle?: PublicUnitCardStyle;
  headingSerif?: boolean;
  onOpenPhoto?: (url: string) => void;
}

export function formatUnitLabel(
  unit: Pick<UnitItem, "blockName" | "typeName">
): string {
  return unit.blockName
    ? `${unit.blockName} · Tipe ${unit.typeName}`
    : `Tipe ${unit.typeName}`;
}

export function ProjectUnitsPanel({
  projectId,
  projectName,
  units,
  onUnitsChanged,
  title = "Daftar Unit Perum",
  subtitle,
  embedded = false,
  layoutMode = "wide",
  cardStyle = "portal",
  headingSerif = false,
  onOpenPhoto,
}: ProjectUnitsPanelProps) {
  const isOnline = useOnlineStatus();

  const [mutating, setMutating] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [filter, setFilter] = useState<UnitFilterKey>("all");
  const [sortBy, setSortBy] = useState<UnitSortKey>("default");

  const [addOpen, setAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<UnitItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UnitItem | null>(null);
  const [soldTarget, setSoldTarget] = useState<UnitItem | null>(null);
  const [undoTarget, setUndoTarget] = useState<UnitItem | null>(null);

  const totalAvailable = units.reduce((sum, u) => sum + u.unitsAvailable, 0);
  const totalUnits = units.reduce((sum, u) => sum + u.unitsTotal, 0);
  const showControls = embedded && units.length >= 5;

  const visibleUnits = useMemo(() => {
    const filtered = !embedded
      ? units
      : units.filter((u) => {
          if (filter === "available") return u.unitsAvailable > 0;
          if (
            filter === "siap_huni" ||
            filter === "indent" ||
            filter === "siap_bangun"
          ) {
            return u.buildingStatus === filter;
          }
          return true;
        });

    if (embedded && sortBy === "price_asc") {
      return [...filtered].sort((a, b) => {
        const pa = a.price ?? Number.MAX_SAFE_INTEGER;
        const pb = b.price ?? Number.MAX_SAFE_INTEGER;
        return pa - pb;
      });
    }
    if (embedded && sortBy === "stock_desc") {
      return [...filtered].sort((a, b) => b.unitsAvailable - a.unitsAvailable);
    }
    return filtered;
  }, [units, embedded, filter, sortBy]);

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setActionError(null);
    setSuccessMsg(null);

    if (!isOnline) {
      setActionError(OFFLINE_MUTATION_MESSAGE);
      setDeleteTarget(null);
      return;
    }

    setMutating(true);
    try {
      const res = await fetch(`/api/units/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        projectStatus?: "active" | "sold_out";
        error?: string;
      };
      if (!res.ok) {
        setActionError(data.error ?? "Gagal menghapus unit perum.");
        setDeleteTarget(null);
        return;
      }

      const nextUnits = units.filter((item) => item.id !== deleteTarget.id);
      const msg = `Unit ${formatUnitLabel(deleteTarget)} berhasil dihapus.`;
      setSuccessMsg(msg);
      setDeleteTarget(null);
      onUnitsChanged(nextUnits, {
        projectStatus: data.projectStatus,
        message: msg,
      });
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
    setActionError(null);
    setSuccessMsg(null);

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

      const updatedUnit: UnitItem = {
        ...data.unit,
        photoUrl: soldTarget.photoUrl ?? data.unit.photoUrl ?? null,
      };
      const nextUnits = units.map((item) =>
        item.id === soldTarget.id ? updatedUnit : item
      );
      const msg = `1 unit ${formatUnitLabel(updatedUnit)} ditandai terjual (sisa ${updatedUnit.unitsAvailable} unit).${
        data.projectStatus === "sold_out"
          ? " Seluruh stok habis: status perumahan otomatis Habis Terjual."
          : ""
      }`;
      setSuccessMsg(msg);
      setSoldTarget(null);
      onUnitsChanged(nextUnits, {
        projectStatus: data.projectStatus,
        message: msg,
      });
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
    setActionError(null);
    setSuccessMsg(null);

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

      const updatedUnit: UnitItem = {
        ...data.unit,
        photoUrl: undoTarget.photoUrl ?? data.unit.photoUrl ?? null,
      };
      const nextUnits = units.map((item) =>
        item.id === undoTarget.id ? updatedUnit : item
      );
      const msg = `Koreksi Batalkan Terjual diterapkan pada ${formatUnitLabel(updatedUnit)}. Stok kembali menjadi ${updatedUnit.unitsAvailable} unit.`;
      setSuccessMsg(msg);
      setUndoTarget(null);
      onUnitsChanged(nextUnits, {
        projectStatus: data.projectStatus,
        message: msg,
      });
    } catch {
      setActionError(
        "Perubahan stok wajib dilakukan saat online. Periksa sinyal lalu coba ketuk lagi."
      );
    } finally {
      setMutating(false);
    }
  }

  const renderUnitActions = (unit: UnitItem) => {
    const isOut = unit.unitsAvailable <= 0;
    const isLow = unit.unitsAvailable > 0 && unit.unitsAvailable <= 3;
    const unitLabel = formatUnitLabel(unit);

    return (
      <>
        <button
          type="button"
          disabled={isOut || mutating}
          onClick={() => setSoldTarget(unit)}
          className={`vk-btn dp-catalog-btn flex-1 ${
            isLow ? "vk-btn--accent" : "vk-btn--primary"
          }`}
          title="Tandai terjual 1 unit"
        >
          <span>Terjual 1</span>
        </button>
        <button
          type="button"
          disabled={mutating}
          onClick={() => setEditTarget(unit)}
          className="vk-btn dp-catalog-btn shrink-0"
          aria-label={`Ubah ${unitLabel}`}
          title="Ubah Unit"
        >
          <span>Ubah</span>
        </button>
        <button
          type="button"
          disabled={unit.unitsAvailable >= unit.unitsTotal || mutating}
          onClick={() => setUndoTarget(unit)}
          className="vk-btn dp-catalog-btn shrink-0 !px-2"
          aria-label={`Batalkan terjual ${unitLabel}`}
          title="Batalkan Terjual"
        >
          <RotateCcw aria-hidden="true" />
        </button>
        <button
          type="button"
          disabled={mutating}
          onClick={() => setDeleteTarget(unit)}
          className="vk-btn vk-btn--ghost dp-catalog-btn shrink-0 !px-2"
          style={{ color: "var(--vk-color-danger)" }}
          aria-label={`Hapus ${unitLabel}`}
          title="Hapus Unit"
        >
          <Trash2 aria-hidden="true" />
        </button>
      </>
    );
  };

  const renderEmbeddedSection = () => {
    const filterChoices: Array<{ id: UnitFilterKey; label: string }> = [
      { id: "all", label: `Semua (${units.length})` },
      { id: "available", label: "Tersedia" },
      { id: "siap_huni", label: "Siap Huni" },
      { id: "indent", label: "Indent" },
      { id: "siap_bangun", label: "Siap Bangun" },
    ];

    const gridClassName = getUnitCatalogGridClass(
      layoutMode,
      visibleUnits.length
    );

    const headingClass = headingSerif
      ? "font-serif text-[19px] font-bold text-[#18342A] dark:text-[#6EE7B7]"
      : "font-serif text-[19px] font-bold text-[#171412] dark:text-[#F5F2EC]";

    const headingLabel =
      cardStyle === "compact_row"
        ? "Daftar Tipe & Unit Tersedia"
        : "Pilihan Tipe & Unit";

    return (
      <section id="daftar-unit" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-2.5">
          <div>
            <h2 className={headingClass}>{headingLabel}</h2>
            <p className="text-[13px] text-[#575049] dark:text-[#B5AEA3] mt-0.5">
              {units.length === 0
                ? "Belum ada unit perum yang dicatat."
                : `${units.length} kelompok unit (${totalAvailable} tersedia dari ${totalUnits} unit)`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {showControls ? (
              <>
                <label htmlFor="internal-unit-sort" className="sr-only">
                  Urutkan unit
                </label>
                <select
                  id="internal-unit-sort"
                  className="bento-select !w-auto !min-h-[34px] !py-1 !text-[12.5px]"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as UnitSortKey)}
                >
                  <option value="default">Urutan Default</option>
                  <option value="price_asc">Harga Termurah</option>
                  <option value="stock_desc">Stok Terbanyak</option>
                </select>
              </>
            ) : null}

            <button
              type="button"
              onClick={() => {
                setActionError(null);
                setAddOpen(true);
              }}
              className="dp-pub-btn dp-pub-btn--primary dp-pub-btn--sm"
            >
              <Plus aria-hidden="true" />
              <span>Tambah Unit</span>
            </button>
          </div>
        </div>

        {showControls ? (
          <div
            className="flex flex-wrap gap-1.5"
            role="group"
            aria-label="Filter tipe unit"
          >
            {filterChoices.map((choice) => {
              const active = filter === choice.id;
              return (
                <button
                  key={choice.id}
                  type="button"
                  onClick={() => setFilter(choice.id)}
                  className={`bento-chip !min-h-[32px] !px-3 !text-[12px] ${
                    active ? "!font-semibold" : ""
                  }`}
                  aria-pressed={active}
                >
                  {choice.label}
                </button>
              );
            })}
          </div>
        ) : null}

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

        {units.length === 0 ? (
          <div
            className="rounded-2xl border border-[#E6E3DC] dark:border-white/12 bg-white dark:bg-[#1A1815] p-5 flex flex-col gap-3"
            data-state="empty"
          >
            <p className="text-[13.5px] text-[#575049] dark:text-[#B5AEA3]">
              Belum ada unit perum untuk perumahan ini. Tambahkan blok atau tipe unit agar harga, foto unit, dan ketersediaan stok langsung tampil di gaya pilihan ini maupun tautan publik.
            </p>
            <div>
              <button
                type="button"
                onClick={() => setAddOpen(true)}
                className="dp-pub-btn dp-pub-btn--primary dp-pub-btn--sm"
              >
                <Plus aria-hidden="true" />
                <span>Tambah Unit Pertama</span>
              </button>
            </div>
          </div>
        ) : visibleUnits.length === 0 ? (
          <div className="rounded-2xl border border-[#E6E3DC] dark:border-white/12 bg-white dark:bg-[#1A1815] p-4 flex flex-col gap-2.5">
            <p className="text-[13.5px] text-[#575049] dark:text-[#B5AEA3]">
              Tidak ada unit yang cocok dengan filter ini.
            </p>
            <div>
              <button
                type="button"
                onClick={() => setFilter("all")}
                className="dp-pub-btn dp-pub-btn--sm"
              >
                Tampilkan Semua Unit
              </button>
            </div>
          </div>
        ) : (
          <div className={gridClassName}>
            {visibleUnits.map((unit) => (
              <UnitCatalogCard
                key={unit.id}
                unit={unit}
                projectName={projectName}
                onOpenPhoto={onOpenPhoto}
                actions={renderUnitActions(unit)}
              />
            ))}
          </div>
        )}
      </section>
    );
  };

  return (
    <>
      {embedded ? (
        renderEmbeddedSection()
      ) : (
        <div className="bento-grid">
      <div className="bento-span-12">
        <RevealCard className="bento-tile" spotlight>
          <div className="bento-tile-head">
            <div>
              <h2 className="bento-tile-title">{title}</h2>
              <p className="bento-muted">
                {subtitle ??
                  `${units.length} kelompok unit (${totalAvailable} tersedia dari ${totalUnits} unit) di ${projectName}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setActionError(null);
                setAddOpen(true);
              }}
              className="vk-btn vk-btn--primary"
            >
              <Plus aria-hidden="true" />
              <span>Tambah Unit</span>
            </button>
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

          {units.length === 0 ? (
            <div className="bento-state" data-state="empty">
              <p className="bento-muted">
                Belum ada unit perum yang dicatat untuk perumahan ini.
                Tambahkan blok atau tipe unit agar stok dan harga bisa dibagikan
                ke tim dan agent AI.
              </p>
              <div>
                <button
                  type="button"
                  onClick={() => setAddOpen(true)}
                  className="vk-btn vk-btn--primary"
                >
                  <Plus aria-hidden="true" />
                  <span>Tambah Unit Pertama</span>
                </button>
              </div>
            </div>
          ) : null}
        </RevealCard>
      </div>

      {units.length > 0 ? (
        <div className="dp-catalog-grid">
          {units.map((unit) => (
            <UnitCatalogCard
              key={unit.id}
              unit={unit}
              projectName={projectName}
              onOpenPhoto={onOpenPhoto}
              actions={renderUnitActions(unit)}
              animate
            />
          ))}
        </div>
      ) : null}
    </div>
      )}

      <UnitFormModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        mode="create"
        projectId={projectId}
        onSaved={({ unit, projectStatus }) => {
          const nextUnits = [...units, unit];
          const msg = `Unit ${formatUnitLabel(unit)} berhasil ditambahkan.`;
          setSuccessMsg(msg);
          onUnitsChanged(nextUnits, { projectStatus, message: msg });
        }}
      />

      <UnitFormModal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        mode="edit"
        projectId={projectId}
        initialUnit={editTarget}
        onSaved={({ unit, projectStatus }) => {
          const nextUnits = units.map((item) =>
            item.id === unit.id ? unit : item
          );
          const msg = `Perubahan unit ${formatUnitLabel(unit)} disimpan.`;
          setSuccessMsg(msg);
          onUnitsChanged(nextUnits, { projectStatus, message: msg });
        }}
      />

      <AccessibleModal
        open={Boolean(soldTarget)}
        onClose={() => !mutating && setSoldTarget(null)}
        title="Konfirmasi Unit Terjual?"
      >
        <p className="bento-muted">
          Stok{" "}
          <strong>{soldTarget ? formatUnitLabel(soldTarget) : ""}</strong> pada{" "}
          <strong>{projectName}</strong> akan berkurang{" "}
          <strong>1 unit</strong> (dari {soldTarget?.unitsAvailable ?? 0} menjadi{" "}
          {Math.max(0, (soldTarget?.unitsAvailable ?? 1) - 1)}). Nama Anda dan
          waktu konfirmasi dicatat di riwayat.
        </p>
        <div className="vk-modal-actions" style={{ flexWrap: "wrap" }}>
          <button
            type="button"
            className="vk-btn vk-btn--lg"
            disabled={mutating}
            onClick={() => setSoldTarget(null)}
          >
            Batal
          </button>
          <button
            type="button"
            className="vk-btn vk-btn--primary vk-btn--lg"
            disabled={mutating}
            onClick={handleConfirmSold}
          >
            {mutating ? "Menyimpan..." : "Ya, Tandai Terjual"}
          </button>
        </div>
      </AccessibleModal>

      <AccessibleModal
        open={Boolean(undoTarget)}
        onClose={() => !mutating && setUndoTarget(null)}
        title="Batalkan Status Terjual?"
      >
        <p className="bento-muted">
          Stok{" "}
          <strong>{undoTarget ? formatUnitLabel(undoTarget) : ""}</strong> akan
          dikembalikan <strong>+1 unit</strong> (dari{" "}
          {undoTarget?.unitsAvailable ?? 0} menjadi{" "}
          {(undoTarget?.unitsAvailable ?? 0) + 1}).
        </p>
        <div className="vk-modal-actions" style={{ flexWrap: "wrap" }}>
          <button
            type="button"
            className="vk-btn vk-btn--lg"
            disabled={mutating}
            onClick={() => setUndoTarget(null)}
          >
            Batal
          </button>
          <button
            type="button"
            className="vk-btn vk-btn--primary vk-btn--lg"
            disabled={mutating}
            onClick={handleConfirmUndoSold}
          >
            {mutating ? "Menyimpan..." : "Ya, Kembalikan 1 Stok"}
          </button>
        </div>
      </AccessibleModal>

      <AccessibleModal
        open={Boolean(deleteTarget)}
        onClose={() => !mutating && setDeleteTarget(null)}
        title="Hapus Kelompok Unit?"
      >
        <p className="bento-muted">
          Kelompok unit{" "}
          <strong>{deleteTarget ? formatUnitLabel(deleteTarget) : ""}</strong>{" "}
          beserta foto unitnya akan dihapus permanen dari{" "}
          <strong>{projectName}</strong>.
        </p>
        <div className="vk-modal-actions" style={{ flexWrap: "wrap" }}>
          <button
            type="button"
            className="vk-btn vk-btn--lg"
            disabled={mutating}
            onClick={() => setDeleteTarget(null)}
          >
            Batal
          </button>
          <button
            type="button"
            className="vk-btn vk-btn--danger vk-btn--lg"
            disabled={mutating}
            onClick={handleConfirmDelete}
          >
            {mutating ? "Menghapus..." : "Hapus Unit"}
          </button>
        </div>
      </AccessibleModal>
    </>
  );
}
