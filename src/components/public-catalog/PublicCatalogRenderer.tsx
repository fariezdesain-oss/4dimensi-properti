"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  FileText,
  MapPin,
  MessageCircle,
  RotateCcw,
  Search,
} from "lucide-react";
import {
  CountUpNumber,
  PublicHeroItem,
  PublicHeroStagger,
  PublicScrollReveal,
} from "@/components/motion";
import { SalesAvatar } from "@/components/public-project/SalesAvatar";
import { formatBuildingStatus, formatHousingType } from "@/lib/format";
import {
  formatPropertyType,
  formatUnitPrice,
  getSoldOutLabel,
  normalizePropertyType,
  resolvePublicCatalogTitle,
  supportsBuildingStatus,
  supportsHousingType,
  type PropertyType,
} from "@/lib/property-type";
import type {
  PublicCatalogData,
  PublicCatalogProjectItem,
} from "@/lib/public-catalog";
import {
  buildWhatsappCatalogUrl,
  formatIndonesianPhoneDisplay,
  matchesCatalogHousingTypes,
  matchesCatalogPropertyType,
  toggleCatalogHousingType,
  type CatalogHousingTypeFilter,
  type PublicCatalogLayoutId,
} from "@/lib/public-catalog-layouts";

interface PublicCatalogRendererProps {
  catalog: PublicCatalogData;
}

const PAYMENT_LABELS: Record<"kpr" | "cash" | "tempo", string> = {
  kpr: "KPR",
  cash: "Cash",
  tempo: "Tempo",
};

function getDetailHref(item: PublicCatalogProjectItem, catalogId: string) {
  return `/katalog/${catalogId}/perumahan/${item.id}`;
}

function getBrochureHref(
  item: PublicCatalogProjectItem,
  catalogId: string
): string | null {
  if (!item.publicBrochureId) return null;
  return `/brosur/${item.publicBrochureId}?fromCatalog=${catalogId}`;
}

function getStockLabel(item: PublicCatalogProjectItem) {
  if (item.unitsTotal === 0) return "Belum ada unit";
  if (item.status === "sold_out") {
    return getSoldOutLabel(item.propertyType ?? "perumahan");
  }
  return `${item.unitsAvailable} unit tersedia`;
}

function getCategoryBadgeLabel(item: PublicCatalogProjectItem): string {
  const propType = normalizePropertyType(item.propertyType);
  return supportsHousingType(propType)
    ? formatHousingType(item.housingType)
    : formatPropertyType(propType);
}

function getFormattedMinPrice(item: PublicCatalogProjectItem): string {
  return formatUnitPrice(
    item.minPrice,
    item.propertyType ?? "perumahan",
    item.minPriceRentPeriod,
    true
  );
}

function ProjectImage({
  item,
  aspectClass,
  priority = false,
  darkPlaceholder = false,
}: {
  item: PublicCatalogProjectItem;
  aspectClass: string;
  priority?: boolean;
  darkPlaceholder?: boolean;
}) {
  if (item.coverFullUrl || item.coverUrl) {
    return (
      <div
        data-vk-card-media=""
        className={`relative w-full ${aspectClass} overflow-hidden ${
          darkPlaceholder
            ? "bg-[#1F1D19]"
            : "bg-[#EAE5DC] dark:bg-[#23201C]"
        }`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={item.coverFullUrl ?? item.coverUrl ?? ""}
          alt={`Foto ${item.name} di ${item.area}`}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : undefined}
          className="h-full w-full object-cover transition-transform duration-200 ease-out"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative w-full ${aspectClass} flex items-center justify-center px-4 text-center ${
        darkPlaceholder
          ? "bg-[#1E2A24] text-[#D9A85B]"
          : "bg-[#E6EFE9] text-[#0F5132] dark:bg-[#162920] dark:text-[#6EE7B7]"
      }`}
    >
      <span className="font-serif text-[18px] font-bold tracking-tight">
        {item.name}
      </span>
    </div>
  );
}

export function PublicCatalogRenderer({ catalog }: PublicCatalogRendererProps) {
  const [query, setQuery] = useState("");
  const [areaFilter, setAreaFilter] = useState("");
  const [propertyTypeFilter, setPropertyTypeFilter] = useState<"" | PropertyType>("");
  const [selectedTypes, setSelectedTypes] = useState<CatalogHousingTypeFilter[]>([]);
  const [priceMax, setPriceMax] = useState<"" | "250000000" | "400000000" | "750000000">("");

  const isObsidian = catalog.layoutId === "obsidian_prestige";
  const hasNonPerumahan = useMemo(
    () =>
      catalog.projects.some(
        (p) => normalizePropertyType(p.propertyType) !== "perumahan"
      ),
    [catalog.projects]
  );
  const resolvedTitle = useMemo(
    () => resolvePublicCatalogTitle(catalog.title, catalog.projects),
    [catalog.title, catalog.projects]
  );

  const presentCategories = useMemo(() => {
    const set = new Set<PropertyType>();
    for (const p of catalog.projects) {
      set.add(normalizePropertyType(p.propertyType));
    }
    return (["perumahan", "kavling", "kontrakan"] as const).filter((k) =>
      set.has(k)
    );
  }, [catalog.projects]);
  const showCategoryChips = presentCategories.length > 1;
  const hasPerumahanInCatalog = presentCategories.includes("perumahan");
  const showHousingChips =
    hasPerumahanInCatalog &&
    (propertyTypeFilter === "" || propertyTypeFilter === "perumahan");

  const areas = useMemo(() => {
    const set = new Set<string>();
    for (const p of catalog.projects) {
      if (p.area.trim()) set.add(p.area.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [catalog.projects]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const maxNum = priceMax ? Number(priceMax) : null;
    return catalog.projects.filter((p) => {
      if (q) {
        const hay = `${p.name} ${p.area} ${p.developerName ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (areaFilter && p.area !== areaFilter) return false;
      if (!matchesCatalogPropertyType(p.propertyType, propertyTypeFilter)) {
        return false;
      }
      if (
        !matchesCatalogHousingTypes(p.housingType, selectedTypes, p.propertyType)
      ) {
        return false;
      }
      if (maxNum && p.minPrice !== null && p.minPrice > maxNum) return false;
      return true;
    });
  }, [catalog.projects, query, areaFilter, propertyTypeFilter, selectedTypes, priceMax]);

  const hasFilter = Boolean(
    query.trim() ||
      areaFilter ||
      propertyTypeFilter ||
      selectedTypes.length > 0 ||
      priceMax
  );
  const totalAvailable = useMemo(
    () => catalog.projects.reduce((sum, p) => sum + p.unitsAvailable, 0),
    [catalog.projects]
  );

  const contactWaHref = buildWhatsappCatalogUrl({
    whatsappNumber: catalog.salesContact?.whatsappNumber,
    message: `Halo ${catalog.salesContact?.salesName ?? ""}, saya ingin konsultasi terkait ${resolvedTitle}.`,
  });

  function resetFilters() {
    setQuery("");
    setAreaFilter("");
    setPropertyTypeFilter("");
    setSelectedTypes([]);
    setPriceMax("");
  }

  function getCategoryTabStyle(layoutId: PublicCatalogLayoutId) {
    switch (layoutId) {
      case "obsidian_prestige":
        return {
          containerClass: "",
          fontClass: "uppercase tracking-[0.09em] text-[11px] sm:text-[12px]",
          activeClass:
            "text-[#E6BC73] font-bold [text-shadow:0_0_14px_rgba(230,188,115,0.38)]",
          inactiveClass: "text-[#9A9080]/60 hover:text-[#E5DBC9] font-medium",
          underlineClass:
            "bg-gradient-to-r from-[#C89B4B] via-[#F2D391] to-[#C89B4B] shadow-[0_0_8px_rgba(230,188,115,0.45)]",
        };
      case "compact_portal":
        return {
          containerClass: "",
          fontClass: "text-[12px] sm:text-[13.5px]",
          activeClass: "text-[#0F5132] dark:text-[#6EE7B7] font-bold",
          inactiveClass:
            "text-[#575049]/55 dark:text-[#B5AEA3]/45 hover:text-[#171412] dark:hover:text-[#F5F2EC] font-medium",
          underlineClass: "bg-[#0F5132] dark:bg-[#6EE7B7]",
        };
      case "editorial_magazine":
        return {
          containerClass: "justify-start sm:justify-center",
          fontClass:
            "font-serif text-[13.5px] sm:text-[15.5px] tracking-[0.01em]",
          activeClass: "text-[#171412] dark:text-[#F5F2EC] font-bold",
          inactiveClass:
            "text-[#6C6358]/50 dark:text-[#A9A094]/45 hover:text-[#171412]/80 dark:hover:text-[#F5F2EC]/80 font-medium",
          underlineClass: "bg-[#171412] dark:bg-[#E6BC73]",
        };
      case "emerald_bento":
        return {
          containerClass: "",
          fontClass: "text-[12px] sm:text-[13.5px] tracking-[0.01em]",
          activeClass: "text-[#134E3A] dark:text-[#6EE7B7] font-bold",
          inactiveClass:
            "text-[#4E5A53]/55 dark:text-[#9FAEA6]/45 hover:text-[#134E3A] dark:hover:text-[#D1FAE5] font-medium",
          underlineClass: "bg-[#134E3A] dark:bg-[#6EE7B7]",
        };
      case "warm_resort":
        return {
          containerClass: "",
          fontClass: "font-serif text-[13.5px] sm:text-[15px]",
          activeClass: "text-[#7A4E16] dark:text-[#E6BC73] font-bold",
          inactiveClass:
            "text-[#786D5F]/50 dark:text-[#B5AEA3]/45 hover:text-[#4F3412] dark:hover:text-[#F5E6C8] font-medium",
          underlineClass: "bg-[#8A5C20] dark:bg-[#E6BC73]",
        };
      case "signature_gallery":
      default:
        return {
          containerClass: "",
          fontClass: "text-[12px] sm:text-[13.5px] tracking-[0.01em]",
          activeClass: "text-[#0F5132] dark:text-[#6EE7B7] font-bold",
          inactiveClass:
            "text-[#575049]/55 dark:text-[#B5AEA3]/45 hover:text-[#171412] dark:hover:text-[#F5F2EC] font-medium",
          underlineClass: "bg-[#0F5132] dark:bg-[#6EE7B7]",
        };
    }
  }

  const catStyle = getCategoryTabStyle(catalog.layoutId);

  const categoryFilterBar = showCategoryChips ? (
    <div
      className={`flex w-full max-w-full flex-nowrap items-center gap-3 sm:gap-6 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${catStyle.containerClass}`}
      role="group"
      aria-label="Filter kategori properti"
    >
      <button
        type="button"
        aria-pressed={propertyTypeFilter === ""}
        onClick={() => setPropertyTypeFilter("")}
        className={`relative shrink-0 whitespace-nowrap bg-transparent border-0 px-0.5 py-1.5 leading-none transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F5132]/40 rounded-sm ${catStyle.fontClass} ${
          propertyTypeFilter === ""
            ? catStyle.activeClass
            : catStyle.inactiveClass
        }`}
      >
        <span>Semua Kategori</span>
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 bottom-0 h-[2px] rounded-full transition-opacity duration-200 ${catStyle.underlineClass} ${
            propertyTypeFilter === "" ? "opacity-100" : "opacity-0"
          }`}
        />
      </button>
      {presentCategories.map((cat) => {
        const active = propertyTypeFilter === cat;
        return (
          <button
            key={cat}
            type="button"
            aria-pressed={active}
            onClick={() => {
              const nextCat = active ? "" : cat;
              setPropertyTypeFilter(nextCat);
              if (nextCat === "kavling" || nextCat === "kontrakan") {
                setSelectedTypes([]);
              }
            }}
            className={`relative shrink-0 whitespace-nowrap bg-transparent border-0 px-0.5 py-1.5 leading-none transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F5132]/40 rounded-sm ${catStyle.fontClass} ${
              active ? catStyle.activeClass : catStyle.inactiveClass
            }`}
          >
            <span>{formatPropertyType(cat)}</span>
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute inset-x-0 bottom-0 h-[2px] rounded-full transition-opacity duration-200 ${catStyle.underlineClass} ${
                active ? "opacity-100" : "opacity-0"
              }`}
            />
          </button>
        );
      })}
    </div>
  ) : null;

  const filterEmptyNode = (
    <section
      className={`rounded-2xl border p-8 text-center flex flex-col items-center gap-3 ${
        isObsidian
          ? "border-[#2F2A22] bg-[#1A1814] text-[#F5F2EC]"
          : "border-[#E3DDD2] dark:border-white/12 bg-white dark:bg-[#1A1815] text-[#171412] dark:text-[#F5F2EC]"
      }`}
      data-state="empty"
    >
      <h2 className="font-serif text-[20px] font-bold" style={{ margin: 0 }}>
        {catalog.projects.length === 0
          ? "Belum Ada Properti dalam Katalog"
          : "Tidak Ada Properti yang Cocok"}
      </h2>
      <p
        className={`text-[14px] max-w-md ${
          isObsidian ? "text-[#C7BEB0]" : "text-[#575049] dark:text-[#B5AEA3]"
        }`}
        style={{ margin: 0 }}
      >
        {catalog.projects.length === 0
          ? "Sales belum memilih properti untuk ditampilkan di tautan katalog ini."
          : "Ubah kata kunci atau reset filter untuk melihat seluruh daftar properti."}
      </p>
      {hasFilter ? (
        <button
          type="button"
          onClick={resetFilters}
          className={`dp-pub-motion-btn dp-pub-sheen inline-flex min-h-[42px] items-center gap-2 rounded-xl border px-4 text-[13.5px] font-semibold cursor-pointer ${
            isObsidian ? "dp-btn-gold-luxury" : "dp-btn-emerald-luxury"
          }`}
        >
          <RotateCcw size={15} aria-hidden="true" />
          <span>Reset Filter</span>
        </button>
      ) : null}
    </section>
  );

  // ---------------- GAYA A: GALERI ARSITEKTUR ----------------
  if (catalog.layoutId === "signature_gallery") {
    const useFeatured = !hasFilter && filtered.length >= 3;
    const featuredItem = useFeatured ? filtered[0] : null;
    const gridItems = useFeatured ? filtered.slice(1) : filtered;

    return (
      <div key={catalog.layoutId} className="flex flex-col gap-6">
        <PublicHeroStagger className="flex flex-col gap-5">
          <PublicHeroItem
            as="section"
            className="flex flex-col gap-4 border-b border-[#E3DDD2] dark:border-white/10 pb-5 md:flex-row md:items-end md:justify-between"
          >
          <div className="max-w-2xl">
            <h2 className="font-serif text-[28px] sm:text-[34px] font-bold tracking-tight leading-[1.15] text-[#171412] dark:text-[#F5F2EC]">
              {resolvedTitle}
            </h2>
            {catalog.subtitle ? (
              <p className="mt-2 text-[15px] leading-relaxed text-[#575049] dark:text-[#B5AEA3]">
                {catalog.subtitle}
              </p>
            ) : null}
          </div>

          {catalog.salesContact ? (
            <div className="flex items-center gap-3 shrink-0 rounded-2xl border border-[#E3DDD2] dark:border-white/12 bg-white dark:bg-[#1A1815] px-3.5 py-2.5">
              <SalesAvatar
                name={catalog.salesContact.salesName ?? "Sales"}
                avatarUrl={catalog.salesContact.salesAvatarUrl}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0F5132] text-[13px] font-bold text-white"
              />
              <div className="min-w-0">
                <p className="truncate text-[13.5px] font-semibold text-[#171412] dark:text-[#F5F2EC]">
                  {catalog.salesContact.salesName ?? "Tim Sales"}
                </p>
                <p className="text-[11.5px] text-[#575049] dark:text-[#B5AEA3] tabular-nums">
                  {formatIndonesianPhoneDisplay(
                    catalog.salesContact.whatsappNumber
                  ) ?? "Kontak Sales"}
                </p>
              </div>
              {contactWaHref ? (
                <a
                  href={contactWaHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="dp-pub-motion-btn dp-pub-sheen inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border dp-btn-emerald-luxury px-3 text-[12.5px] font-semibold"
                >
                  <MessageCircle size={14} aria-hidden="true" />
                  <span>WhatsApp</span>
                </a>
              ) : null}
            </div>
          ) : null}
          </PublicHeroItem>

          <PublicHeroItem className="flex flex-col gap-2">
          {categoryFilterBar}
          <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-auto sm:min-w-[200px] sm:flex-1 sm:max-w-md">
            <Search
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#575049] dark:text-[#B5AEA3]"
              aria-hidden="true"
            />
            <label htmlFor="pub-cat-search-a" className="sr-only">
              Cari properti
            </label>
            <input
              id="pub-cat-search-a"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama properti atau daerah..."
              className="bento-input w-full !pl-9 !bg-white dark:!bg-[#1A1815]"
            />
          </div>
          <div className="flex w-full flex-nowrap items-center gap-1.5 sm:contents">
          {(showHousingChips ? (["", "subsidi", "komersil"] as const) : ([""] as const)).map((t) => {
            const active = t === "" ? !hasFilter : selectedTypes.includes(t);
            return (
              <button
                key={t || "all"}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  if (t === "") {
                    resetFilters();
                  } else {
                    setSelectedTypes((prev) =>
                      toggleCatalogHousingType(prev, t)
                    );
                  }
                }}
                className={`dp-pub-motion-btn shrink-0 whitespace-nowrap min-h-[40px] rounded-xl border px-2.5 sm:px-3.5 text-[12px] sm:text-[13px] font-semibold cursor-pointer ${
                  active
                    ? "dp-btn-emerald-luxury"
                    : "dp-btn-ivory-luxury"
                }`}
              >
                {t === "" ? "Semua" : formatHousingType(t)}
              </button>
            );
          })}
          {areas.length > 0 ? (
            <select
              aria-label="Filter daerah"
              value={areaFilter}
              onChange={(e) => setAreaFilter(e.target.value)}
              className="bento-input min-w-0 flex-1 sm:flex-none !min-h-[40px] sm:!w-auto !pl-2.5 sm:!pl-3 !pr-9 sm:!pr-10 !text-[12px] sm:!text-[13px] !bg-white dark:!bg-[#1A1815] cursor-pointer"
            >
              <option value="">Semua Daerah</option>
              {areas.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          ) : null}
          </div>
          </div>
          </PublicHeroItem>

          {featuredItem ? (
            <PublicHeroItem
              as="article"
              interactive
              className="overflow-hidden rounded-2xl border border-[#E3DDD2] dark:border-white/12 bg-white dark:bg-[#1A1815] grid grid-cols-1 lg:grid-cols-12"
            >
                <div className="lg:col-span-7">
                  <ProjectImage
                    item={featuredItem}
                    aspectClass="aspect-[16/10] lg:h-full"
                    priority
                  />
                </div>
                <div className="lg:col-span-5 p-5 sm:p-7 flex flex-col gap-3 justify-center">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="bento-badge bento-badge--ok">
                      Pilihan Utama
                    </span>
                    <span className="bento-badge">
                      {getCategoryBadgeLabel(featuredItem)}
                    </span>
                  </div>
                  <h3 className="font-serif text-[26px] font-bold leading-tight text-[#171412] dark:text-[#F5F2EC]">
                    {featuredItem.name}
                  </h3>
                  <p className="inline-flex items-center gap-1.5 text-[14px] text-[#575049] dark:text-[#B5AEA3]">
                    <MapPin size={15} aria-hidden="true" />
                    <span>{featuredItem.area}</span>
                  </p>
                  {featuredItem.description ? (
                    <p className="text-[14px] leading-relaxed text-[#4E4740] dark:text-[#C4BEB4] line-clamp-3">
                      {featuredItem.description}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-[#EAE4D9] dark:border-white/10 pt-3">
                    <div>
                      <span className="block text-[11.5px] text-[#575049] dark:text-[#B5AEA3]">
                        Harga mulai
                      </span>
                      <span className="bento-num text-[19px] text-[#0F5132] dark:text-[#6EE7B7]">
                        {getFormattedMinPrice(featuredItem)}
                      </span>
                    </div>
                    <span className="text-[13px] font-semibold text-[#575049] dark:text-[#B5AEA3]">
                      {getStockLabel(featuredItem)}
                    </span>
                  </div>
                  <div className="flex flex-row-reverse sm:flex-row flex-wrap gap-2 pt-1">
                    <Link
                      href={getDetailHref(featuredItem, catalog.catalogId)}
                      className="dp-pub-motion-btn dp-pub-sheen inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl border dp-btn-emerald-luxury px-4 text-[14px] font-semibold"
                    >
                      Lihat Detail
                    </Link>
                    {getBrochureHref(featuredItem, catalog.catalogId) ? (
                      <Link
                        href={getBrochureHref(featuredItem, catalog.catalogId)!}
                        className="dp-pub-motion-btn inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border dp-btn-ivory-luxury px-4 text-[14px] font-semibold"
                      >
                        <FileText size={15} aria-hidden="true" />
                        <span>Brosur</span>
                      </Link>
                    ) : null}
                  </div>
                </div>
            </PublicHeroItem>
          ) : null}
        </PublicHeroStagger>

        {filtered.length === 0 ? (
          <PublicScrollReveal>{filterEmptyNode}</PublicScrollReveal>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {gridItems.map((item, idx) => (
              <PublicScrollReveal
                key={item.id}
                as="article"
                interactive
                className="overflow-hidden rounded-2xl border border-[#E3DDD2] dark:border-white/12 bg-white dark:bg-[#1A1815] flex flex-col"
              >
                  <ProjectImage
                    item={item}
                    aspectClass="aspect-[16/10]"
                    priority={!featuredItem && idx === 0}
                  />
                  <div className="p-5 flex flex-1 flex-col gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-serif text-[20px] font-bold leading-snug text-[#171412] dark:text-[#F5F2EC]">
                          {item.name}
                        </h3>
                        <p className="mt-0.5 inline-flex items-center gap-1 text-[13.5px] text-[#575049] dark:text-[#B5AEA3]">
                          <MapPin size={14} aria-hidden="true" />
                          <span>{item.area}</span>
                        </p>
                      </div>
                      <span className="bento-badge shrink-0">
                        {getCategoryBadgeLabel(item)}
                      </span>
                    </div>

                    <div className="mt-auto flex items-center justify-between gap-2 border-t border-[#EAE4D9] dark:border-white/10 pt-3">
                      <span className="bento-num text-[16px] text-[#0F5132] dark:text-[#6EE7B7]">
                        {getFormattedMinPrice(item)}
                      </span>
                      <span className="text-[12.5px] font-semibold text-[#575049] dark:text-[#B5AEA3]">
                        {getStockLabel(item)}
                      </span>
                    </div>

                    <div className="flex flex-row-reverse sm:flex-row items-center gap-2">
                      <Link
                        href={getDetailHref(item, catalog.catalogId)}
                        className="dp-pub-motion-btn dp-pub-sheen inline-flex min-h-[42px] flex-1 items-center justify-center rounded-xl border dp-btn-emerald-luxury px-3.5 text-[13.5px] font-semibold"
                      >
                        Detail
                      </Link>
                      {getBrochureHref(item, catalog.catalogId) ? (
                        <Link
                          href={getBrochureHref(item, catalog.catalogId)!}
                          className="dp-pub-motion-btn inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border dp-btn-ivory-luxury px-3.5 text-[13.5px] font-semibold"
                        >
                          <FileText size={14} aria-hidden="true" />
                          <span>Brosur</span>
                        </Link>
                      ) : null}
                    </div>
                  </div>
                </PublicScrollReveal>
              ))}
            </div>
        )}
      </div>
    );
  }

  // ---------------- GAYA B: PRESTIGE GELAP (NOCTURNE) ----------------
  if (catalog.layoutId === "obsidian_prestige") {
    return (
      <div key={catalog.layoutId} className="flex flex-col gap-6 text-[#F5F2EC]">
        <PublicHeroStagger className="flex flex-col gap-5">
          <PublicHeroItem
            as="section"
            className="rounded-2xl border border-[#2F2A22] bg-[#1A1814] p-5 sm:p-7 flex flex-col gap-4 md:flex-row md:items-center md:justify-between"
          >
          <div className="max-w-2xl">
            <p className="text-[12px] font-semibold tracking-wide text-[#D9A85B]">
              {hasNonPerumahan
                ? "KOLEKSI PROPERTI TERPILIH"
                : "KOLEKSI PERUMAHAN TERPILIH"}
            </p>
            <h2 className="mt-1 font-serif text-[28px] sm:text-[34px] font-bold leading-tight text-[#F5F2EC]">
              {resolvedTitle}
            </h2>
            {catalog.subtitle ? (
              <p className="mt-2 text-[14.5px] leading-relaxed text-[#C7BEB0]">
                {catalog.subtitle}
              </p>
            ) : null}
          </div>

          <div className="flex w-full md:w-auto items-center justify-between gap-3 shrink-0">
            {catalog.salesContact?.salesName ? (
              <div className="flex min-w-0 items-center gap-2.5">
                <SalesAvatar
                  name={catalog.salesContact.salesName}
                  avatarUrl={catalog.salesContact.salesAvatarUrl}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#D9A85B]/60 bg-[#25211B] text-[13px] font-bold text-[#E8C07A]"
                />
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-semibold text-[#F5F2EC]">
                    {catalog.salesContact.salesName}
                  </p>
                  <p className="truncate text-[11.5px] text-[#C7BEB0] tabular-nums">
                    {formatIndonesianPhoneDisplay(
                      catalog.salesContact.whatsappNumber
                    ) ?? "Kontak Sales"}
                  </p>
                </div>
              </div>
            ) : null}
            {contactWaHref ? (
              <a
                href={contactWaHref}
                target="_blank"
                rel="noopener noreferrer"
                className="dp-pub-motion-btn dp-pub-sheen inline-flex shrink-0 min-h-[42px] items-center gap-2 rounded-xl border dp-btn-gold-luxury px-3.5 sm:px-4 text-[13.5px] font-bold"
              >
                <MessageCircle size={15} aria-hidden="true" />
                <span>WhatsApp</span>
              </a>
            ) : null}
          </div>
          </PublicHeroItem>

          <PublicHeroItem className="flex flex-col gap-2">
          {categoryFilterBar}
          <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-auto sm:min-w-[200px] sm:flex-1 sm:max-w-md">
            <Search
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#C7BEB0]"
              aria-hidden="true"
            />
            <label htmlFor="pub-cat-search-b" className="sr-only">
              Cari properti
            </label>
            <input
              id="pub-cat-search-b"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama properti atau daerah..."
              className="w-full min-h-[42px] rounded-xl border border-[#352F26] bg-[#1A1814] pl-9 pr-3 text-[14px] text-[#F5F2EC] placeholder:text-[#9E9587]"
            />
          </div>
          <div className="flex w-full flex-nowrap items-center gap-1.5 sm:contents">
          {(showHousingChips ? (["", "subsidi", "komersil"] as const) : ([""] as const)).map((t) => {
            const active = t === "" ? !hasFilter : selectedTypes.includes(t);
            return (
              <button
                key={t || "all"}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  if (t === "") {
                    resetFilters();
                  } else {
                    setSelectedTypes((prev) =>
                      toggleCatalogHousingType(prev, t)
                    );
                  }
                }}
                className={`dp-pub-motion-btn shrink-0 whitespace-nowrap min-h-[42px] rounded-xl border px-2.5 sm:px-3.5 text-[12px] sm:text-[13px] font-semibold cursor-pointer ${
                  active
                    ? "dp-btn-gold-luxury"
                    : "dp-btn-obsidian-outline-luxury"
                }`}
              >
                {t === "" ? "Semua" : formatHousingType(t)}
              </button>
            );
          })}
          {areas.length > 0 ? (
            <select
              aria-label="Filter daerah"
              value={areaFilter}
              onChange={(e) => setAreaFilter(e.target.value)}
              className="dp-select--dark min-w-0 flex-1 sm:flex-none min-h-[42px] rounded-xl border border-[#352F26] bg-[#1A1814] pl-2.5 pr-9 sm:pl-3 sm:pr-10 text-[12px] sm:text-[13px] font-semibold text-[#F5F2EC] cursor-pointer"
            >
              <option value="">Semua Daerah</option>
              {areas.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          ) : null}
          </div>
          </div>
          </PublicHeroItem>
        </PublicHeroStagger>

        {filtered.length === 0 ? (
          <PublicScrollReveal>{filterEmptyNode}</PublicScrollReveal>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((item, idx) => (
              <PublicScrollReveal
                key={item.id}
                as="article"
                interactive
                cardTone="obsidian"
                className="overflow-hidden rounded-2xl border border-[#2F2A22] bg-[#1A1814] flex flex-col"
              >
                <ProjectImage
                  item={item}
                  aspectClass="aspect-[4/3]"
                  priority={idx === 0}
                  darkPlaceholder
                />
                <div className="p-4 flex flex-1 flex-col gap-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-serif text-[19px] font-bold leading-snug text-[#F5F2EC]">
                      {item.name}
                    </h3>
                    <span className="shrink-0 rounded-full border border-[#D9A85B]/50 px-2 py-0.5 text-[11px] font-semibold text-[#E8C07A]">
                      {getCategoryBadgeLabel(item)}
                    </span>
                  </div>
                  <p className="inline-flex items-center gap-1.5 text-[13px] text-[#C7BEB0]">
                    <MapPin size={13} aria-hidden="true" />
                    <span>{item.area}</span>
                  </p>
                  <div className="mt-auto pt-2.5 border-t border-[#2F2A22] flex items-center justify-between gap-2">
                    <span className="font-bold text-[16px] text-[#E8C07A]">
                      {getFormattedMinPrice(item)}
                    </span>
                    <span className="text-[12px] text-[#C7BEB0]">
                      {getStockLabel(item)}
                    </span>
                  </div>
                  <div className="flex flex-row-reverse sm:flex-row items-center gap-2 pt-1">
                    <Link
                      href={getDetailHref(item, catalog.catalogId)}
                      className="dp-pub-motion-btn dp-pub-sheen inline-flex min-h-[42px] flex-1 items-center justify-center rounded-xl border dp-btn-gold-luxury px-3 text-[13.5px] font-bold"
                    >
                      Detail
                    </Link>
                    {getBrochureHref(item, catalog.catalogId) ? (
                      <Link
                        href={getBrochureHref(item, catalog.catalogId)!}
                        className="dp-pub-motion-btn inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border dp-btn-obsidian-outline-luxury px-3 text-[13.5px] font-semibold"
                      >
                        <FileText size={14} aria-hidden="true" />
                        <span>Brosur</span>
                      </Link>
                    ) : null}
                  </div>
                </div>
              </PublicScrollReveal>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ---------------- GAYA C: PORTAL KATALOG CEPAT ----------------
  if (catalog.layoutId === "compact_portal") {
    return (
      <div key={catalog.layoutId} className="flex flex-col gap-5">
        <PublicHeroStagger>
          <PublicHeroItem
            as="section"
            className="rounded-2xl border border-[#DDE1DE] dark:border-white/12 bg-white dark:bg-[#1A1815] p-4 sm:p-5 flex flex-col gap-3"
          >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-[22px] sm:text-[26px] font-bold text-[#171412] dark:text-[#F5F2EC]">
                {resolvedTitle}
              </h2>
              <p className="text-[13px] text-[#575049] dark:text-[#B5AEA3]">
                {catalog.subtitle ||
                  `Menampilkan ${filtered.length} dari ${catalog.projects.length} ${hasNonPerumahan ? "properti" : "perumahan"}`}
              </p>
            </div>
            {contactWaHref ? (
              <a
                href={contactWaHref}
                target="_blank"
                rel="noopener noreferrer"
                className="dp-pub-motion-btn dp-pub-sheen ml-auto sm:ml-0 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border dp-btn-emerald-luxury px-4 text-[13px] font-semibold"
              >
                <MessageCircle size={14} aria-hidden="true" />
                <span>Tanya {catalog.salesContact?.salesName ?? "Sales"}</span>
              </a>
            ) : null}
          </div>

          {categoryFilterBar}
          <div
            className={`grid grid-cols-2 gap-2 ${
              showHousingChips ? "lg:grid-cols-4" : "lg:grid-cols-3"
            }`}
          >
            <div className="relative col-span-2 lg:col-span-1">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#575049] dark:text-[#B5AEA3]"
                aria-hidden="true"
              />
              <label htmlFor="pub-cat-search-c" className="sr-only">
                Cari properti
              </label>
              <input
                id="pub-cat-search-c"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari nama / daerah..."
                className="bento-input w-full !pl-9 !min-h-[40px]"
              />
            </div>
            <select
              aria-label="Filter daerah"
              value={areaFilter}
              onChange={(e) => setAreaFilter(e.target.value)}
              className="bento-input min-w-0 !min-h-[40px] cursor-pointer"
            >
              <option value="">Semua Daerah</option>
              {areas.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter harga maksimal"
              value={priceMax}
              onChange={(e) =>
                setPriceMax(
                  e.target.value as
                    | ""
                    | "250000000"
                    | "400000000"
                    | "750000000"
                )
              }
              className="bento-input min-w-0 !min-h-[40px] cursor-pointer"
            >
              <option value="">Semua Harga</option>
              <option value="250000000">Maks. Rp 250 Juta</option>
              <option value="400000000">Maks. Rp 400 Juta</option>
              <option value="750000000">Maks. Rp 750 Juta</option>
            </select>
            {showHousingChips ? (
              <div
                className="col-span-2 lg:col-span-1 flex items-center gap-1.5"
                role="group"
                aria-label="Filter jenis perumahan"
              >
                {(["subsidi", "komersil"] as const).map((t) => {
                  const active = selectedTypes.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setSelectedTypes((prev) =>
                          toggleCatalogHousingType(prev, t)
                        )
                      }
                      className={`dp-pub-motion-btn min-h-[40px] flex-1 rounded-xl border px-3 text-[13px] font-semibold cursor-pointer ${
                        active
                          ? "dp-btn-emerald-luxury"
                          : "dp-btn-ivory-luxury"
                      }`}
                    >
                      {formatHousingType(t)}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
          </PublicHeroItem>
        </PublicHeroStagger>

        {filtered.length === 0 ? (
          <PublicScrollReveal>{filterEmptyNode}</PublicScrollReveal>
        ) : (
          <div className="flex flex-col gap-3">
            {filtered.map((item, idx) => (
              <PublicScrollReveal
                key={item.id}
                as="article"
                interactive
                className="overflow-hidden rounded-2xl border border-[#DDE1DE] dark:border-white/12 bg-white dark:bg-[#1A1815] grid grid-cols-1 md:grid-cols-12"
              >
                <div className="md:col-span-4 lg:col-span-3">
                  <ProjectImage
                    item={item}
                    aspectClass="aspect-[16/10] md:h-full"
                    priority={idx === 0}
                  />
                </div>
                <div className="md:col-span-5 lg:col-span-6 p-4 flex flex-col justify-center gap-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="bento-badge">
                      {getCategoryBadgeLabel(item)}
                    </span>
                    <span
                      className={`bento-badge ${
                        item.status === "sold_out"
                          ? "bento-badge--danger"
                          : "bento-badge--ok"
                      }`}
                    >
                      {getStockLabel(item)}
                    </span>
                  </div>
                  <h3 className="font-serif text-[19px] font-bold text-[#171412] dark:text-[#F5F2EC]">
                    {item.name}
                  </h3>
                  <p className="inline-flex items-center gap-1 text-[13px] text-[#575049] dark:text-[#B5AEA3]">
                    <MapPin size={14} aria-hidden="true" />
                    <span>
                      {item.developerName
                        ? `${item.area} · ${item.developerName}`
                        : item.area}
                    </span>
                  </p>
                  {supportsBuildingStatus(item.propertyType ?? "perumahan") &&
                  item.buildingStatuses.length > 0 ? (
                    <p className="text-[12.5px] text-[#575049] dark:text-[#B5AEA3]">
                      {item.buildingStatuses
                        .map((s) => formatBuildingStatus(s))
                        .join(" · ")}
                      {item.paymentMethods.length > 0
                        ? ` · ${item.paymentMethods
                            .map((m) => PAYMENT_LABELS[m])
                            .join("/")}`
                        : ""}
                    </p>
                  ) : item.propertyType === "kavling" ? (
                    <p className="text-[12.5px] text-[#575049] dark:text-[#B5AEA3]">
                      Tanah Kavling
                      {item.paymentMethods.length > 0
                        ? ` · ${item.paymentMethods
                            .map((m) => PAYMENT_LABELS[m])
                            .join("/")}`
                        : ""}
                    </p>
                  ) : null}
                </div>
                <div className="md:col-span-3 p-4 border-t md:border-t-0 md:border-l border-[#EAECEB] dark:border-white/10 flex flex-row md:flex-col items-center md:items-end justify-between gap-2.5">
                  <div className="md:text-right">
                    <span className="block text-[11px] text-[#575049] dark:text-[#B5AEA3]">
                      Mulai dari
                    </span>
                    <span className="bento-num text-[16px] text-[#0F5132] dark:text-[#6EE7B7]">
                      {getFormattedMinPrice(item)}
                    </span>
                  </div>
                  <div className="flex flex-row-reverse sm:flex-row items-center gap-1.5 md:w-full">
                    <Link
                      href={getDetailHref(item, catalog.catalogId)}
                      className={`dp-pub-motion-btn dp-pub-sheen inline-flex min-h-[40px] items-center justify-center rounded-xl border dp-btn-emerald-luxury text-[13px] font-semibold ${
                        getBrochureHref(item, catalog.catalogId)
                          ? "px-3.5 md:flex-1"
                          : "min-w-[112px] px-5 md:min-w-0 md:px-3.5 md:flex-1"
                      }`}
                    >
                      Detail
                    </Link>
                    {getBrochureHref(item, catalog.catalogId) ? (
                      <Link
                        href={getBrochureHref(item, catalog.catalogId)!}
                        className="dp-pub-motion-btn inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border dp-btn-ivory-luxury px-3 text-[13px] font-semibold"
                      >
                        <FileText size={14} aria-hidden="true" />
                        <span>Brosur</span>
                      </Link>
                    ) : null}
                  </div>
                </div>
              </PublicScrollReveal>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ---------------- GAYA D: MAJALAH HUNIAN ----------------
  if (catalog.layoutId === "editorial_magazine") {
    return (
      <div key={catalog.layoutId} className="flex flex-col gap-7">
        <PublicHeroStagger className="flex flex-col gap-6">
          <PublicHeroItem
            as="header"
            className="border-y border-[#D8CFBE] dark:border-white/15 py-6 text-center flex flex-col items-center gap-2"
          >
          <h2 className="font-serif text-[32px] sm:text-[40px] font-bold tracking-tight text-[#171412] dark:text-[#F5F2EC]">
            {resolvedTitle}
          </h2>
          {catalog.subtitle ? (
            <p className="max-w-xl text-[15px] leading-relaxed text-[#575049] dark:text-[#B5AEA3]">
              {catalog.subtitle}
            </p>
          ) : null}
          {catalog.salesContact?.salesName ? (
            <p className="text-[12.5px] font-semibold text-[#7A4E16] dark:text-[#E6BC73]">
              Kontak resmi katalog: {catalog.salesContact.salesName}
              {catalog.salesContact.whatsappNumber
                ? ` · WA ${
                    formatIndonesianPhoneDisplay(
                      catalog.salesContact.whatsappNumber
                    ) ?? catalog.salesContact.whatsappNumber
                  }`
                : ""}
            </p>
          ) : null}
          </PublicHeroItem>

          <PublicHeroItem className="flex flex-col items-center gap-2">
          {categoryFilterBar}
          <div className="flex flex-nowrap sm:flex-wrap items-center justify-start sm:justify-center gap-1.5 sm:gap-2 overflow-x-auto sm:overflow-visible max-w-full py-1.5 -my-1.5 px-1 -mx-1 sm:py-0 sm:my-0 sm:px-0 sm:mx-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {(showHousingChips ? (["", "subsidi", "komersil"] as const) : ([""] as const)).map((t) => {
            const active = t === "" ? !hasFilter : selectedTypes.includes(t);
            return (
              <button
                key={t || "all"}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  if (t === "") {
                    resetFilters();
                  } else {
                    setSelectedTypes((prev) =>
                      toggleCatalogHousingType(prev, t)
                    );
                  }
                }}
                className={`dp-pub-motion-btn shrink-0 whitespace-nowrap min-h-[34px] sm:min-h-[38px] rounded-full border px-2.5 sm:px-4 text-[11.5px] sm:text-[13px] font-semibold cursor-pointer ${
                  active
                    ? "dp-btn-obsidian-luxury"
                    : "dp-btn-ivory-luxury"
                }`}
              >
                {t === "" ? (
                  <>
                    <span className="sm:hidden">Semua</span>
                    <span className="hidden sm:inline">Semua Koleksi</span>
                  </>
                ) : (
                  formatHousingType(t)
                )}
              </button>
            );
          })}
          {contactWaHref ? (
            <a
              href={contactWaHref}
              target="_blank"
              rel="noopener noreferrer"
              className="dp-pub-motion-btn dp-pub-sheen shrink-0 whitespace-nowrap inline-flex min-h-[34px] sm:min-h-[38px] items-center gap-1.5 rounded-full border dp-btn-emerald-luxury px-2.5 sm:px-4 text-[11.5px] sm:text-[13px] font-semibold"
            >
              <MessageCircle size={14} aria-hidden="true" />
              <span>WhatsApp</span>
            </a>
          ) : null}
          </div>
          </PublicHeroItem>
        </PublicHeroStagger>

        {filtered.length === 0 ? (
          <PublicScrollReveal>{filterEmptyNode}</PublicScrollReveal>
        ) : (
          <div className="flex flex-col gap-10">
            {filtered.map((item, idx) => {
              const reversed = idx % 2 === 1;
              return (
                <PublicScrollReveal
                  key={item.id}
                  as="article"
                  interactive
                  hoverY={-2}
                  cardTone="minimal"
                  className="grid grid-cols-1 gap-6 items-center border-b border-[#DDD4C4] dark:border-white/10 pb-10 lg:grid-cols-12"
                >
                  <div
                    className={`lg:col-span-7 overflow-hidden rounded-xl ${
                      reversed ? "lg:order-2" : ""
                    }`}
                  >
                    <ProjectImage
                      item={item}
                      aspectClass="aspect-[16/10]"
                      priority={idx === 0}
                    />
                  </div>
                  <div
                    className={`lg:col-span-5 flex flex-col gap-3 ${
                      reversed ? "lg:order-1" : ""
                    }`}
                  >
                    <span className="font-serif text-[28px] font-bold leading-none text-[#7A4E16] dark:text-[#E6BC73]">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <h3 className="font-serif text-[26px] font-bold leading-tight text-[#171412] dark:text-[#F5F2EC]">
                      {item.name}
                    </h3>
                    <p className="inline-flex items-center gap-1.5 text-[13.5px] text-[#575049] dark:text-[#B5AEA3]">
                      <MapPin size={14} aria-hidden="true" />
                      <span>
                        {item.area} · {getCategoryBadgeLabel(item)}
                      </span>
                    </p>
                    {item.description ? (
                      <p className="text-[14.5px] leading-relaxed text-[#453F38] dark:text-[#C5BFB6] line-clamp-4">
                        {item.description}
                      </p>
                    ) : null}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13.5px] pt-1">
                      <span className="bento-num text-[#0F5132] dark:text-[#6EE7B7]">
                        {getFormattedMinPrice(item)}
                      </span>
                      <span className="text-[#575049] dark:text-[#B5AEA3]">
                        {getStockLabel(item)}
                      </span>
                      {item.paymentMethods.length > 0 ? (
                        <span className="text-[#575049] dark:text-[#B5AEA3]">
                          {item.paymentMethods
                            .map((m) => PAYMENT_LABELS[m])
                            .join(" / ")}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex flex-row-reverse sm:flex-row flex-wrap gap-2 pt-2">
                      <Link
                        href={getDetailHref(item, catalog.catalogId)}
                        className={`dp-pub-motion-btn dp-pub-sheen inline-flex min-h-[42px] items-center justify-center rounded-xl border dp-btn-obsidian-luxury px-5 text-[13.5px] font-semibold ${
                          getBrochureHref(item, catalog.catalogId)
                            ? ""
                            : "w-full sm:w-auto sm:min-w-[168px]"
                        }`}
                      >
                        Baca Detail
                      </Link>
                      {getBrochureHref(item, catalog.catalogId) ? (
                        <Link
                          href={getBrochureHref(item, catalog.catalogId)!}
                          className="dp-pub-motion-btn inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border dp-btn-ivory-luxury px-4 text-[13.5px] font-semibold"
                        >
                          <FileText size={14} aria-hidden="true" />
                          <span>Brosur</span>
                        </Link>
                      ) : null}
                    </div>
                  </div>
                </PublicScrollReveal>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // ---------------- GAYA E: SHOWCASE EMERALD BENTO ----------------
  if (catalog.layoutId === "emerald_bento") {
    return (
      <div key={catalog.layoutId} className="flex flex-col gap-5">
        <PublicHeroStagger className="flex flex-col gap-5">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <PublicHeroItem
              as="section"
              interactive
              hoverY={-2}
              cardTone="forest"
              className="lg:col-span-8 rounded-2xl bg-[#0F5132] text-white p-5 sm:p-6 flex flex-col justify-between gap-4"
            >
            <div>
              <h2 className="font-serif text-[26px] sm:text-[32px] font-bold leading-tight text-white">
                {resolvedTitle}
              </h2>
              {catalog.subtitle ? (
                <p className="mt-2 text-[14.5px] text-[#D1FAE5] max-w-xl">
                  {catalog.subtitle}
                </p>
              ) : null}
            </div>
            <div className="flex items-center justify-between gap-3">
              {catalog.salesContact ? (
                <div className="flex min-w-0 items-center gap-3">
                  <SalesAvatar
                    name={catalog.salesContact.salesName ?? "Sales"}
                    avatarUrl={catalog.salesContact.salesAvatarUrl}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/30 bg-[#14532D] text-[13px] font-bold text-white"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold text-white">
                      {catalog.salesContact.salesName ?? "Tim Sales"}
                    </p>
                    <p className="truncate text-[12px] text-[#D1FAE5]">
                      Kontak resmi katalog
                    </p>
                  </div>
                </div>
              ) : null}
              {contactWaHref ? (
                <a
                  href={contactWaHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="dp-pub-motion-btn dp-pub-sheen inline-flex shrink-0 min-h-[42px] items-center gap-2 rounded-xl border dp-pub-btn--white px-3.5 sm:px-4 text-[13.5px] font-bold"
                >
                  <MessageCircle size={15} aria-hidden="true" />
                  <span>WhatsApp</span>
                </a>
              ) : null}
            </div>
            </PublicHeroItem>

            <PublicHeroItem
              as="section"
              interactive
              hoverY={-2}
              cardTone="obsidian"
              className="lg:col-span-4 rounded-2xl bg-[#171412] text-white p-5 sm:p-6 flex flex-col justify-between gap-4"
            >
            <span className="bento-badge bento-badge--ink self-start">
              Ringkasan Katalog
            </span>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="font-serif text-[32px] font-bold leading-none text-white">
                  <CountUpNumber value={catalog.projects.length} />
                </p>
                <p className="mt-1 text-[12.5px] text-[#C8C0B4]">
                  {hasNonPerumahan ? "Properti" : "Perumahan"}
                </p>
              </div>
              <div>
                <p className="font-serif text-[32px] font-bold leading-none text-[#6EE7B7]">
                  <CountUpNumber value={totalAvailable} />
                </p>
                <p className="mt-1 text-[12.5px] text-[#C8C0B4]">
                  Unit tersedia
                </p>
              </div>
            </div>
            </PublicHeroItem>
          </div>

          <PublicHeroItem className="flex flex-col gap-2">
          {categoryFilterBar}
          <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-auto sm:min-w-[200px] sm:flex-1 sm:max-w-md">
            <Search
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#575049] dark:text-[#B5AEA3]"
              aria-hidden="true"
            />
            <label htmlFor="pub-cat-search-e" className="sr-only">
              Cari properti
            </label>
            <input
              id="pub-cat-search-e"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama properti atau daerah..."
              className="bento-input w-full !pl-9 !bg-white dark:!bg-[#1A1815]"
            />
          </div>
          <div className="flex w-full flex-nowrap items-center gap-1.5 sm:contents">
          {(showHousingChips ? (["", "subsidi", "komersil"] as const) : ([""] as const)).map((t) => {
            const active = t === "" ? !hasFilter : selectedTypes.includes(t);
            return (
              <button
                key={t || "all"}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  if (t === "") {
                    resetFilters();
                  } else {
                    setSelectedTypes((prev) =>
                      toggleCatalogHousingType(prev, t)
                    );
                  }
                }}
                className={`dp-pub-motion-btn shrink-0 whitespace-nowrap min-h-[40px] rounded-xl border px-2.5 sm:px-3.5 text-[12px] sm:text-[13px] font-semibold cursor-pointer ${
                  active
                    ? "dp-btn-emerald-luxury"
                    : "dp-btn-ivory-luxury"
                }`}
              >
                {t === "" ? "Semua" : formatHousingType(t)}
              </button>
            );
          })}
          {areas.length > 0 ? (
            <select
              aria-label="Filter daerah"
              value={areaFilter}
              onChange={(e) => setAreaFilter(e.target.value)}
              className="bento-input min-w-0 flex-1 sm:flex-none !min-h-[40px] sm:!w-auto !pl-2.5 sm:!pl-3 !pr-9 sm:!pr-10 !text-[12px] sm:!text-[13px] !bg-white dark:!bg-[#1A1815] cursor-pointer"
            >
              <option value="">Semua Daerah</option>
              {areas.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          ) : null}
          </div>
          </div>
          </PublicHeroItem>
        </PublicHeroStagger>

        {filtered.length === 0 ? (
          <PublicScrollReveal>{filterEmptyNode}</PublicScrollReveal>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((item, idx) => (
              <PublicScrollReveal
                key={item.id}
                as="article"
                interactive
                className="overflow-hidden rounded-2xl border border-[#E2DDD4] dark:border-white/12 bg-white dark:bg-[#1A1815] flex flex-col"
              >
                <div className="relative">
                  <ProjectImage
                    item={item}
                    aspectClass="aspect-[16/10]"
                    priority={idx === 0}
                  />
                  <span className="absolute left-3 top-3 rounded-lg bg-[#171412]/85 px-2.5 py-1 text-[11px] font-semibold text-white">
                    {item.area}
                  </span>
                </div>
                <div className="p-4 flex flex-1 flex-col gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-serif text-[18px] font-bold text-[#171412] dark:text-[#F5F2EC]">
                      {item.name}
                    </h3>
                    <span className="bento-badge shrink-0">
                      {getCategoryBadgeLabel(item)}
                    </span>
                  </div>
                  <div className="mt-auto pt-2 border-t border-[#ECE7DE] dark:border-white/10 flex items-center justify-between gap-2">
                    <span className="bento-num text-[15px] text-[#0F5132] dark:text-[#6EE7B7]">
                      {getFormattedMinPrice(item)}
                    </span>
                    <span className="text-[12px] font-semibold text-[#575049] dark:text-[#B5AEA3]">
                      {getStockLabel(item)}
                    </span>
                  </div>
                  <div className="flex flex-row-reverse sm:flex-row items-center gap-1.5 pt-1">
                    <Link
                      href={getDetailHref(item, catalog.catalogId)}
                      className="dp-pub-motion-btn dp-pub-sheen inline-flex min-h-[40px] flex-1 items-center justify-center rounded-xl border dp-btn-emerald-luxury px-3 text-[13px] font-semibold"
                    >
                      Detail
                    </Link>
                    {getBrochureHref(item, catalog.catalogId) ? (
                      <Link
                        href={getBrochureHref(item, catalog.catalogId)!}
                        className="dp-pub-motion-btn inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border dp-btn-ivory-luxury px-3 text-[13px] font-semibold"
                      >
                        <FileText size={14} aria-hidden="true" />
                        <span>Brosur</span>
                      </Link>
                    ) : null}
                  </div>
                </div>
              </PublicScrollReveal>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ---------------- GAYA F: HUNIAN HANGAT (WARM LIVING) ----------------
  return (
    <div key={catalog.layoutId} className="flex flex-col gap-5">
      <PublicHeroStagger className="flex flex-col gap-5">
        <PublicHeroItem as="section" className="flex flex-col gap-2">
        <h2 className="font-serif text-[28px] sm:text-[34px] font-bold text-[#171412] dark:text-[#F5F2EC]">
          {resolvedTitle}
        </h2>
        {catalog.subtitle ? (
          <p className="text-[15px] text-[#575049] dark:text-[#B5AEA3] max-w-2xl">
            {catalog.subtitle}
          </p>
        ) : null}
        </PublicHeroItem>

        <PublicHeroItem className="flex flex-col gap-2">
        {categoryFilterBar}
        <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1 max-w-md">
          <Search
            size={16}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7A4E16] dark:text-[#E6BC73]"
            aria-hidden="true"
          />
          <label htmlFor="pub-cat-search-f" className="sr-only">
            Cari properti
          </label>
          <input
            id="pub-cat-search-f"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama properti atau daerah..."
            className="min-h-[42px] w-full rounded-full border border-[#E0D5C2] dark:border-white/15 bg-white dark:bg-[#1A1815] pl-10 pr-4 text-[13.5px] text-[#171412] dark:text-[#F5F2EC] placeholder:text-[#786D5F] dark:placeholder:text-[#A39A8C]"
          />
        </div>
        <div className="flex w-full sm:w-auto flex-nowrap sm:flex-wrap items-center gap-1 sm:gap-2 overflow-x-auto sm:overflow-visible py-1.5 -my-1.5 px-1 -mx-1 sm:py-0 sm:my-0 sm:px-0 sm:mx-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {(showHousingChips ? (["", "subsidi", "komersil"] as const) : ([""] as const)).map((t) => {
          const active = t === "" ? !hasFilter : selectedTypes.includes(t);
          return (
            <button
              key={t || "all"}
              type="button"
              aria-pressed={active}
              onClick={() => {
                if (t === "") {
                  resetFilters();
                } else {
                  setSelectedTypes((prev) =>
                    toggleCatalogHousingType(prev, t)
                  );
                }
              }}
              className={`dp-pub-motion-btn shrink-0 whitespace-nowrap min-h-[32px] sm:min-h-[42px] rounded-full border px-2 sm:px-4 text-[11px] sm:text-[13px] font-semibold cursor-pointer ${
                active
                  ? "dp-btn-denah-luxury"
                  : "dp-btn-ivory-luxury"
              }`}
            >
              {t === "" ? "Semua" : formatHousingType(t)}
            </button>
          );
        })}
        {areas.length > 0 ? (
          <select
            aria-label="Filter daerah"
            value={areaFilter}
            onChange={(e) => setAreaFilter(e.target.value)}
            className="min-w-0 flex-1 sm:flex-none min-h-[32px] sm:min-h-[42px] rounded-full border border-[#E0D5C2] dark:border-white/15 bg-white dark:bg-[#1A1815] pl-2.5 pr-8 sm:pl-4 sm:pr-10 bg-[position:right_10px_center] sm:bg-[position:right_14px_center] text-[11px] sm:text-[13px] font-semibold text-[#171412] dark:text-[#F5F2EC] cursor-pointer"
          >
            <option value="">Semua Daerah</option>
            {areas.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        ) : null}
        </div>
        </div>
        </PublicHeroItem>
      </PublicHeroStagger>

      {filtered.length === 0 ? (
        <PublicScrollReveal>{filterEmptyNode}</PublicScrollReveal>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {filtered.map((item, idx) => {
            const perProjectWa = buildWhatsappCatalogUrl({
              whatsappNumber: catalog.salesContact?.whatsappNumber,
              message: `Halo ${catalog.salesContact?.salesName ?? ""}, saya tertarik dengan ${item.name} di ${item.area}. Boleh info lengkapnya?`,
            });
            return (
              <PublicScrollReveal
                key={item.id}
                as="article"
                interactive
                className="rounded-3xl border border-[#E6DCCB] dark:border-white/12 bg-white dark:bg-[#1A1815] p-3 flex flex-col gap-3"
              >
                <div className="overflow-hidden rounded-2xl">
                  <ProjectImage
                    item={item}
                    aspectClass="aspect-[16/10]"
                    priority={idx === 0}
                  />
                </div>
                <div className="px-2 pb-1 flex flex-1 flex-col gap-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-serif text-[21px] font-bold text-[#171412] dark:text-[#F5F2EC]">
                        {item.name}
                      </h3>
                      <p className="inline-flex items-center gap-1 text-[13.5px] text-[#575049] dark:text-[#B5AEA3]">
                        <MapPin size={14} aria-hidden="true" />
                        <span>{item.area}</span>
                      </p>
                    </div>
                    <span className="bento-badge bento-badge--komersil shrink-0">
                      {getCategoryBadgeLabel(item)}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between gap-2 border-t border-[#EFE7D9] dark:border-white/10 pt-2.5">
                    <div>
                      <span className="block text-[11px] text-[#575049] dark:text-[#B5AEA3]">
                        Mulai dari
                      </span>
                      <span className="bento-num text-[17px] text-[#7A4E16] dark:text-[#E6BC73]">
                        {getFormattedMinPrice(item)}
                      </span>
                    </div>
                    <span className="text-[12.5px] font-semibold text-[#0F5132] dark:text-[#6EE7B7]">
                      {getStockLabel(item)}
                    </span>
                  </div>

                  <div className="mt-auto flex flex-row-reverse sm:flex-row flex-nowrap items-center gap-2 pt-1">
                    <Link
                      href={getDetailHref(item, catalog.catalogId)}
                      className="dp-pub-motion-btn dp-pub-sheen inline-flex min-h-[42px] flex-1 items-center justify-center rounded-xl border dp-btn-denah-luxury px-3.5 text-[13.5px] font-semibold"
                    >
                      Detail
                    </Link>
                    {getBrochureHref(item, catalog.catalogId) ? (
                      <Link
                        href={getBrochureHref(item, catalog.catalogId)!}
                        className="dp-pub-motion-btn inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border dp-btn-ivory-luxury px-3.5 text-[13.5px] font-semibold"
                      >
                        <FileText size={14} aria-hidden="true" />
                        <span>Brosur</span>
                      </Link>
                    ) : null}
                    {perProjectWa ? (
                      <a
                        href={perProjectWa}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Tanya ${item.name} lewat WhatsApp`}
                        className="dp-pub-motion-btn dp-pub-sheen inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl border dp-btn-emerald-luxury px-3"
                      >
                        <MessageCircle size={16} aria-hidden="true" />
                      </a>
                    ) : null}
                  </div>
                </div>
              </PublicScrollReveal>
            );
          })}
        </div>
      )}
    </div>
  );
}
