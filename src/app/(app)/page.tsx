"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, Globe, Plus, RotateCcw, Search } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { usePageLoading } from "@/components/loading/GlobalLoadingProvider";
import { CountUpNumber, RevealCard, RevealSection, ScrollReveal, StaggerGroup } from "@/components/motion";
import { EditPropertyModal } from "@/components/perumahan/EditPropertyModal";
import { ProjectCoverArtwork } from "@/components/perumahan/ProjectCoverArtwork";
import { PublicCatalogShareModal } from "@/components/public-catalog/PublicCatalogShareModal";
import {
  formatBuildingStatus,
  formatHousingType,
  hasHousingType,
  toggleHousingTypeFilter,
  type HousingType,
  type HousingTypeFilter,
} from "@/lib/format";
import {
  formatPropertyType,
  formatUnitPrice,
  getSoldOutLabel,
  normalizePropertyType,
  PROPERTY_TYPES,
  supportsBuildingStatus,
  supportsHousingType,
  type PropertyType,
  type PropertyTypeFilter,
  type RentPeriod,
} from "@/lib/property-type";
import { useRealtimeSync } from "@/lib/use-realtime-sync";

export interface CatalogProjectCard {
  id: string;
  name: string;
  area: string;
  developerName: string | null;
  propertyType?: PropertyType;
  housingType: HousingType;
  status: "active" | "sold_out";
  unitCount?: number;
  unitsAvailable: number;
  unitsBooked?: number;
  unitsTotal: number;
  minPrice: number | null;
  minPriceRentPeriod?: RentPeriod | null;
  buildingStatuses: Array<"siap_huni" | "indent" | "siap_bangun">;
  coverUrl: string | null;
}

interface FilterState {
  q: string;
  area: string;
  propertyType: PropertyTypeFilter;
  housingType: HousingTypeFilter;
  buildingStatus: "" | "siap_huni" | "indent" | "siap_bangun";
  availability: "" | "tersedia" | "dibooking" | "terjual";
  priceMax: "" | "200000000" | "350000000" | "500000000";
}

const DEFAULT_FILTERS: FilterState = {
  q: "",
  area: "",
  propertyType: "",
  housingType: "",
  buildingStatus: "",
  availability: "",
  priceMax: "",
};

function parseFiltersFromSearch(searchStr: string): FilterState {
  const sp = new URLSearchParams(searchStr);
  const pt = sp.get("property_type");
  const ht = sp.get("housing_type");
  const bs = sp.get("building_status");
  const av = sp.get("availability");
  const pm = sp.get("price_max");
  return {
    q: sp.get("q") ?? "",
    area: sp.get("area") ?? "",
    propertyType:
      pt === "perumahan" || pt === "kavling" || pt === "kontrakan" ? pt : "",
    housingType:
      ht === "subsidi" || ht === "komersil" || ht === "campuran" ? ht : "",
    buildingStatus:
      bs === "siap_huni" || bs === "indent" || bs === "siap_bangun" ? bs : "",
    availability:
      av === "tersedia" || av === "dibooking" || av === "terjual" ? av : "",
    priceMax:
      pm === "200000000" || pm === "350000000" || pm === "500000000" ? pm : "",
  };
}

function buildFilterSearchParams(filters: FilterState): URLSearchParams {
  const sp = new URLSearchParams();
  if (filters.q.trim()) sp.set("q", filters.q.trim());
  if (filters.area) sp.set("area", filters.area);
  if (filters.propertyType) sp.set("property_type", filters.propertyType);
  if (filters.housingType) sp.set("housing_type", filters.housingType);
  if (filters.buildingStatus) sp.set("building_status", filters.buildingStatus);
  if (filters.availability) sp.set("availability", filters.availability);
  if (filters.priceMax) sp.set("price_max", filters.priceMax);
  return sp;
}

export default function BerandaPage() {
  const [projects, setProjects] = useState<CatalogProjectCard[]>([]);
  const [areas, setAreas] = useState<string[]>([]);
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [searchInput, setSearchInput] = useState("");
  const [hydratedFilters, setHydratedFilters] = useState(false);
  const [loading, setLoading] = useState(true);
  usePageLoading(loading, "Memuat katalog properti...");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [publicCatalogOpen, setPublicCatalogOpen] = useState(false);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [lowStockThreshold, setLowStockThreshold] = useState(3);
  const brochureFeatureEnabled = true;

  const loadAreas = useCallback(async () => {
    try {
      const filtersRes = await fetch("/api/projects/filters", {
        cache: "no-store",
      });
      if (filtersRes.ok) {
        const data = (await filtersRes.json()) as { areas?: string[] };
        if (data.areas) {
          setAreas(data.areas);
        }
      }
    } catch {
      // Daftar daerah opsional saat offline
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const initial =
        typeof window !== "undefined"
          ? parseFiltersFromSearch(window.location.search)
          : DEFAULT_FILTERS;
      setFilters(initial);
      setSearchInput(initial.q);
      setHydratedFilters(true);
    }, 0);

    void (async () => {
      await loadAreas();
      try {
        const settingsRes = await fetch("/api/settings", { cache: "no-store" });
        if (settingsRes.ok) {
          const settingsData = (await settingsRes.json()) as {
            lowStockThreshold?: unknown;
          };
          const parsedThreshold = Number(settingsData.lowStockThreshold);
          if (Number.isInteger(parsedThreshold) && parsedThreshold >= 1) {
            setLowStockThreshold(parsedThreshold);
          }
        }
      } catch {
        // Ambang stok opsional saat offline
      }
    })();

    return () => window.clearTimeout(timer);
  }, [loadAreas]);

  useEffect(() => {
    if (!hydratedFilters) return;
    const timer = setTimeout(() => {
      setFilters((prev) =>
        prev.q === searchInput ? prev : { ...prev, q: searchInput }
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, hydratedFilters]);

  const projectsAbortRef = useRef<AbortController | null>(null);
  const projectsSeqRef = useRef(0);

  const loadProjects = useCallback(
    async (active: FilterState, options?: { silent?: boolean }) => {
      const silent = options?.silent ?? false;
      projectsAbortRef.current?.abort();
      const controller = new AbortController();
      projectsAbortRef.current = controller;
      const seq = ++projectsSeqRef.current;

      if (!silent) {
        setLoading(true);
        setErrorMsg(null);
      }
      try {
        const qs = buildFilterSearchParams(active).toString();
        const res = await fetch(`/api/projects${qs ? `?${qs}` : ""}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const data = (await res.json()) as {
          projects?: CatalogProjectCard[];
          brochureFeatureEnabled?: boolean;
          error?: string;
        };
        if (seq !== projectsSeqRef.current) return;
        if (!res.ok) {
          if (!silent) {
            setErrorMsg(data.error ?? "Gagal memuat katalog properti.");
          }
          return;
        }
        setProjects(data.projects ?? []);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        if (seq !== projectsSeqRef.current) return;
        if (!silent) {
          setErrorMsg(
            "Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu muat ulang."
          );
        }
      } finally {
        if (!silent && seq === projectsSeqRef.current) {
          setLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    return () => {
      projectsAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!hydratedFilters) return;
    const qs = buildFilterSearchParams(filters).toString();
    if (typeof window !== "undefined") {
      const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
      window.history.replaceState(null, "", nextUrl);
    }
    const timer = window.setTimeout(() => {
      void loadProjects(filters);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [filters, hydratedFilters, loadProjects]);

  useRealtimeSync(
    () => loadProjects(filters, { silent: true }),
    { enabled: hydratedFilters, intervalMs: 45_000 }
  );

  const filtered = projects;
  const hasActiveFilter = Boolean(
    filters.q.trim() ||
      filters.area ||
      filters.propertyType ||
      filters.housingType ||
      filters.buildingStatus ||
      filters.availability ||
      filters.priceMax
  );
  const showHousingTypeChips =
    filters.propertyType === "" || filters.propertyType === "perumahan";
  const showBuildingStatusChips = filters.propertyType !== "kavling";

  const activeProjectsCount = projects.filter(
    (p) => p.status === "active"
  ).length;
  const totalAvailableUnits = projects.reduce(
    (sum, p) => sum + p.unitsAvailable,
    0
  );

  function handleResetFilters() {
    setSearchInput("");
    setFilters(DEFAULT_FILTERS);
  }

  return (
    <AppShell
      title="Katalog Properti"
      subtitle="Katalog bersama tim sales untuk perumahan, kavling, dan kontrakan"
      hasMobileFab
      actions={
        <div className="grid w-full grid-cols-2 gap-2 lg:flex lg:w-auto lg:flex-wrap lg:items-center lg:gap-1.5">
          <button
            type="button"
            onClick={() => setPublicCatalogOpen(true)}
            className="vk-btn vk-btn--primary hidden lg:inline-flex justify-center !text-[13px] lg:w-auto"
          >
            <Globe size={16} aria-hidden="true" />
            <span>Tampilkan Publik</span>
          </button>
          <Link
            href="/pengaturan/mcp"
            className="vk-btn w-full justify-center !text-[13px] lg:w-auto"
          >
            Jalur MCP
          </Link>
          <Link
            href="/unit/tambah"
            className="vk-btn w-full justify-center !text-[13px] lg:w-auto"
          >
            <Plus aria-hidden="true" />
            <span>Tambah Unit</span>
          </Link>
          <Link
            href="/perumahan/baru"
            className="vk-btn vk-btn--accent hidden lg:inline-flex"
          >
            <Plus aria-hidden="true" />
            <span>Tambah Properti</span>
          </Link>
        </div>
      }
    >
      <StaggerGroup className="bento-grid">
        <RevealCard className="bento-tile bento-span-8 order-2 sm:order-none" spotlight>
          <div className="bento-search">
            <Search
              size={20}
              style={{ color: "var(--vk-color-muted)" }}
              aria-hidden="true"
            />
            <label htmlFor="cari-perumahan" className="sr-only">
              Cari nama properti atau developer
            </label>
            <input
              id="cari-perumahan"
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari nama properti, daerah, atau developer..."
            />
          </div>
          <div
            className="bento-chips"
            role="group"
            aria-label="Filter kategori properti"
          >
            <button
              type="button"
              className="bento-chip"
              aria-pressed={!hasActiveFilter}
              onClick={handleResetFilters}
            >
              Semua
            </button>
            {PROPERTY_TYPES.map((typeKey) => (
              <button
                key={typeKey}
                type="button"
                className="bento-chip"
                aria-pressed={filters.propertyType === typeKey}
                onClick={() =>
                  setFilters((f) => {
                    const nextType = f.propertyType === typeKey ? "" : typeKey;
                    return {
                      ...f,
                      propertyType: nextType,
                      housingType:
                        nextType === "kavling" || nextType === "kontrakan"
                          ? ""
                          : f.housingType,
                      buildingStatus:
                        nextType === "kavling" ? "" : f.buildingStatus,
                    };
                  })
                }
              >
                {formatPropertyType(typeKey)}
              </button>
            ))}
            {showHousingTypeChips ? (
              <>
                <button
                  type="button"
                  className="bento-chip"
                  aria-pressed={hasHousingType(filters.housingType, "subsidi")}
                  onClick={() =>
                    setFilters((f) => ({
                      ...f,
                      housingType: toggleHousingTypeFilter(
                        f.housingType,
                        "subsidi"
                      ),
                    }))
                  }
                >
                  Subsidi
                </button>
                <button
                  type="button"
                  className="bento-chip"
                  aria-pressed={hasHousingType(filters.housingType, "komersil")}
                  onClick={() =>
                    setFilters((f) => ({
                      ...f,
                      housingType: toggleHousingTypeFilter(
                        f.housingType,
                        "komersil"
                      ),
                    }))
                  }
                >
                  Komersil
                </button>
              </>
            ) : null}
            {showBuildingStatusChips ? (
              <>
                <button
                  type="button"
                  className="bento-chip"
                  aria-pressed={filters.buildingStatus === "siap_huni"}
                  onClick={() =>
                    setFilters((f) => ({
                      ...f,
                      buildingStatus:
                        f.buildingStatus === "siap_huni" ? "" : "siap_huni",
                    }))
                  }
                >
                  Siap Huni
                </button>
                <button
                  type="button"
                  className="bento-chip"
                  aria-pressed={filters.buildingStatus === "siap_bangun"}
                  onClick={() =>
                    setFilters((f) => ({
                      ...f,
                      buildingStatus:
                        f.buildingStatus === "siap_bangun" ? "" : "siap_bangun",
                    }))
                  }
                >
                  Siap Bangun
                </button>
                <button
                  type="button"
                  className="bento-chip"
                  aria-pressed={filters.buildingStatus === "indent"}
                  onClick={() =>
                    setFilters((f) => ({
                      ...f,
                      buildingStatus:
                        f.buildingStatus === "indent" ? "" : "indent",
                    }))
                  }
                >
                  Indent
                </button>
              </>
            ) : null}
            <button
              type="button"
              className="bento-chip"
              aria-pressed={filters.availability === "tersedia"}
              onClick={() =>
                setFilters((f) => ({
                  ...f,
                  availability:
                    f.availability === "tersedia" ? "" : "tersedia",
                }))
              }
            >
              Tersedia
            </button>
            <button
              type="button"
              className="bento-chip"
              aria-pressed={filters.availability === "dibooking"}
              onClick={() =>
                setFilters((f) => ({
                  ...f,
                  availability:
                    f.availability === "dibooking" ? "" : "dibooking",
                }))
              }
            >
              Dibooking
            </button>
            <button
              type="button"
              className="bento-chip"
              aria-pressed={filters.availability === "terjual"}
              onClick={() =>
                setFilters((f) => ({
                  ...f,
                  availability: f.availability === "terjual" ? "" : "terjual",
                }))
              }
            >
              {filters.propertyType === "kontrakan"
                ? "Habis Tersewa"
                : "Habis Terjual"}
            </button>
            <button
              type="button"
              className="bento-chip"
              aria-pressed={filters.priceMax === "200000000"}
              onClick={() =>
                setFilters((f) => ({
                  ...f,
                  priceMax: f.priceMax === "200000000" ? "" : "200000000",
                }))
              }
            >
              Maks. 200 Juta
            </button>
            <button
              type="button"
              className="bento-chip"
              aria-pressed={filters.priceMax === "500000000"}
              onClick={() =>
                setFilters((f) => ({
                  ...f,
                  priceMax: f.priceMax === "500000000" ? "" : "500000000",
                }))
              }
            >
              Maks. 500 Juta
            </button>
            {areas.map((areaName) => (
              <button
                key={areaName}
                type="button"
                className="bento-chip"
                aria-pressed={filters.area === areaName}
                onClick={() =>
                  setFilters((f) => ({
                    ...f,
                    area: f.area === areaName ? "" : areaName,
                  }))
                }
              >
                {areaName}
              </button>
            ))}
            {hasActiveFilter ? (
              <button
                type="button"
                className="bento-chip"
                onClick={handleResetFilters}
              >
                <RotateCcw aria-hidden="true" size={14} />
                <span>Reset Filter</span>
              </button>
            ) : null}
            </div>
        </RevealCard>

        <RevealCard className="bento-tile bento-tile--ink bento-span-4 order-1 sm:order-none" spotlight>
          <div className="bento-tile-head">
            <span className="bento-badge bento-badge--ink">
              Ringkasan Stok
            </span>
            <Link
              href="/riwayat"
              className="vk-btn vk-btn--ghost !min-h-[36px] !px-2.5 !text-white"
            >
              Lihat Riwayat
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="bento-kpi" style={{ color: "#FFFFFF" }}>
                <CountUpNumber value={activeProjectsCount} />
              </p>
              <p className="bento-muted" style={{ fontSize: "13px" }}>
                Properti aktif
              </p>
            </div>
            <div>
              <p className="bento-kpi" style={{ color: "#FFFFFF" }}>
                <CountUpNumber value={totalAvailableUnits} />
              </p>
              <p className="bento-muted" style={{ fontSize: "13px" }}>
                Total unit tersedia
              </p>
            </div>
          </div>
        </RevealCard>
      </StaggerGroup>

      <RevealSection className="bento-grid mt-4 pb-16 lg:pb-0" refreshKey={filtered.length}>
        {loading ? (
          <ScrollReveal
            as="section"
            className="bento-tile bento-span-12"
            data-state="loading"
            role="status"
          >
            <h2 className="bento-tile-title">Sinkronisasi Katalog</h2>
            <p className="bento-muted">
              Memuat daftar properti terbaru dan sisa unit dari database tim...
            </p>
          </ScrollReveal>
        ) : null}

        {errorMsg ? (
          <ScrollReveal
            as="section"
            className="bento-tile bento-tile--warm bento-span-12"
            data-state="error"
            role="alert"
          >
            <h2 className="bento-tile-title">Gagal Memuat Katalog</h2>
            <p className="bento-muted">{errorMsg}</p>
            <div>
              <button
                type="button"
                onClick={() => void loadProjects(filters)}
                className="vk-btn"
              >
                Muat Ulang Data
              </button>
            </div>
          </ScrollReveal>
        ) : null}

        {!loading && !errorMsg && filtered.length === 0 ? (
          <ScrollReveal
            as="section"
            className="bento-tile bento-tile--soft bento-span-12"
            data-state="empty"
          >
            <h2 className="bento-tile-title">
              {!hasActiveFilter
                ? "Belum Ada Data Properti"
                : "Filter Tidak Menemukan Hasil"}
            </h2>
            <p className="bento-muted">
              {!hasActiveFilter
                ? "Tambahkan perumahan, kavling, atau kontrakan lalu lengkapi daftar unitnya."
                : "Tidak ada properti yang cocok dengan kombinasi kata kunci dan filter saat ini."}
            </p>
            <div className="flex flex-wrap gap-2">
              <Link href="/perumahan/baru" className="vk-btn vk-btn--primary">
                Tambah Properti
              </Link>
              {hasActiveFilter ? (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="vk-btn"
                >
                  Reset Filter
                </button>
              ) : null}
            </div>
          </ScrollReveal>
        ) : null}

        {!loading && filtered.length > 0 ? (
          <div className="dp-catalog-grid">
            {filtered.map((project, idx) => {
              const propType = normalizePropertyType(project.propertyType);
              const isLowStock =
                project.status === "active" &&
                project.unitsAvailable > 0 &&
                project.unitsAvailable <= lowStockThreshold;

              return (
                <RevealCard
                  key={project.id}
                  staggerIndex={idx}
                  className="bento-tile bento-tile--flush dp-catalog-card vk-card"
                  spotlight
                >
                  <ProjectCoverArtwork
                    propertyType={propType}
                    housingType={project.housingType}
                    status={project.status}
                    name={project.name}
                    coverUrl={project.coverUrl}
                  />
                  <div className="dp-catalog-body">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <h2 className="bento-tile-title !text-[15px] !leading-[1.25] truncate">
                          {project.name}
                        </h2>
                        <p className="bento-muted !text-[12px] truncate mt-0.5">
                          {project.developerName
                            ? `${project.area} · ${project.developerName}`
                            : project.area}
                        </p>
                      </div>
                      <span
                        className={`bento-badge shrink-0 ${
                          project.status === "sold_out"
                            ? "bento-badge--danger"
                            : project.unitsTotal > 0 &&
                                project.unitsAvailable === 0 &&
                                (project.unitsBooked ?? 0) > 0
                              ? "bento-badge--warn"
                              : !supportsHousingType(propType)
                                ? "bento-badge--komersil"
                                : project.housingType === "subsidi"
                                  ? "bento-badge--subsidi"
                                  : "bento-badge--komersil"
                        }`}
                      >
                        {project.status === "sold_out"
                          ? getSoldOutLabel(propType)
                          : project.unitsTotal > 0 &&
                              project.unitsAvailable === 0 &&
                              (project.unitsBooked ?? 0) > 0
                            ? "Semua Dibooking"
                            : supportsHousingType(propType)
                              ? formatHousingType(project.housingType)
                              : formatPropertyType(propType)}
                      </span>
                    </div>

                    <div
                      className="flex items-center justify-between gap-2 pt-2"
                      style={{ borderTop: "1px solid var(--vk-color-border)" }}
                    >
                      <span className="bento-num text-[13.5px] truncate">
                        {formatUnitPrice(
                          project.minPrice,
                          propType,
                          project.minPriceRentPeriod,
                          true
                        )}
                      </span>
                      {project.unitsTotal === 0 ? (
                        <span className="bento-badge shrink-0">
                          Belum ada unit
                        </span>
                      ) : project.status === "sold_out" ? (
                        <span className="bento-muted !text-[12px] shrink-0">
                          0/{project.unitsTotal} unit
                        </span>
                      ) : (
                        <span
                          className={`bento-badge shrink-0 ${
                            isLowStock ? "bento-badge--warn" : "bento-badge--ok"
                          }`}
                        >
                          {isLowStock
                            ? `Menipis: ${project.unitsAvailable}`
                            : `${project.unitsAvailable} unit`}
                        </span>
                      )}
                    </div>

                    {propType === "kavling" ? (
                      <p className="bento-muted !text-[11.5px] truncate">
                        Kavling · Tanah Kavling
                      </p>
                    ) : project.buildingStatuses.length > 0 &&
                      supportsBuildingStatus(propType) ? (
                      <p className="bento-muted !text-[11.5px] truncate">
                        {propType === "kontrakan" ? "Kontrakan · " : ""}
                        {project.buildingStatuses
                          .map((s) => formatBuildingStatus(s))
                          .join(" · ")}
                      </p>
                    ) : null}

                    <div
                      className={
                        brochureFeatureEnabled
                          ? "mt-auto pt-1 grid grid-cols-4 gap-1 sm:gap-1.5"
                          : "mt-auto pt-1 grid grid-cols-3 gap-1 sm:gap-1.5"
                      }
                    >
                      <Link
                        href={`/perumahan/${project.id}`}
                        className="vk-btn vk-btn--primary dp-catalog-btn order-4 sm:order-1 w-full min-w-0 justify-center overflow-hidden !px-1 sm:!px-1.5 !text-[11px] sm:!text-[11.5px] xl:!text-[12px] whitespace-nowrap"
                      >
                        {project.status === "sold_out"
                          ? "Arsip"
                          : "Detail"}
                      </Link>
                      <Link
                        href={`/perumahan/${project.id}/unit`}
                        className="vk-btn vk-btn--accent dp-catalog-btn order-3 sm:order-2 w-full min-w-0 justify-center overflow-hidden !px-1 sm:!px-1.5 !text-[11px] sm:!text-[11.5px] xl:!text-[12px] whitespace-nowrap"
                      >
                        Unit
                      </Link>
                      <button
                        type="button"
                        onClick={() => setEditingProjectId(project.id)}
                        className="vk-btn dp-catalog-btn order-2 sm:order-3 w-full min-w-0 justify-center overflow-hidden !px-1 sm:!px-1.5 !text-[11px] sm:!text-[11.5px] xl:!text-[12px] whitespace-nowrap"
                      >
                        Ubah
                      </button>
                      {brochureFeatureEnabled ? (
                        <Link
                          href={`/perumahan/${project.id}/brosur`}
                          className="vk-btn dp-catalog-btn order-1 sm:order-4 w-full min-w-0 justify-center overflow-hidden !px-1 sm:!px-1.5 !text-[11px] sm:!text-[11.5px] xl:!text-[12px] whitespace-nowrap"
                        >
                          Brosur
                        </Link>
                      ) : null}
                    </div>
                  </div>
                </RevealCard>
              );
            })}
          </div>
        ) : null}
      </RevealSection>

      <div
        className="vk-mobile-quickbar no-print"
        role="region"
        aria-label="Aksi cepat katalog properti"
      >
        <button
          type="button"
          onClick={() => setPublicCatalogOpen(true)}
          className="vk-btn vk-btn--primary w-full justify-center !min-h-[44px] !px-3 !text-[13px]"
        >
          <ExternalLink size={15} className="shrink-0" aria-hidden="true" />
          <span>Tampilkan Publik</span>
        </button>
        <Link
          href="/perumahan/baru"
          className="vk-btn vk-btn--accent w-full justify-center !min-h-[44px] !px-3 !text-[13px]"
        >
          <Plus size={15} className="shrink-0" aria-hidden="true" />
          <span>Properti</span>
        </Link>
      </div>

      <PublicCatalogShareModal
        open={publicCatalogOpen}
        onClose={() => setPublicCatalogOpen(false)}
        projects={projects}
      />

      <EditPropertyModal
        open={Boolean(editingProjectId)}
        projectId={editingProjectId}
        onClose={() => setEditingProjectId(null)}
        onSaved={() => {
          void loadProjects(filters, { silent: true });
          void loadAreas();
        }}
      />
    </AppShell>
  );
}
