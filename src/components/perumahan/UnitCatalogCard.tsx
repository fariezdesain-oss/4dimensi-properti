"use client";

import type { ReactNode } from "react";
import { Home } from "lucide-react";
import { RevealCard } from "@/components/motion";
import { formatBuildingStatus, formatRupiah } from "@/lib/format";
import type { UnitMediaItem } from "@/lib/unit-assets";

export interface UnitCatalogCardData {
  id: string;
  blockName: string | null;
  unitCode?: string | null;
  typeName: string;
  buildingStatus: "siap_huni" | "indent" | "siap_bangun";
  unitsTotal: number;
  unitsAvailable: number;
  unitsBooked?: number;
  price: number | null;
  notes?: string | null;
  photoUrl?: string | null;
  photoFullUrl?: string | null;
  unitPhotos?: UnitMediaItem[];
  floorPlans?: UnitMediaItem[];
}

export interface UnitCatalogCardProps {
  unit: UnitCatalogCardData;
  projectName: string;
  onOpenPhoto?: (url: string) => void;
  actions?: ReactNode;
  animate?: boolean;
}

export function formatUnitCardTitle(
  unit: Pick<UnitCatalogCardData, "blockName" | "unitCode" | "typeName">
): string {
  const code = unit.unitCode?.trim();
  const block = unit.blockName?.trim();
  if (code) {
    return block ? `${block} · ${code}` : `Unit ${code}`;
  }
  return block ? `${block} · Tipe ${unit.typeName}` : `Tipe ${unit.typeName}`;
}

export function getUnitCatalogGridClass(
  mode: "wide" | "column",
  count: number
): string {
  if (mode === "column") {
    return "grid grid-cols-1 sm:grid-cols-2 gap-3";
  }
  if (count <= 3) {
    return "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3";
  }
  return "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3";
}

export function UnitCatalogCard({
  unit,
  projectName,
  onOpenPhoto,
  actions,
  animate = false,
}: UnitCatalogCardProps) {
  const isOut = unit.unitsAvailable <= 0;
  const isSingle = unit.unitsTotal === 1;
  const bookedCount = unit.unitsBooked ?? 0;
  const isBookedSingle = isSingle && bookedCount > 0;
  const isSoldSingle = isSingle && isOut && !isBookedSingle;
  const isAllSold = isOut && bookedCount === 0;
  const isLow = !isSingle && unit.unitsAvailable > 0 && unit.unitsAvailable <= 3;
  const title = formatUnitCardTitle(unit);
  const subtitle = unit.unitCode?.trim()
    ? `Tipe ${unit.typeName} · ${projectName}`
    : projectName;
  const soldCount = Math.max(0, unit.unitsTotal - unit.unitsAvailable - bookedCount);
  const photoCount = unit.unitPhotos?.length ?? (unit.photoUrl ? 1 : 0);
  const floorPlanCount = unit.floorPlans?.length ?? 0;

  const mediaSummaryParts: string[] = [];
  if (photoCount > 0) mediaSummaryParts.push(`${photoCount} foto`);
  if (floorPlanCount > 0) mediaSummaryParts.push(`${floorPlanCount} denah`);
  const mediaSummary = mediaSummaryParts.join(" · ");

  const multiMetaParts: string[] = [];
  if (bookedCount > 0) multiMetaParts.push(`Dibooking ${bookedCount}`);
  if (soldCount > 0) multiMetaParts.push(`Terjual ${soldCount}`);
  multiMetaParts.push(`Total ${unit.unitsTotal} unit`);

  const metaLine = unit.notes?.trim()
    ? unit.notes.trim()
    : mediaSummary
      ? mediaSummary
      : isSingle
        ? isBookedSingle
          ? "Status: Sudah dibooking"
          : isSoldSingle
            ? "Status: Sudah terjual"
            : "Status: Siap dipasarkan"
        : multiMetaParts.join(" · ");

  const cardClassName = "bento-tile bento-tile--flush dp-catalog-card vk-card";

  const content = (
    <>
      {unit.photoUrl ? (
        onOpenPhoto ? (
          <button
            type="button"
            onClick={() => onOpenPhoto(unit.photoFullUrl ?? unit.photoUrl!)}
            className="bento-media block w-full p-0 border-0 bg-transparent cursor-zoom-in"
            aria-label={`Perbesar foto ${title}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={unit.photoUrl}
              alt={`Foto ${title}`}
              width={480}
              height={270}
              className="w-full h-full object-cover"
            />
          </button>
        ) : (
          <div className="bento-media">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={unit.photoUrl}
              alt={`Foto ${title}`}
              width={480}
              height={270}
              className="w-full h-full object-cover"
            />
          </div>
        )
      ) : (
        <div className="bento-media flex flex-col items-center justify-center gap-1 bg-black/[0.03] dark:bg-white/[0.04] text-[11.5px] text-[#575049] dark:text-[#B5AEA3]">
          <Home
            size={22}
            style={{ width: 22, height: 22, flexShrink: 0 }}
            aria-hidden="true"
          />
          <span className="font-medium truncate max-w-[85%]">
            {unit.typeName}
          </span>
        </div>
      )}

      <div className="dp-catalog-body">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3
              className="bento-tile-title !text-[15px] !leading-[1.25] truncate"
              title={title}
            >
              {title}
            </h3>
            <p
              className="bento-muted !text-[12px] truncate mt-0.5"
              title={subtitle}
            >
              {subtitle}
            </p>
          </div>
          <span
            className={`bento-badge shrink-0 ${
              isAllSold ? "bento-badge--danger" : "bento-badge--komersil"
            }`}
          >
            {isAllSold ? "Habis Terjual" : formatBuildingStatus(unit.buildingStatus)}
          </span>
        </div>

        <div
          className="flex items-center justify-between gap-2 pt-2"
          style={{ borderTop: "1px solid var(--vk-color-border)" }}
        >
          <span className="bento-num text-[13.5px] truncate">
            {formatRupiah(unit.price)}
          </span>
          {isSingle ? (
            isBookedSingle ? (
              <span className="bento-badge shrink-0 bento-badge--warn">
                Dibooking
              </span>
            ) : isSoldSingle ? (
              <span className="bento-badge shrink-0 bento-badge--danger">
                Terjual
              </span>
            ) : (
              <span className="bento-badge shrink-0 bento-badge--ok">
                Tersedia
              </span>
            )
          ) : isOut && bookedCount > 0 ? (
            <span className="bento-badge shrink-0 bento-badge--warn">
              Dibooking: {bookedCount}
            </span>
          ) : isOut ? (
            <span className="bento-muted !text-[12px] shrink-0">
              0/{unit.unitsTotal} unit
            </span>
          ) : isLow ? (
            <span className="bento-badge shrink-0 bento-badge--warn">
              Menipis: {unit.unitsAvailable}
            </span>
          ) : (
            <span className="bento-badge shrink-0 bento-badge--ok">
              {unit.unitsAvailable === unit.unitsTotal
                ? `${unit.unitsAvailable} unit`
                : `Sisa ${unit.unitsAvailable}/${unit.unitsTotal}`}
            </span>
          )}
        </div>

        <p className="bento-muted !text-[11.5px] truncate" title={metaLine}>
          {metaLine}
        </p>

        {actions ? (
          <div className="dp-catalog-actions mt-auto pt-1 min-w-0">
            {actions}
          </div>
        ) : null}
      </div>
    </>
  );

  if (animate) {
    return (
      <RevealCard className={cardClassName} spotlight>
        {content}
      </RevealCard>
    );
  }

  return <article className={cardClassName}>{content}</article>;
}
