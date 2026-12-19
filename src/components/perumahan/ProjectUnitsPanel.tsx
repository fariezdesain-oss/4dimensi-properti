"use client";

import Link from "next/link";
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
import { UnitMediaLightbox } from "@/components/perumahan/UnitMediaLightbox";
import type { PublicUnitCardStyle } from "@/components/public-project/PublicUnitCatalog";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import {
  UNIT_CATALOG_SORT_OPTIONS,
  groupUnitsByBlock,
  sortUnitsCatalog,
  type UnitAssetKind,
  type UnitCatalogSortKey,
  type UnitMediaItem,
} from "@/lib/unit-assets";
import { OFFLINE_MUTATION_MESSAGE, useOnlineStatus } from "@/lib/use-online-status";

type UnitFilterKey = "all" | "available" | "siap_huni" | "indent" | "siap_bangun";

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
  unit: Pick<UnitItem, "blockName" | "unitCode" | "typeName">
): string {
  const code = unit.unitCode?.trim();
  const block = unit.blockName?.trim();
  if (code) {
    return block ? `${block} · ${code} (Tipe ${unit.typeName})` : `${code} (Tipe ${unit.typeName})`;
  }
  return block ? `${block} · Tipe ${unit.typeName}` : `Tipe ${unit.typeName}`;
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
  const [sortBy, setSortBy] = useState<UnitCatalogSortKey>("default");

  const [editTarget, setEditTarget] = useState<UnitItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UnitItem | null>(null);
  const [soldTarget, setSoldTarget] = useState<UnitItem | null>(null);
  const [undoTarget, setUndoTarget] = useState<UnitItem | null>(null);
  const [lightboxUnit, setLightboxUnit] = useState<{
    unit: UnitItem;
    tab: UnitAssetKind;
  } | null>(null);

  const totalAvailable = units.reduce((sum, u) => sum + u.unitsAvailable, 0);
  const totalUnits = units.reduce((sum, u) => sum + u.unitsTotal, 0);
  const showControls = embedded && units.length >= 5;
  const addUnitHref = embedded
    ? `/perumahan/${projectId}/unit/tambah`
    : `/perumahan/${projectId}/unit/tambah?from=unit`;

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

    return sortUnitsCatalog(filtered, embedded ? sortBy : "default");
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
        photoFullUrl: soldTarget.photoFullUrl ?? data.unit.photoFullUrl ?? null,
        unitPhotos: soldTarget.unitPhotos ?? data.unit.unitPhotos ?? [],
        floorPlans: soldTarget.floorPlans ?? data.unit.floorPlans ?? [],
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
        photoFullUrl: undoTarget.photoFullUrl ?? data.unit.photoFullUrl ?? null,
        unitPhotos: undoTarget.unitPhotos ?? data.unit.unitPhotos ?? [],
        floorPlans: undoTarget.floorPlans ?? data.unit.floorPlans ?? [],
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

  const openUnitMedia = (unit: UnitItem, tab: UnitAssetKind) => {
    const hasRichMedia =
      (unit.unitPhotos?.length ?? 0) > 0 || (unit.floorPlans?.length ?? 0) > 0;
    if (hasRichMedia) {
      setLightboxUnit({ unit, tab });
      return;
    }
    const targetUrl = unit.photoFullUrl ?? unit.photoUrl;
    if (targetUrl && onOpenPhoto) {
      onOpenPhoto(targetUrl);
    }
  };

  const renderUnitActions = (unit: UnitItem) => {
    const isOut = unit.unitsAvailable <= 0;
    const isSingle = unit.unitsTotal === 1;
    const isLow = !isSingle && unit.unitsAvailable > 0 && unit.unitsAvailable <= 3;
    const canUndo = unit.unitsAvailable < unit.unitsTotal;
    const unitLabel = formatUnitLabel(unit);
    const hasFloorPlan = (unit.floorPlans?.length ?? 0) > 0;

    return (
      <>
        {isSingle && isOut ? (
          <button
            type="button"
            disabled={mutating}
            onClick={() => setUndoTarget(unit)}
            className="vk-btn dp-catalog-btn flex-1 min-w-[84px] !px-2"
            aria-label={`Batalkan terjual ${unitLabel}`}
            title="Batalkan Terjual"
          >
            <RotateCcw size={13} aria-hidden="true" />
            <span>Batal</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={isOut || mutating}
            onClick={() => setSoldTarget(unit)}
            className={`vk-btn dp-catalog-btn flex-1 min-w-[64px] !px-2 ${
              isLow ? "vk-btn--accent" : "vk-btn--primary"
            }`}
            title={isSingle ? "Tandai unit ini terjual" : "Tandai terjual 1 unit"}
          >
            <span>{isSingle ? "Terjual" : "Terjual 1"}</span>
          </button>
        )}
        {hasFloorPlan ? (
          <button
            type="button"
            onClick={() => openUnitMedia(unit, "floor_plan")}
            className="vk-btn dp-catalog-btn shrink-0 !px-2"
            title="Lihat denah unit"
          >
            <span>Denah</span>
          </button>
        ) : null}
        <button
          type="button"
          disabled={mutating}
          onClick={() => setEditTarget(unit)}
          className="vk-btn dp-catalog-btn shrink-0 !px-2"
          aria-label={`Ubah ${unitLabel}`}
          title="Ubah Unit"
        >
          <span>Ubah</span>
        </button>
        {canUndo && !isSingle ? (
          <button
            type="button"
            disabled={mutating}
            onClick={() => setUndoTarget(unit)}
            className="vk-btn dp-catalog-btn shrink-0 !px-2"
            aria-label={`Batalkan terjual ${unitLabel}`}
            title="Batalkan Terjual"
          >
            <RotateCcw size={14} aria-hidden="true" />
          </button>
        ) : null}
        <button
          type="button"
          disabled={mutating}
          onClick={() => setDeleteTarget(unit)}
          className="vk-btn dp-catalog-btn shrink-0 !px-2 !border-[#FECACA] dark:!border-[#7F1D1D] !bg-[#FEF2F2] dark:!bg-[#450A0A]/50 hover:!bg-[#FEE2E2] dark:hover:!bg-[#7F1D1D]/60"
          style={{ color: "var(--vk-color-danger)" }}
          aria-label={`Hapus ${unitLabel}`}
          title="Hapus Unit"
        >
          <Trash2 size={14} aria-hidden="true" />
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

    const blockGroups = groupUnitsByBlock(visibleUnits);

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
                : `${totalAvailable} tersedia dari ${totalUnits} unit${
                    blockGroups.length > 1 ? ` · ${blockGroups.length} blok` : ""
                  }`}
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
                  onChange={(e) => setSortBy(e.target.value as UnitCatalogSortKey)}
                >
                  {UNIT_CATALOG_SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </>
            ) : null}

            <Link
              href={addUnitHref}
              className="dp-pub-btn dp-pub-btn--primary dp-pub-btn--sm"
            >
              <Plus aria-hidden="true" />
              <span>Tambah Unit</span>
            </Link>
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
              <Link
                href={addUnitHref}
                className="dp-pub-btn dp-pub-btn--primary dp-pub-btn--sm"
              >
                <Plus aria-hidden="true" />
                <span>Tambah Unit Pertama</span>
              </Link>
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
          <div className="flex flex-col gap-6">
            {groupUnitsByBlock(visibleUnits).map((group, gIdx, arr) => {
              const groupGridClass = getUnitCatalogGridClass(
                layoutMode,
                group.units.length
              );
              const showGroupHeader = arr.length > 1 || Boolean(group.label);
              return (
                <div
                  key={group.key || "tanpa-blok"}
                  className={`flex flex-col gap-2.5 ${
                    gIdx > 0
                      ? "pt-5 border-t border-[#E6E3DC] dark:border-white/12"
                      : ""
                  }`}
                >
                  {showGroupHeader ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[13.5px] text-[#171412] dark:text-[#F5F2EC]">
                        {group.label ?? "Tanpa Blok"}
                      </span>
                      <span className="bento-muted !text-[12px]">
                        {group.totalAvailable} tersedia dari {group.totalUnits} unit
                      </span>
                    </div>
                  ) : null}
                  <div className={groupGridClass}>
                    {group.units.map((unit) => (
                      <UnitCatalogCard
                        key={unit.id}
                        unit={unit}
                        projectName={projectName}
                        onOpenPhoto={() => openUnitMedia(unit, "unit_photo")}
                        actions={renderUnitActions(unit)}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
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
                  `${totalAvailable} tersedia dari ${totalUnits} unit di ${projectName}`}
              </p>
            </div>
            <Link href={addUnitHref} className="vk-btn vk-btn--primary">
              <Plus aria-hidden="true" />
              <span>Tambah Unit</span>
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

          {units.length === 0 ? (
            <div className="bento-state" data-state="empty">
              <p className="bento-muted">
                Belum ada unit perum yang dicatat untuk perumahan ini.
                Tambahkan foto, denah, dan unit 1-per-1 agar stok dan harga
                terakumulasi otomatis.
              </p>
              <div>
                <Link href={addUnitHref} className="vk-btn vk-btn--primary">
                  <Plus aria-hidden="true" />
                  <span>Tambah Unit Pertama</span>
                </Link>
              </div>
            </div>
          ) : null}
        </RevealCard>
      </div>

      {units.length > 0 ? (
        <div className="bento-span-12 flex flex-col gap-6">
          {groupUnitsByBlock(units).map((group, gIdx, arr) => {
            const showGroupHeader = arr.length > 1 || Boolean(group.label);
            return (
              <div
                key={group.key || "tanpa-blok"}
                className={`flex flex-col gap-2.5 ${
                  gIdx > 0
                    ? "pt-5 border-t border-[var(--vk-color-border)]"
                    : ""
                }`}
              >
                {showGroupHeader ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[14px]">
                      {group.label ?? "Tanpa Blok"}
                    </span>
                    <span className="bento-muted !text-[12px]">
                      {group.totalAvailable} tersedia dari {group.totalUnits} unit
                    </span>
                  </div>
                ) : null}
                <div className="dp-catalog-grid">
                  {group.units.map((unit) => (
                    <UnitCatalogCard
                      key={unit.id}
                      unit={unit}
                      projectName={projectName}
                      onOpenPhoto={() => openUnitMedia(unit, "unit_photo")}
                      actions={renderUnitActions(unit)}
                      animate
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
      )}

      <UnitMediaLightbox
        open={Boolean(lightboxUnit)}
        onClose={() => setLightboxUnit(null)}
        title={lightboxUnit ? formatUnitLabel(lightboxUnit.unit) : ""}
        subtitle={projectName}
        unitPhotos={
          lightboxUnit
            ? lightboxUnit.unit.unitPhotos?.length
              ? lightboxUnit.unit.unitPhotos
              : lightboxUnit.unit.photoUrl
                ? ([
                    {
                      id: lightboxUnit.unit.id,
                      assetId: lightboxUnit.unit.id,
                      kind: "unit_photo",
                      label: null,
                      thumbnailUrl: lightboxUnit.unit.photoUrl,
                      fullUrl:
                        lightboxUnit.unit.photoFullUrl ??
                        lightboxUnit.unit.photoUrl,
                    },
                  ] as UnitMediaItem[])
                : []
            : []
        }
        floorPlans={lightboxUnit?.unit.floorPlans ?? []}
        initialTab={lightboxUnit?.tab ?? "unit_photo"}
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
          {soldTarget?.unitsTotal === 1 ? (
            <>
              Unit <strong>{formatUnitLabel(soldTarget)}</strong> pada{" "}
              <strong>{projectName}</strong> akan ditandai{" "}
              <strong>Terjual</strong>. Total stok perumahan akan diperbarui
              otomatis dan dicatat di riwayat.
            </>
          ) : (
            <>
              Stok{" "}
              <strong>{soldTarget ? formatUnitLabel(soldTarget) : ""}</strong>{" "}
              pada <strong>{projectName}</strong> akan berkurang{" "}
              <strong>1 unit</strong> (dari {soldTarget?.unitsAvailable ?? 0}{" "}
              menjadi {Math.max(0, (soldTarget?.unitsAvailable ?? 1) - 1)}). Nama
              Anda dan waktu konfirmasi dicatat di riwayat.
            </>
          )}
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
          {undoTarget?.unitsTotal === 1 ? (
            <>
              Status unit <strong>{formatUnitLabel(undoTarget)}</strong> akan
              dikembalikan menjadi <strong>Tersedia</strong>.
            </>
          ) : (
            <>
              Stok{" "}
              <strong>{undoTarget ? formatUnitLabel(undoTarget) : ""}</strong>{" "}
              akan dikembalikan <strong>+1 unit</strong> (dari{" "}
              {undoTarget?.unitsAvailable ?? 0} menjadi{" "}
              {(undoTarget?.unitsAvailable ?? 0) + 1}).
            </>
          )}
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
            {mutating
              ? "Menyimpan..."
              : undoTarget?.unitsTotal === 1
                ? "Ya, Kembalikan Tersedia"
                : "Ya, Kembalikan 1 Stok"}
          </button>
        </div>
      </AccessibleModal>

      <AccessibleModal
        open={Boolean(deleteTarget)}
        onClose={() => !mutating && setDeleteTarget(null)}
        title={
          deleteTarget?.unitsTotal === 1 ? "Hapus Unit?" : "Hapus Kelompok Unit?"
        }
      >
        <p className="bento-muted">
          Unit{" "}
          <strong>{deleteTarget ? formatUnitLabel(deleteTarget) : ""}</strong>{" "}
          akan dihapus permanen dari <strong>{projectName}</strong>. Foto dan
          denah pada pustaka perumahan tetap aman dan tidak ikut terhapus.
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
