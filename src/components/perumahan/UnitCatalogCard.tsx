"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Home } from "lucide-react";
import { CollapsibleMotion, RevealCard } from "@/components/motion";
import { formatBuildingStatus, formatRupiah } from "@/lib/format";
import type { UnitMediaItem } from "@/lib/unit-assets";

export const UNIT_NOTE_COLLAPSE_THRESHOLD = 42;

export function isLongUnitNote(rawNotes: string | null | undefined): boolean {
  const trimmed = rawNotes?.trim() ?? "";
  if (!trimmed) return false;
  return trimmed.includes("\n") || trimmed.length > UNIT_NOTE_COLLAPSE_THRESHOLD;
}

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
  staggerIndex?: number;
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
  staggerIndex = 0,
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

  const trimmedNotes = unit.notes?.trim() ?? "";
  const isLongNote = isLongUnitNote(trimmedNotes);
  const firstLineNote = trimmedNotes.split(/\r?\n/)[0]?.trim() ?? "";
  const [noteExpanded, setNoteExpanded] = useState(false);
  const [isOverflowing, setIsOverflowing] = useState(false);
  const previewRef = useRef<HTMLElement | null>(null);
  const notePanelId = useId();

  useEffect(() => {
    if (!trimmedNotes || isLongNote || noteExpanded) return;
    const el = previewRef.current;
    if (!el) return;

    const measure = () => {
      setIsOverflowing(el.scrollWidth > el.clientWidth + 1);
    };

    const rafId = window.requestAnimationFrame(measure);
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(measure);
      observer.observe(el);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      observer?.disconnect();
    };
  }, [trimmedNotes, isLongNote, noteExpanded]);

  const isExpandableNote = Boolean(trimmedNotes) && (isLongNote || isOverflowing);

  const metaLine = trimmedNotes
    ? trimmedNotes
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

        {isExpandableNote ? (
          <div className="flex flex-col min-w-0">
            <button
              type="button"
              onClick={() => setNoteExpanded((prev) => !prev)}
              aria-expanded={noteExpanded}
              aria-controls={notePanelId}
              aria-label={
                noteExpanded
                  ? `Tutup keterangan ${title}`
                  : `Lihat keterangan lengkap ${title}`
              }
              className="group flex w-full min-h-[24px] items-center justify-between gap-2 rounded bg-transparent border-0 p-0 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--vk-focus-ring)]"
            >
              <span
                ref={(node) => {
                  previewRef.current = node;
                }}
                className="bento-muted !text-[11.5px] truncate min-w-0 flex-1 transition-colors group-hover:text-[var(--vk-color-text)]"
                title={noteExpanded ? undefined : trimmedNotes}
              >
                {noteExpanded ? "Keterangan" : firstLineNote}
              </span>
              <ChevronDown
                size={14}
                aria-hidden="true"
                className={`shrink-0 text-[var(--vk-color-muted)] transition-transform duration-300 group-hover:text-[var(--vk-color-text)] motion-reduce:transition-none ${
                  noteExpanded ? "rotate-180" : "rotate-0"
                }`}
              />
            </button>
            <CollapsibleMotion
              open={noteExpanded}
              id={notePanelId}
              innerClassName="pt-1"
            >
              <p className="whitespace-pre-wrap break-words text-[11.5px] leading-[1.55] text-[var(--vk-color-muted)]">
                {trimmedNotes}
              </p>
            </CollapsibleMotion>
          </div>
        ) : (
          <p
            ref={
              trimmedNotes
                ? (node) => {
                    previewRef.current = node;
                  }
                : undefined
            }
            className="bento-muted !text-[11.5px] truncate"
            title={metaLine}
          >
            {metaLine}
          </p>
        )}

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
      <RevealCard
        className={cardClassName}
        staggerIndex={staggerIndex}
        hoverY={isExpandableNote ? 0 : -2}
        hoverScale={isExpandableNote ? 1 : 1.005}
        spotlight
      >
        {content}
      </RevealCard>
    );
  }

  return <article className={cardClassName}>{content}</article>;
}
