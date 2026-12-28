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
import { RevealCard, ScrollReveal } from "@/components/motion";
import {
  UnitCatalogCard,
  getUnitCatalogGridClass,
} from "@/components/perumahan/UnitCatalogCard";
import { UnitFormModal, type UnitItem } from "@/components/perumahan/UnitFormModal";
import { UnitMediaLightbox } from "@/components/perumahan/UnitMediaLightbox";
import type { PublicUnitCardStyle } from "@/components/public-project/PublicUnitCatalog";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import {
  getSoldOutLabel,
  getSoldVerb,
  normalizePropertyType,
  supportsBuildingStatus,
  type PropertyType,
} from "@/lib/property-type";
import {
  UNIT_CATALOG_SORT_OPTIONS,
  groupUnitsByBlock,
  shouldShowUnitControls,
  sortUnitsCatalog,
  type UnitAssetKind,
  type UnitCatalogSortKey,
  type UnitMediaItem,
} from "@/lib/unit-assets";
import { OFFLINE_MUTATION_MESSAGE, useOnlineStatus } from "@/lib/use-online-status";
import { emitRealtimeDataUpdate } from "@/lib/use-realtime-sync";

type UnitFilterKey = "all" | "available" | "siap_huni" | "indent" | "siap_bangun";

export interface ProjectUnitsPanelProps {
  projectId: string;
  projectName: string;
  propertyType?: PropertyType;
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
  propertyType,
  units,
  onUnitsChanged,
  title = "Daftar Unit Properti",
  subtitle,
  embedded = false,
  layoutMode = "wide",
  cardStyle = "portal",
  headingSerif = false,
  onOpenPhoto,
}: ProjectUnitsPanelProps) {
  const isOnline = useOnlineStatus();
  const propType = normalizePropertyType(propertyType);
  const soldVerb = getSoldVerb(propType);
  const soldVerbLower = soldVerb.toLowerCase();
  const soldOutLabel = getSoldOutLabel(propType);

  const [mutating, setMutating] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [filter, setFilter] = useState<UnitFilterKey>("all");
  const [sortBy, setSortBy] = useState<UnitCatalogSortKey>("default");

  const [editTarget, setEditTarget] = useState<UnitItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UnitItem | null>(null);
  const [soldTarget, setSoldTarget] = useState<UnitItem | null>(null);
  const [confirmMode, setConfirmMode] = useState<"booked" | "sold">("sold");
  const [undoTarget, setUndoTarget] = useState<{
    unit: UnitItem;
    target: "sold" | "booked";
  } | null>(null);
  const [lightboxUnit, setLightboxUnit] = useState<{
    unit: UnitItem;
    tab: UnitAssetKind;
  } | null>(null);

  const totalAvailable = units.reduce((sum, u) => sum + u.unitsAvailable, 0);
  const totalUnits = units.reduce((sum, u) => sum + u.unitsTotal, 0);
  const showControls = embedded && shouldShowUnitControls(units.length);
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
        setActionError(data.error ?? "Gagal menghapus unit.");
        setDeleteTarget(null);
        return;
      }

      const nextUnits = units.filter((item) => item.id !== deleteTarget.id);
      const msg = `Unit ${formatUnitLabel(deleteTarget)} berhasil dihapus.`;
      setSuccessMsg(msg);
      setDeleteTarget(null);
      emitRealtimeDataUpdate();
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

    const bookedCount = soldTarget.unitsBooked ?? 0;
    if (confirmMode === "booked" && soldTarget.unitsAvailable <= 0) {
      setActionError("Tidak ada stok tersedia untuk ditandai Dibooking.");
      setSoldTarget(null);
      return;
    }
    if (confirmMode === "sold" && soldTarget.unitsAvailable <= 0 && bookedCount <= 0) {
      setActionError("Stok unit ini sudah habis (0 unit tersisa).");
      setSoldTarget(null);
      return;
    }

    setMutating(true);
    try {
      const res = await fetch(`/api/units/${soldTarget.id}/sold`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: confirmMode }),
      });
      const data = (await res.json()) as {
        unit?: UnitItem;
        projectStatus?: "active" | "sold_out";
        error?: string;
      };
      if (!res.ok || !data.unit) {
        setActionError(
          data.error ??
            (confirmMode === "booked"
              ? "Gagal menandai unit dibooking. Periksa sinyal lalu ketuk ulang."
              : "Gagal menandai unit terjual. Periksa sinyal lalu ketuk ulang.")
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
      const statusText = confirmMode === "booked" ? "dibooking" : soldVerbLower;
      const msg = `1 unit ${formatUnitLabel(updatedUnit)} ditandai ${statusText} (sisa ${updatedUnit.unitsAvailable} unit).${
        data.projectStatus === "sold_out"
          ? ` Seluruh stok habis: status properti otomatis ${soldOutLabel}.`
          : ""
      }`;
      setSuccessMsg(msg);
      setSoldTarget(null);
      emitRealtimeDataUpdate();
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

    const { unit: targetUnit, target: undoMode } = undoTarget;
    const bookedCount = targetUnit.unitsBooked ?? 0;

    if (undoMode === "booked" && bookedCount <= 0) {
      setActionError("Tidak ada status dibooking yang dapat dibatalkan.");
      setUndoTarget(null);
      return;
    }
    if (undoMode === "sold" && targetUnit.unitsAvailable + bookedCount >= targetUnit.unitsTotal) {
      setActionError(
        "Stok tersedia sudah sama dengan jumlah total unit sehingga tidak dapat dibatalkan."
      );
      setUndoTarget(null);
      return;
    }

    setMutating(true);
    try {
      const res = await fetch(`/api/units/${targetUnit.id}/undo-sold`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target: undoMode }),
      });
      const data = (await res.json()) as {
        unit?: UnitItem;
        projectStatus?: "active" | "sold_out";
        error?: string;
      };
      if (!res.ok || !data.unit) {
        setActionError(
          data.error ??
            (undoMode === "booked"
              ? "Gagal membatalkan status dibooking unit."
              : "Gagal membatalkan status terjual unit.")
        );
        setUndoTarget(null);
        return;
      }

      const updatedUnit: UnitItem = {
        ...data.unit,
        photoUrl: targetUnit.photoUrl ?? data.unit.photoUrl ?? null,
        photoFullUrl: targetUnit.photoFullUrl ?? data.unit.photoFullUrl ?? null,
        unitPhotos: targetUnit.unitPhotos ?? data.unit.unitPhotos ?? [],
        floorPlans: targetUnit.floorPlans ?? data.unit.floorPlans ?? [],
      };
      const nextUnits = units.map((item) =>
        item.id === targetUnit.id ? updatedUnit : item
      );
      const labelAction =
        undoMode === "booked" ? "Batalkan Dibooking" : `Batalkan ${soldVerb}`;
      const msg = `Koreksi ${labelAction} diterapkan pada ${formatUnitLabel(updatedUnit)}. Stok kembali menjadi ${updatedUnit.unitsAvailable} unit.`;
      setSuccessMsg(msg);
      setUndoTarget(null);
      emitRealtimeDataUpdate();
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
    const bookedCount = unit.unitsBooked ?? 0;
    const soldCount = Math.max(0, unit.unitsTotal - unit.unitsAvailable - bookedCount);
    const isLow = !isSingle && unit.unitsAvailable > 0 && unit.unitsAvailable <= 3;
    const canUndoSold = soldCount > 0;
    const canUndoBooked = bookedCount > 0;
    const unitLabel = formatUnitLabel(unit);
    const hasFloorPlan = (unit.floorPlans?.length ?? 0) > 0;

    return (
      <>
        {isSingle && bookedCount > 0 ? (
          <>
            <button
              type="button"
              disabled={mutating}
              onClick={() => {
                setConfirmMode("sold");
                setSoldTarget(unit);
              }}
              className="vk-btn dp-catalog-btn flex-1 min-w-0 justify-center vk-btn--primary dp-btn-emerald-luxury order-last lg:order-none"
              title={`Ubah status dibooking menjadi ${soldVerbLower}`}
            >
              <span>{soldVerb}</span>
            </button>
            <button
              type="button"
              disabled={mutating}
              onClick={() => setUndoTarget({ unit, target: "booked" })}
              className="vk-btn dp-catalog-btn dp-catalog-btn--icon shrink-0 order-3 lg:order-none"
              aria-label={`Batalkan dibooking ${unitLabel}`}
              title="Batalkan Dibooking"
            >
              <RotateCcw size={13} aria-hidden="true" />
            </button>
          </>
        ) : isSingle && isOut ? (
          <button
            type="button"
            disabled={mutating}
            onClick={() => setUndoTarget({ unit, target: "sold" })}
            className="vk-btn dp-catalog-btn flex-1 min-w-0 justify-center order-last lg:order-none"
            aria-label={`Batalkan terjual ${unitLabel}`}
            title="Batalkan Terjual"
          >
            <RotateCcw size={13} aria-hidden="true" />
            <span>Batal</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={(isOut && bookedCount <= 0) || mutating}
            onClick={() => {
              setConfirmMode("sold");
              setSoldTarget(unit);
            }}
            className={`vk-btn dp-catalog-btn flex-1 min-w-0 justify-center order-last lg:order-none ${
              isLow ? "vk-btn--accent" : "vk-btn--primary dp-btn-emerald-luxury"
            }`}
            title={
              isSingle
                ? `Ubah status unit (Dibooking / ${soldVerb})`
                : `Tandai 1 unit Dibooking atau ${soldVerb}`
            }
          >
            <span>{isSingle ? soldVerb : `${soldVerb} 1`}</span>
          </button>
        )}
        {hasFloorPlan ? (
          <button
            type="button"
            onClick={() => openUnitMedia(unit, "floor_plan")}
            className="vk-btn dp-btn-denah-luxury dp-catalog-btn flex-1 min-w-0 justify-center order-2 lg:order-none"
            title="Lihat denah unit"
          >
            <span>Denah</span>
          </button>
        ) : null}
        <button
          type="button"
          disabled={mutating}
          onClick={() => setEditTarget(unit)}
          className="vk-btn dp-catalog-btn flex-1 min-w-0 justify-center order-1 lg:order-none"
          aria-label={`Ubah ${unitLabel}`}
          title="Ubah Unit"
        >
          <span>Ubah</span>
        </button>
        {!isSingle && (canUndoSold || canUndoBooked) ? (
          <button
            type="button"
            disabled={mutating}
            onClick={() =>
              setUndoTarget({
                unit,
                target: canUndoBooked ? "booked" : "sold",
              })
            }
            className="vk-btn dp-catalog-btn dp-catalog-btn--icon shrink-0 order-3 lg:order-none"
            aria-label={
              canUndoBooked
                ? `Batalkan dibooking ${unitLabel}`
                : `Batalkan terjual ${unitLabel}`
            }
            title={canUndoBooked ? "Batalkan Dibooking" : "Batalkan Terjual"}
          >
            <RotateCcw size={14} aria-hidden="true" />
          </button>
        ) : null}
        <button
          type="button"
          disabled={mutating}
          onClick={() => setDeleteTarget(unit)}
          className="vk-btn dp-catalog-btn dp-catalog-btn--icon shrink-0 order-first lg:order-none !bg-none !border-[#FECACA] dark:!border-[#7F1D1D] !bg-[#FEF2F2] dark:!bg-[#450A0A]/50 hover:!bg-[#FEE2E2] dark:hover:!bg-[#7F1D1D]/60"
          style={{ color: "var(--vk-color-danger-text)" }}
          aria-label={`Hapus ${unitLabel}`}
          title="Hapus Unit"
        >
          <Trash2 size={14} aria-hidden="true" />
        </button>
      </>
    );
  };

  const renderEmbeddedSection = () => {
    const filterChoices: Array<{ id: UnitFilterKey; label: string }> =
      supportsBuildingStatus(propType)
        ? [
            { id: "all", label: `Semua (${units.length})` },
            { id: "available", label: "Tersedia" },
            { id: "siap_huni", label: "Siap Huni" },
            { id: "siap_bangun", label: "Siap Bangun" },
            { id: "indent", label: "Indent" },
          ]
        : [
            { id: "all", label: `Semua (${units.length})` },
            { id: "available", label: "Tersedia" },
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
        <ScrollReveal className="flex flex-col gap-3">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <h2 className={headingClass}>{headingLabel}</h2>
              <p className="text-[13px] text-[#575049] dark:text-[#B5AEA3] mt-0.5">
                {units.length === 0
                  ? "Belum ada unit yang dicatat."
                  : `${totalAvailable} tersedia dari ${totalUnits} unit${
                      blockGroups.length > 1 ? ` · ${blockGroups.length} blok` : ""
                    }`}
              </p>
            </div>

            <div className="w-full sm:w-auto flex items-center gap-2 shrink-0">
              {showControls ? (
                <>
                  <label htmlFor="internal-unit-sort" className="sr-only">
                    Urutkan unit
                  </label>
                  <select
                    id="internal-unit-sort"
                    className="bento-select flex-1 min-w-0 sm:flex-none sm:!w-auto !min-h-[44px] sm:!min-h-[36px] !py-1.5 sm:!py-1 !text-[13px] sm:!text-[12.5px]"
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
                className={`dp-pub-btn dp-pub-btn--primary dp-pub-btn--sm shrink-0 !min-h-[44px] sm:!min-h-[36px] whitespace-nowrap ${
                  showControls ? "" : "w-full sm:w-auto justify-center"
                }`}
              >
                <Plus aria-hidden="true" />
                <span>Tambah Unit</span>
              </Link>
            </div>
          </div>

          {showControls ? (
            <div
              className="bento-chips flex-nowrap overflow-x-auto gap-2 sm:flex-wrap sm:overflow-visible sm:gap-1.5"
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
                    className={`bento-chip shrink-0 !min-h-[44px] sm:!min-h-[32px] !px-3.5 sm:!px-3 !text-[13px] sm:!text-[12px] ${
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
        </ScrollReveal>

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
          <ScrollReveal
            className="rounded-2xl border border-[#E6E3DC] dark:border-white/12 bg-white dark:bg-[#1A1815] p-5 flex flex-col gap-3"
            data-state="empty"
          >
            <p className="text-[13.5px] text-[#575049] dark:text-[#B5AEA3]">
              Belum ada unit untuk properti ini. Tambahkan blok atau tipe unit agar harga, foto unit, dan ketersediaan stok langsung tampil di gaya pilihan ini maupun tautan publik.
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
          </ScrollReveal>
        ) : visibleUnits.length === 0 ? (
          <ScrollReveal className="rounded-2xl border border-[#E6E3DC] dark:border-white/12 bg-white dark:bg-[#1A1815] p-4 flex flex-col gap-2.5">
            <p className="text-[13.5px] text-[#575049] dark:text-[#B5AEA3]">
              Tidak ada unit yang cocok dengan filter ini.
            </p>
            <div className="flex justify-end sm:justify-start">
              <button
                type="button"
                onClick={() => setFilter("all")}
                className="dp-pub-btn dp-pub-btn--sm"
              >
                Tampilkan Semua Unit
              </button>
            </div>
          </ScrollReveal>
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
                    <ScrollReveal className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[13.5px] text-[#171412] dark:text-[#F5F2EC]">
                        {group.label ?? "Tanpa Blok"}
                      </span>
                      <span className="bento-muted !text-[12px]">
                        {group.totalAvailable} tersedia dari {group.totalUnits} unit
                      </span>
                    </ScrollReveal>
                  ) : null}
                  <div className={groupGridClass}>
                    {group.units.map((unit) => (
                      <ScrollReveal
                        key={unit.id}
                        className="h-full"
                      >
                        <UnitCatalogCard
                          unit={unit}
                          projectName={projectName}
                          propertyType={propType}
                          cardStyle={cardStyle}
                          onOpenPhoto={() => openUnitMedia(unit, "unit_photo")}
                          actions={renderUnitActions(unit)}
                        />
                      </ScrollReveal>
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
            <Link
              href={addUnitHref}
              className="vk-btn vk-btn--accent hidden lg:inline-flex"
            >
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
                Belum ada unit yang dicatat untuk properti ini.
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
                  <ScrollReveal className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[14px]">
                      {group.label ?? "Tanpa Blok"}
                    </span>
                    <span className="bento-muted !text-[12px]">
                      {group.totalAvailable} tersedia dari {group.totalUnits} unit
                    </span>
                  </ScrollReveal>
                ) : null}
                <div className="dp-catalog-grid">
                  {group.units.map((unit, uIdx) => (
                    <UnitCatalogCard
                      key={unit.id}
                      unit={unit}
                      projectName={projectName}
                      propertyType={propType}
                      cardStyle={cardStyle}
                      onOpenPhoto={() => openUnitMedia(unit, "unit_photo")}
                      actions={renderUnitActions(unit)}
                      animate
                      staggerIndex={uIdx}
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
        projectName={projectName}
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
        propertyType={propType}
        initialUnit={editTarget}
        onSaved={({ unit, projectStatus }) => {
          const nextUnits = units.map((item) =>
            item.id === unit.id ? unit : item
          );
          const msg = `Perubahan unit ${formatUnitLabel(unit)} disimpan.`;
          setSuccessMsg(msg);
          emitRealtimeDataUpdate();
          onUnitsChanged(nextUnits, { projectStatus, message: msg });
        }}
      />

      <AccessibleModal
        open={Boolean(soldTarget)}
        onClose={() => !mutating && setSoldTarget(null)}
        title="Konfirmasi Status Unit"
      >
        <p className="bento-muted">
          {soldTarget?.unitsTotal === 1 ? (
            <>
              Pilih status terbaru untuk unit{" "}
              <strong>{formatUnitLabel(soldTarget)}</strong> pada{" "}
              <strong>{projectName}</strong>.
            </>
          ) : (
            <>
              Pilih status untuk <strong>1 unit</strong> pada{" "}
              <strong>{soldTarget ? formatUnitLabel(soldTarget) : ""}</strong>{" "}
              ({projectName}). Total stok akan diperbarui otomatis dan dicatat
              di riwayat.
            </>
          )}
        </p>

        <div
          role="radiogroup"
          aria-label="Pilih status unit"
          className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
        >
          <button
            type="button"
            role="radio"
            aria-checked={confirmMode === "booked"}
            disabled={mutating || (soldTarget?.unitsAvailable ?? 0) <= 0}
            onClick={() => setConfirmMode("booked")}
            className={`text-left rounded-xl border p-3 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              confirmMode === "booked"
                ? "border-[#D4A75A] bg-[#FDF6E9] text-[#7A4E16] dark:border-[#6B4E26] dark:bg-[#261D10] dark:text-[#EAC996]"
                : "border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] text-[var(--vk-color-text)] hover:border-[var(--vk-border-strong)]"
            }`}
          >
            <span className="block text-[13.5px] font-bold">Dibooking</span>
            <span className="block text-[12px] mt-0.5 opacity-90">
              {soldTarget && soldTarget.unitsAvailable <= 0
                ? "Unit sudah dalam status dibooking."
                : "Tanda jadi/booking masuk, unit ditahan sementara."}
            </span>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={confirmMode === "sold"}
            disabled={mutating}
            onClick={() => setConfirmMode("sold")}
            className={`text-left rounded-xl border p-3 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              confirmMode === "sold"
                ? "border-[#78BFA0] bg-[#EDF6F1] text-[#124231] dark:border-[#245A46] dark:bg-[#0D281E] dark:text-[#86E5BE]"
                : "border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] text-[var(--vk-color-text)] hover:border-[var(--vk-border-strong)]"
            }`}
          >
            <span className="block text-[13.5px] font-bold">{soldVerb}</span>
            <span className="block text-[12px] mt-0.5 opacity-90">
              Transaksi selesai, stok properti berkurang permanen.
            </span>
          </button>
        </div>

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
            {mutating
              ? "Menyimpan..."
              : confirmMode === "booked"
                ? "Ya, Tandai Dibooking"
                : `Ya, Tandai ${soldVerb}`}
          </button>
        </div>
      </AccessibleModal>

      <AccessibleModal
        open={Boolean(undoTarget)}
        onClose={() => !mutating && setUndoTarget(null)}
        title={
          undoTarget?.target === "booked"
            ? "Batalkan Status Dibooking?"
            : `Batalkan Status ${soldVerb}?`
        }
      >
        <p className="bento-muted">
          {undoTarget?.unit.unitsTotal === 1 ? (
            <>
              Status unit <strong>{formatUnitLabel(undoTarget.unit)}</strong>{" "}
              akan dikembalikan menjadi <strong>Tersedia</strong>.
            </>
          ) : (
            <>
              Stok{" "}
              <strong>
                {undoTarget ? formatUnitLabel(undoTarget.unit) : ""}
              </strong>{" "}
              akan dikembalikan <strong>+1 unit</strong> (dari{" "}
              {undoTarget?.unit.unitsAvailable ?? 0} menjadi{" "}
              {(undoTarget?.unit.unitsAvailable ?? 0) + 1}).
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
              : undoTarget?.unit.unitsTotal === 1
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
          denah pada pustaka properti tetap aman dan tidak ikut terhapus.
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
