"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Bath, BedDouble, ChevronDown, Home, LandPlot } from "lucide-react";
import { CollapsibleMotion, RevealCard } from "@/components/motion";
import {
  formatUnitPrice,
  getSoldOutLabel,
  getSoldVerb,
  getUnitConditionBadgeLabel,
  getUnitSpecRules,
  normalizePropertyType,
  type PropertyType,
  type RentPeriod,
} from "@/lib/property-type";
import type { UnitMediaItem } from "@/lib/unit-assets";

export const UNIT_NOTE_COLLAPSE_THRESHOLD = 42;

export function isLongUnitNote(rawNotes: string | null | undefined): boolean {
  const trimmed = rawNotes?.trim() ?? "";
  if (!trimmed) return false;
  return trimmed.includes("\n") || trimmed.length > UNIT_NOTE_COLLAPSE_THRESHOLD;
}

export type UnitCardStyle =
  | "portal"
  | "editorial"
  | "compact_row"
  | "bento_nested"
  | "outlined_cta"
  | "warm_spacious";

export type UnitSpecKey = "land" | "building" | "bedrooms" | "bathrooms";

export interface UnitSpecItem {
  key: UnitSpecKey;
  label: string;
  title: string;
}

export interface UnitSpecStripTheme {
  containerClass: string;
  itemClass: string;
  iconClass: string;
}

export function buildUnitSpecItems(
  unit: Pick<
    UnitCatalogCardData,
    "landArea" | "buildingArea" | "bedrooms" | "bathrooms"
  >,
  propertyType: PropertyType | string = "perumahan"
): UnitSpecItem[] {
  const rules = getUnitSpecRules(propertyType);
  const items: UnitSpecItem[] = [];
  if (rules.showLandArea && typeof unit.landArea === "number" && unit.landArea > 0) {
    items.push({
      key: "land",
      label: `${unit.landArea}m²`,
      title: `Luas Tanah: ${unit.landArea} m²`,
    });
  }
  if (
    rules.showBuildingArea &&
    typeof unit.buildingArea === "number" &&
    unit.buildingArea > 0
  ) {
    items.push({
      key: "building",
      label: `${unit.buildingArea}m²`,
      title: `Luas Bangunan: ${unit.buildingArea} m²`,
    });
  }
  if (
    rules.showBedrooms &&
    typeof unit.bedrooms === "number" &&
    unit.bedrooms >= 0
  ) {
    items.push({
      key: "bedrooms",
      label: String(unit.bedrooms),
      title: `Kamar Tidur: ${unit.bedrooms}`,
    });
  }
  if (
    rules.showBathrooms &&
    typeof unit.bathrooms === "number" &&
    unit.bathrooms >= 0
  ) {
    items.push({
      key: "bathrooms",
      label: String(unit.bathrooms),
      title: `Kamar Mandi: ${unit.bathrooms}`,
    });
  }
  return items;
}

export function getUnitSpecStripTheme(
  cardStyle: UnitCardStyle = "portal"
): UnitSpecStripTheme {
  switch (cardStyle) {
    case "editorial":
      return {
        containerClass:
          "flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--vk-color-text)] tabular-nums",
        itemClass: "inline-flex items-center gap-1 font-medium",
        iconClass: "shrink-0 text-[#7A5C2E] dark:text-[#E6BC73]",
      };
    case "compact_row":
      return {
        containerClass:
          "flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] text-[var(--vk-color-text)] tabular-nums",
        itemClass: "inline-flex items-center gap-1 font-medium",
        iconClass: "shrink-0 text-[#7A5C2E] dark:text-[#D9A85B]",
      };
    case "bento_nested":
      return {
        containerClass:
          "flex flex-wrap items-center gap-1.5 text-[11.5px] text-[var(--vk-color-text)] tabular-nums",
        itemClass:
          "inline-flex items-center gap-1 rounded-md bg-black/[0.04] dark:bg-white/[0.06] px-1.5 py-0.5 font-medium",
        iconClass: "shrink-0 text-[var(--vk-color-muted)]",
      };
    case "outlined_cta":
      return {
        containerClass:
          "flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--vk-color-text)] tabular-nums",
        itemClass: "inline-flex items-center gap-1 font-medium",
        iconClass: "shrink-0 text-[#144A35] dark:text-[#6EE7B7]",
      };
    case "warm_spacious":
      return {
        containerClass:
          "flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[12px] text-[var(--vk-color-text)] tabular-nums",
        itemClass: "inline-flex items-center gap-1 font-medium",
        iconClass: "shrink-0 text-[#134E3A] dark:text-[#6EE7B7]",
      };
    case "portal":
    default:
      return {
        containerClass:
          "flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--vk-color-text)] tabular-nums",
        itemClass: "inline-flex items-center gap-1 font-medium",
        iconClass: "shrink-0 text-[var(--vk-color-muted)]",
      };
  }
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
  rentPeriod?: RentPeriod | null;
  landArea?: number | null;
  buildingArea?: number | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
  notes?: string | null;
  photoUrl?: string | null;
  photoFullUrl?: string | null;
  unitPhotos?: UnitMediaItem[];
  floorPlans?: UnitMediaItem[];
}

export interface UnitCatalogCardProps {
  unit: UnitCatalogCardData;
  projectName: string;
  propertyType?: PropertyType;
  onOpenPhoto?: (url: string) => void;
  actions?: ReactNode;
  animate?: boolean;
  staggerIndex?: number;
  cardStyle?: UnitCardStyle;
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
  propertyType,
  onOpenPhoto,
  actions,
  animate = false,
  staggerIndex = 0,
  cardStyle = "portal",
}: UnitCatalogCardProps) {
  const propType = normalizePropertyType(propertyType);
  const specItems = buildUnitSpecItems(unit, propType);
  const soldVerb = getSoldVerb(propType);
  const soldOutLabel = getSoldOutLabel(propType);
  const specTheme = getUnitSpecStripTheme(cardStyle);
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
  if (soldCount > 0) multiMetaParts.push(`${soldVerb} ${soldCount}`);
  multiMetaParts.push(`Total ${unit.unitsTotal} unit`);

  const normalizedNotes = unit.notes ? unit.notes.replace(/\r\n?/g, "\n") : "";
  const hasNotes = normalizedNotes.trim().length > 0;
  const isLongNote = isLongUnitNote(normalizedNotes);
  const firstLineNote =
    normalizedNotes
      .split("\n")
      .find((line) => line.trim().length > 0)
      ?.trim() ?? "";
  const [noteExpanded, setNoteExpanded] = useState(false);
  const [isOverflowing, setIsOverflowing] = useState(false);
  const previewRef = useRef<HTMLElement | null>(null);
  const notePanelId = useId();

  useEffect(() => {
    if (!hasNotes || isLongNote || noteExpanded) return;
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
  }, [hasNotes, isLongNote, noteExpanded]);

  const isExpandableNote = hasNotes && (isLongNote || isOverflowing);

  const metaLine = hasNotes
    ? normalizedNotes
    : mediaSummary
      ? mediaSummary
      : isSingle
        ? isBookedSingle
          ? "Status: Sudah dibooking"
          : isSoldSingle
            ? `Status: Sudah ${soldVerb.toLowerCase()}`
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
          {propType === "kavling" ? (
            <LandPlot
              size={22}
              style={{ width: 22, height: 22, flexShrink: 0 }}
              aria-hidden="true"
            />
          ) : (
            <Home
              size={22}
              style={{ width: 22, height: 22, flexShrink: 0 }}
              aria-hidden="true"
            />
          )}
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
            {isAllSold
              ? soldOutLabel
              : getUnitConditionBadgeLabel(propType, unit.buildingStatus)}
          </span>
        </div>

        {specItems.length > 0 ? (
          <div
            className={specTheme.containerClass}
            aria-label="Spesifikasi unit"
          >
            {specItems.map((item) => {
              const Icon =
                item.key === "land"
                  ? LandPlot
                  : item.key === "building"
                    ? Home
                    : item.key === "bedrooms"
                      ? BedDouble
                      : Bath;
              return (
                <span
                  key={item.key}
                  className={specTheme.itemClass}
                  title={item.title}
                  aria-label={item.title}
                >
                  <Icon
                    size={13.5}
                    aria-hidden="true"
                    className={specTheme.iconClass}
                  />
                  <span>{item.label}</span>
                </span>
              );
            })}
          </div>
        ) : null}

        <div
          className="flex items-center justify-between gap-2 pt-2"
          style={{ borderTop: "1px solid var(--vk-color-border)" }}
        >
          <span className="bento-num text-[13.5px] truncate">
            {formatUnitPrice(unit.price, propType, unit.rentPeriod, true)}
          </span>
          {isSingle ? (
            isBookedSingle ? (
              <span className="bento-badge shrink-0 bento-badge--warn">
                Dibooking
              </span>
            ) : isSoldSingle ? (
              <span className="bento-badge shrink-0 bento-badge--danger">
                {soldVerb}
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
                title={noteExpanded ? undefined : normalizedNotes}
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
                {normalizedNotes}
              </p>
            </CollapsibleMotion>
          </div>
        ) : (
          <p
            ref={
              hasNotes
                ? (node) => {
                    previewRef.current = node;
                  }
                : undefined
            }
            className="bento-muted !text-[11.5px] min-h-[24px] leading-[24px] truncate"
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
        hoverScale={1}
        spotlight
      >
        {content}
      </RevealCard>
    );
  }

  return <article className={cardClassName}>{content}</article>;
}
