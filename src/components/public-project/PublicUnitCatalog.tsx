"use client";

import { useMemo, useState } from "react";
import { PublicScrollReveal } from "@/components/motion";
import {
  UnitCatalogCard,
  getUnitCatalogGridClass,
  type UnitCardStyle,
} from "@/components/perumahan/UnitCatalogCard";
import { UnitMediaLightbox } from "@/components/perumahan/UnitMediaLightbox";
import { normalizeWhatsappNumber } from "@/lib/brochure/schema";
import {
  getPropertyNounLower,
  normalizePropertyType,
  supportsBuildingStatus,
  type PropertyType,
} from "@/lib/property-type";
import type { PublicProjectUnit } from "@/lib/public-project";
import {
  UNIT_CATALOG_SORT_OPTIONS,
  groupUnitsByBlock,
  shouldShowUnitControls,
  sortUnitsCatalog,
  type UnitAssetKind,
  type UnitCatalogSortKey,
  type UnitMediaItem,
} from "@/lib/unit-assets";

type UnitFilterKey = "all" | "available" | "siap_huni" | "indent" | "siap_bangun";

export type PublicUnitCardStyle = UnitCardStyle;

export function formatPublicUnitTitle(
  blockName: string | null,
  typeName: string,
  unitCode?: string | null
): string {
  const code = unitCode?.trim();
  const block = blockName?.trim();
  if (code) {
    return block ? `${block} · ${code} (Tipe ${typeName})` : `${code} (Tipe ${typeName})`;
  }
  return block ? `${block} · ${typeName}` : typeName;
}

export function buildUnitWhatsappHref(
  rawNumber: string | null | undefined,
  projectName: string,
  unitTitle: string,
  propertyType: PropertyType | string = "perumahan"
): string | null {
  const normalized = normalizeWhatsappNumber(rawNumber);
  if (!normalized || normalized.length < 9) return null;
  const noun = getPropertyNounLower(propertyType);
  const text = encodeURIComponent(
    `Halo, saya tertarik dengan unit ${unitTitle} di ${noun} ${projectName}. Mohon info detail dan ketersediaannya.`
  );
  return `https://wa.me/${normalized}?text=${text}`;
}

interface PublicUnitCatalogProps {
  units: PublicProjectUnit[];
  projectName: string;
  propertyType?: PropertyType;
  whatsappNumber?: string | null;
  mode: "wide" | "column";
  cardStyle?: PublicUnitCardStyle;
  headingSerif?: boolean;
  onOpenPhoto?: (url: string) => void;
  sectionId?: string;
}

/**
 * Katalog unit publik skalabel untuk 1 hingga puluhan unit menggunakan desain Card Unit
 * seragam, dikelompokkan rapi per blok dengan akses lightbox Foto Unit & Denah.
 */
export function PublicUnitCatalog({
  units,
  projectName,
  propertyType,
  whatsappNumber,
  mode,
  cardStyle = "portal",
  headingSerif = false,
  onOpenPhoto,
  sectionId = "daftar-unit",
}: PublicUnitCatalogProps) {
  const propType = normalizePropertyType(propertyType);
  const [filter, setFilter] = useState<UnitFilterKey>("all");
  const [sortBy, setSortBy] = useState<UnitCatalogSortKey>("default");
  const [lightboxUnit, setLightboxUnit] = useState<{
    unit: PublicProjectUnit;
    tab: UnitAssetKind;
  } | null>(null);

  const showControls = shouldShowUnitControls(units.length);
  const totalAvailable = units.reduce((sum, u) => sum + u.unitsAvailable, 0);
  const totalUnits = units.reduce((sum, u) => sum + u.unitsTotal, 0);

  const visibleUnits = useMemo(() => {
    const filtered = units.filter((u) => {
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

    return sortUnitsCatalog(filtered, sortBy);
  }, [units, filter, sortBy]);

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

  const openUnitMedia = (unit: PublicProjectUnit, tab: UnitAssetKind) => {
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

  return (
    <section id={sectionId} className="flex flex-col gap-3">
      <PublicScrollReveal className="flex flex-col gap-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h2 className={headingClass}>{headingLabel}</h2>
            <p className="text-[13px] text-[#575049] dark:text-[#B5AEA3] mt-0.5">
              {units.length === 0
                ? "Belum ada tipe unit yang dipublikasikan."
                : `${totalAvailable} tersedia dari ${totalUnits} unit${
                    blockGroups.length > 1 ? ` · ${blockGroups.length} blok` : ""
                  }`}
            </p>
          </div>

          {showControls ? (
            <div className="w-full sm:w-auto flex items-center gap-2 shrink-0">
              <label htmlFor="pub-unit-sort" className="sr-only">
                Urutkan unit
              </label>
              <select
                id="pub-unit-sort"
                className="bento-select w-full sm:!w-auto !min-h-[44px] sm:!min-h-[36px] !py-1.5 sm:!py-1 !text-[13px] sm:!text-[12.5px]"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as UnitCatalogSortKey)}
              >
                {UNIT_CATALOG_SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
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
                  className={`bento-chip dp-pub-motion-btn shrink-0 !min-h-[44px] sm:!min-h-[32px] !px-3.5 sm:!px-3 !text-[13px] sm:!text-[12px] ${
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
      </PublicScrollReveal>

      {units.length === 0 ? null : visibleUnits.length === 0 ? (
        <PublicScrollReveal className="rounded-2xl border border-[#E6E3DC] dark:border-white/12 bg-white dark:bg-[#1A1815] p-5 flex flex-col gap-3">
          <p className="text-[14px] text-[#575049] dark:text-[#B5AEA3]">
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
        </PublicScrollReveal>
      ) : (
        <div className="flex flex-col gap-6">
          {blockGroups.map((group, gIdx, arr) => {
            const gridClassName = getUnitCatalogGridClass(
              mode,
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
                  <PublicScrollReveal className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[13.5px] text-[#171412] dark:text-[#F5F2EC]">
                      {group.label ?? "Tanpa Blok"}
                    </span>
                    <span className="bento-muted !text-[12px]">
                      {group.totalAvailable} tersedia dari {group.totalUnits} unit
                    </span>
                  </PublicScrollReveal>
                ) : null}

                <div className={gridClassName}>
                  {group.units.map((unit) => {
                    const unitTitle = formatPublicUnitTitle(
                      unit.blockName,
                      unit.typeName,
                      unit.unitCode
                    );
                    const unitWaHref = buildUnitWhatsappHref(
                      whatsappNumber,
                      projectName,
                      unitTitle,
                      propType
                    );
                    const hasFloorPlan = (unit.floorPlans?.length ?? 0) > 0;
                    const hasPhoto =
                      (unit.unitPhotos?.length ?? 0) > 0 || Boolean(unit.photoUrl);

                    const actions = unitWaHref ? (
                      <>
                        <a
                          href={unitWaHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="vk-btn vk-btn--primary dp-btn-emerald-luxury dp-catalog-btn dp-pub-motion-btn flex-1 min-w-0 justify-center"
                        >
                          Tanya Unit
                        </a>
                        {hasFloorPlan ? (
                          <button
                            type="button"
                            onClick={() => openUnitMedia(unit, "floor_plan")}
                            className="vk-btn dp-btn-denah-luxury dp-catalog-btn dp-pub-motion-btn flex-1 min-w-0 justify-center"
                          >
                            Denah
                          </button>
                        ) : hasPhoto ? (
                          <button
                            type="button"
                            onClick={() => openUnitMedia(unit, "unit_photo")}
                            className="vk-btn dp-btn-ivory-luxury dp-catalog-btn dp-pub-motion-btn flex-1 min-w-0 justify-center"
                          >
                            Foto
                          </button>
                        ) : null}
                      </>
                    ) : hasFloorPlan ? (
                      <>
                        {hasPhoto ? (
                          <button
                            type="button"
                            onClick={() => openUnitMedia(unit, "unit_photo")}
                            className="vk-btn dp-btn-ivory-luxury dp-catalog-btn dp-pub-motion-btn flex-1 min-w-0 justify-center"
                          >
                            Foto
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => openUnitMedia(unit, "floor_plan")}
                          className="vk-btn dp-btn-denah-luxury dp-catalog-btn dp-pub-motion-btn flex-1 min-w-0 justify-center"
                        >
                          Lihat Denah
                        </button>
                      </>
                    ) : hasPhoto ? (
                      <button
                        type="button"
                        onClick={() => openUnitMedia(unit, "unit_photo")}
                        className="vk-btn dp-btn-ivory-luxury dp-catalog-btn dp-pub-motion-btn flex-1 min-w-0 justify-center"
                      >
                        Lihat Foto
                      </button>
                    ) : undefined;

                    return (
                      <PublicScrollReveal
                        key={unit.id}
                        className="h-full"
                      >
                        <UnitCatalogCard
                          unit={unit}
                          projectName={projectName}
                          propertyType={propType}
                          cardStyle={cardStyle}
                          onOpenPhoto={() => openUnitMedia(unit, "unit_photo")}
                          actions={actions}
                        />
                      </PublicScrollReveal>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <UnitMediaLightbox
        open={Boolean(lightboxUnit)}
        onClose={() => setLightboxUnit(null)}
        title={
          lightboxUnit
            ? formatPublicUnitTitle(
                lightboxUnit.unit.blockName,
                lightboxUnit.unit.typeName,
                lightboxUnit.unit.unitCode
              )
            : ""
        }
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
    </section>
  );
}
