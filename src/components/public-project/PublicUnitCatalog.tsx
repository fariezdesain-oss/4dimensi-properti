"use client";

import { useMemo, useState } from "react";
import {
  UnitCatalogCard,
  getUnitCatalogGridClass,
} from "@/components/perumahan/UnitCatalogCard";
import { normalizeWhatsappNumber } from "@/lib/brochure/schema";
import type { PublicProjectUnit } from "@/lib/public-project";

type UnitFilterKey = "all" | "available" | "siap_huni" | "indent" | "siap_bangun";
type UnitSortKey = "default" | "price_asc" | "stock_desc";

export type PublicUnitCardStyle =
  | "portal"
  | "editorial"
  | "compact_row"
  | "bento_nested"
  | "outlined_cta"
  | "warm_spacious";

export function formatPublicUnitTitle(
  blockName: string | null,
  typeName: string
): string {
  return blockName?.trim() ? `${blockName.trim()} · ${typeName}` : typeName;
}

export function buildUnitWhatsappHref(
  rawNumber: string | null | undefined,
  projectName: string,
  unitTitle: string
): string | null {
  const normalized = normalizeWhatsappNumber(rawNumber);
  if (!normalized || normalized.length < 9) return null;
  const text = encodeURIComponent(
    `Halo, saya tertarik dengan unit ${unitTitle} di perumahan ${projectName}. Mohon info detail dan ketersediaannya.`
  );
  return `https://wa.me/${normalized}?text=${text}`;
}

interface PublicUnitCatalogProps {
  units: PublicProjectUnit[];
  projectName: string;
  whatsappNumber?: string | null;
  mode: "wide" | "column";
  cardStyle?: PublicUnitCardStyle;
  headingSerif?: boolean;
  onOpenPhoto?: (url: string) => void;
  sectionId?: string;
}

/**
 * Katalog unit publik skalabel untuk 1 hingga puluhan unit menggunakan desain Card Unit
 * seragam yang identik dengan kartu Katalog Perumahan pada seluruh 6 gaya detail.
 */
export function PublicUnitCatalog({
  units,
  projectName,
  whatsappNumber,
  mode,
  cardStyle = "portal",
  headingSerif = false,
  onOpenPhoto,
  sectionId = "daftar-unit",
}: PublicUnitCatalogProps) {
  const [filter, setFilter] = useState<UnitFilterKey>("all");
  const [sortBy, setSortBy] = useState<UnitSortKey>("default");

  const showControls = units.length >= 5;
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

    if (sortBy === "price_asc") {
      return [...filtered].sort((a, b) => {
        const pa = a.price ?? Number.MAX_SAFE_INTEGER;
        const pb = b.price ?? Number.MAX_SAFE_INTEGER;
        return pa - pb;
      });
    }
    if (sortBy === "stock_desc") {
      return [...filtered].sort((a, b) => b.unitsAvailable - a.unitsAvailable);
    }
    return filtered;
  }, [units, filter, sortBy]);

  const filterChoices: Array<{ id: UnitFilterKey; label: string }> = [
    { id: "all", label: `Semua (${units.length})` },
    { id: "available", label: "Tersedia" },
    { id: "siap_huni", label: "Siap Huni" },
    { id: "indent", label: "Indent" },
    { id: "siap_bangun", label: "Siap Bangun" },
  ];

  const gridClassName = getUnitCatalogGridClass(mode, visibleUnits.length);

  const headingClass = headingSerif
    ? "font-serif text-[19px] font-bold text-[#18342A] dark:text-[#6EE7B7]"
    : "font-serif text-[19px] font-bold text-[#171412] dark:text-[#F5F2EC]";

  const headingLabel =
    cardStyle === "compact_row"
      ? "Daftar Tipe & Unit Tersedia"
      : "Pilihan Tipe & Unit";

  return (
    <section id={sectionId} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className={headingClass}>{headingLabel}</h2>
          <p className="text-[13px] text-[#575049] dark:text-[#B5AEA3] mt-0.5">
            {units.length === 0
              ? "Belum ada tipe unit yang dipublikasikan."
              : `${units.length} tipe unit (${totalAvailable} tersedia dari ${totalUnits} unit)`}
          </p>
        </div>

        {showControls ? (
          <div className="flex items-center gap-2">
            <label htmlFor="pub-unit-sort" className="sr-only">
              Urutkan unit
            </label>
            <select
              id="pub-unit-sort"
              className="bento-select !w-auto !min-h-[34px] !py-1 !text-[12.5px]"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as UnitSortKey)}
            >
              <option value="default">Urutan Default</option>
              <option value="price_asc">Harga Termurah</option>
              <option value="stock_desc">Stok Terbanyak</option>
            </select>
          </div>
        ) : null}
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

      {units.length === 0 ? null : visibleUnits.length === 0 ? (
        <div className="rounded-2xl border border-[#E6E3DC] dark:border-white/12 bg-white dark:bg-[#1A1815] p-5 flex flex-col gap-3">
          <p className="text-[14px] text-[#575049] dark:text-[#B5AEA3]">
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
          {visibleUnits.map((unit) => {
            const unitTitle = formatPublicUnitTitle(
              unit.blockName,
              unit.typeName
            );
            const unitWaHref = buildUnitWhatsappHref(
              whatsappNumber,
              projectName,
              unitTitle
            );
            const photoTarget = unit.photoUrl
              ? (unit.photoFullUrl ?? unit.photoUrl)
              : null;

            const actions = unitWaHref ? (
              <>
                <a
                  href={unitWaHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="vk-btn vk-btn--primary dp-catalog-btn flex-1"
                >
                  Tanya Unit
                </a>
                {photoTarget && onOpenPhoto ? (
                  <button
                    type="button"
                    onClick={() => onOpenPhoto(photoTarget)}
                    className="vk-btn dp-catalog-btn shrink-0"
                  >
                    Foto
                  </button>
                ) : null}
              </>
            ) : photoTarget && onOpenPhoto ? (
              <button
                type="button"
                onClick={() => onOpenPhoto(photoTarget)}
                className="vk-btn dp-catalog-btn flex-1"
              >
                Lihat Foto
              </button>
            ) : undefined;

            return (
              <UnitCatalogCard
                key={unit.id}
                unit={unit}
                projectName={projectName}
                onOpenPhoto={onOpenPhoto}
                actions={actions}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}
