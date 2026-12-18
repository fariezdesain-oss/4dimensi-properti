"use client";

import type { ReactNode } from "react";
import { Home } from "lucide-react";
import { RevealCard } from "@/components/motion";
import { formatBuildingStatus, formatRupiah } from "@/lib/format";

export interface UnitCatalogCardData {
  id: string;
  blockName: string | null;
  typeName: string;
  buildingStatus: "siap_huni" | "indent" | "siap_bangun";
  unitsTotal: number;
  unitsAvailable: number;
  price: number | null;
  notes?: string | null;
  photoUrl?: string | null;
  photoFullUrl?: string | null;
}

export interface UnitCatalogCardProps {
  unit: UnitCatalogCardData;
  projectName: string;
  onOpenPhoto?: (url: string) => void;
  actions?: ReactNode;
  animate?: boolean;
}

export function formatUnitCardTitle(
  unit: Pick<UnitCatalogCardData, "blockName" | "typeName">
): string {
  return unit.blockName?.trim()
    ? `${unit.blockName.trim()} · Tipe ${unit.typeName}`
    : `Tipe ${unit.typeName}`;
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
  const isLow = unit.unitsAvailable > 0 && unit.unitsAvailable <= 3;
  const title = formatUnitCardTitle(unit);
  const soldCount = Math.max(0, unit.unitsTotal - unit.unitsAvailable);
  const metaLine = unit.notes?.trim()
    ? unit.notes.trim()
    : soldCount > 0
      ? `Terjual ${soldCount} · Total ${unit.unitsTotal} unit`
      : `Total ${unit.unitsTotal} unit`;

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
              title={projectName}
            >
              {projectName}
            </p>
          </div>
          <span
            className={`bento-badge shrink-0 ${
              isOut ? "bento-badge--danger" : "bento-badge--komersil"
            }`}
          >
            {isOut ? "Habis Terjual" : formatBuildingStatus(unit.buildingStatus)}
          </span>
        </div>

        <div
          className="flex items-center justify-between gap-2 pt-2"
          style={{ borderTop: "1px solid var(--vk-color-border)" }}
        >
          <span className="bento-num text-[13.5px] truncate">
            {formatRupiah(unit.price)}
          </span>
          {isOut ? (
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
          <div className="mt-auto pt-1 flex items-center gap-1.5">{actions}</div>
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
