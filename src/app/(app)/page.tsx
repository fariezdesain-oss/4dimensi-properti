"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { Plus, RotateCcw, Search } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { RevealCard, RevealSection, StaggerGroup } from "@/components/motion";
import { ProjectCoverArtwork } from "@/components/perumahan/ProjectCoverArtwork";
import { UnitFormModal } from "@/components/perumahan/UnitFormModal";
import { PublicLayoutPickerModal } from "@/components/public-project/PublicLayoutPickerModal";
import { formatBuildingStatus, formatRupiah } from "@/lib/format";
import {
  DEFAULT_PUBLIC_LAYOUT_ID,
  normalizePublicLayoutId,
  type PublicProjectLayoutId,
} from "@/lib/public-project-layouts";
import { useOnlineStatus } from "@/lib/use-online-status";

export interface CatalogProjectCard {
  id: string;
  name: string;
  area: string;
  developerName: string | null;
  housingType: "subsidi" | "komersil";
  status: "active" | "sold_out";
  unitCount?: number;
  unitsAvailable: number;
  unitsTotal: number;
  minPrice: number | null;
  buildingStatuses: Array<"siap_huni" | "indent" | "siap_bangun">;
  coverUrl: string | null;
}

interface FilterState {
  q: string;
  area: string;
  housingType: "" | "subsidi" | "komersil";
  buildingStatus: "" | "siap_huni" | "indent" | "siap_bangun";
  availability: "" | "tersedia" | "terjual";
  priceMax: "" | "200000000" | "350000000" | "500000000";
}

const DEFAULT_FILTERS: FilterState = {
  q: "",
  area: "",
  housingType: "",
  buildingStatus: "",
  availability: "",
  priceMax: "",
};

function parseFiltersFromSearch(searchStr: string): FilterState {
  const sp = new URLSearchParams(searchStr);
  const ht = sp.get("housing_type");
  const bs = sp.get("building_status");
  const av = sp.get("availability");
  const pm = sp.get("price_max");
  return {
    q: sp.get("q") ?? "",
    area: sp.get("area") ?? "",
    housingType: ht === "subsidi" || ht === "komersil" ? ht : "",
    buildingStatus:
      bs === "siap_huni" || bs === "indent" || bs === "siap_bangun" ? bs : "",
    availability: av === "tersedia" || av === "terjual" ? av : "",
    priceMax:
      pm === "200000000" || pm === "350000000" || pm === "500000000" ? pm : "",
  };
}

function buildFilterSearchParams(filters: FilterState): URLSearchParams {
  const sp = new URLSearchParams();
  if (filters.q.trim()) sp.set("q", filters.q.trim());
  if (filters.area) sp.set("area", filters.area);
  if (filters.housingType) sp.set("housing_type", filters.housingType);
  if (filters.buildingStatus) sp.set("building_status", filters.buildingStatus);
  if (filters.availability) sp.set("availability", filters.availability);
  if (filters.priceMax) sp.set("price_max", filters.priceMax);
  return sp;
}

export default function BerandaPage() {
  const router = useRouter();
  const isOnline = useOnlineStatus();
  const reduced = useReducedMotion();
  const [projects, setProjects] = useState<CatalogProjectCard[]>([]);
  const [areas, setAreas] = useState<string[]>([]);
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [searchInput, setSearchInput] = useState("");
  const [hydratedFilters, setHydratedFilters] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [addUnitOpen, setAddUnitOpen] = useState(false);
  const [pickerProject, setPickerProject] =
    useState<CatalogProjectCard | null>(null);
  const [pickerSavedLayout, setPickerSavedLayout] =
    useState<PublicProjectLayoutId | null>(null);
  const [pickerHasSaved, setPickerHasSaved] = useState(false);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [pickerSubmitting, setPickerSubmitting] = useState(false);
  const [pickerError, setPickerError] = useState<string | null>(null);
  const [myLayouts, setMyLayouts] = useState<
    Record<string, { layoutId: PublicProjectLayoutId; shareId: string }>
  >({});
  const [myLatestLayout, setMyLatestLayout] =
    useState<PublicProjectLayoutId>(DEFAULT_PUBLIC_LAYOUT_ID);
  const [currentUserName, setCurrentUserName] = useState<string | null>(null);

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
      try {
        const [filtersRes, myLayoutsRes] = await Promise.all([
          fetch("/api/projects/filters", { cache: "no-store" }),
          fetch("/api/projects/my-layouts", { cache: "no-store" }),
        ]);
        if (filtersRes.ok) {
          const data = (await filtersRes.json()) as { areas?: string[] };
          if (data.areas) {
            setAreas(data.areas);
          }
        }
        if (myLayoutsRes.ok) {
          const myData = (await myLayoutsRes.json()) as {
            layoutsByProjectId?: Record<
              string,
              { layoutId: PublicProjectLayoutId; shareId: string }
            >;
            latestLayoutId?: PublicProjectLayoutId;
            currentUserName?: string | null;
          };
          if (myData.layoutsByProjectId) {
            setMyLayouts(myData.layoutsByProjectId);
          }
          if (myData.latestLayoutId) {
            setMyLatestLayout(normalizePublicLayoutId(myData.latestLayoutId));
          }
          if (myData.currentUserName !== undefined) {
            setCurrentUserName(myData.currentUserName);
          }
        }
      } catch {
        // Daftar daerah & preferensi gaya opsional saat offline
      }
    })();

    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!hydratedFilters) return;
    const timer = setTimeout(() => {
      setFilters((prev) =>
        prev.q === searchInput ? prev : { ...prev, q: searchInput }
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, hydratedFilters]);

  const loadProjects = useCallback(async (active: FilterState) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = buildFilterSearchParams(active).toString();
      const res = await fetch(`/api/projects${qs ? `?${qs}` : ""}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as {
        projects?: CatalogProjectCard[];
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.error ?? "Gagal memuat katalog perumahan.");
        return;
      }
      setProjects(data.projects ?? []);
    } catch {
      setErrorMsg(
        "Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu muat ulang."
      );
    } finally {
      setLoading(false);
    }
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

  const filtered = projects;
  const hasActiveFilter = Boolean(
    filters.q.trim() ||
      filters.area ||
      filters.housingType ||
      filters.buildingStatus ||
      filters.availability ||
      filters.priceMax
  );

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

  async function handleOpenLayoutPicker(project: CatalogProjectCard) {
    const cachedMine = myLayouts[project.id];
    setPickerProject(project);
    setPickerSavedLayout(cachedMine?.layoutId ?? myLatestLayout);
    setPickerHasSaved(Boolean(cachedMine?.shareId));
    setPickerError(null);
    setPickerLoading(true);
    try {
      const res = await fetch(`/api/projects/${project.id}/public-share`, {
        cache: "no-store",
      });
      const data = (await res.json()) as {
        share?: {
          shareId: string | null;
          layoutId?: PublicProjectLayoutId;
        };
        currentUserName?: string | null;
      };
      if (res.ok && data.share) {
        if (data.share.layoutId) {
          setPickerSavedLayout(normalizePublicLayoutId(data.share.layoutId));
        }
        setPickerHasSaved(Boolean(data.share.shareId));
        if (data.currentUserName !== undefined) {
          setCurrentUserName(data.currentUserName);
        }
      }
    } catch {
      // Abaikan kegagalan muat gaya tersimpan agar modal tetap bisa dipakai saat sinyal lemah
    } finally {
      setPickerLoading(false);
    }
  }

  async function handleConfirmLayoutPicker(layoutId: PublicProjectLayoutId) {
    if (!pickerProject) return;
    const targetProject = pickerProject;
    setPickerError(null);

    if (!isOnline) {
      setPickerProject(null);
      router.push(`/perumahan/${targetProject.id}?layout=${layoutId}`);
      return;
    }

    setPickerSubmitting(true);
    try {
      const res = await fetch(
        `/api/projects/${targetProject.id}/public-share`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ layoutId }),
        }
      );
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        setPickerError(
          errData.error ??
            "Gagal menyimpan pilihan gaya tampilan. Silakan coba lagi."
        );
        return;
      }

      const data = (await res.json().catch(() => ({}))) as {
        share?: { shareId: string | null; layoutId?: PublicProjectLayoutId };
        currentUserName?: string | null;
      };
      const savedLayout = normalizePublicLayoutId(
        data.share?.layoutId ?? layoutId
      );
      if (data.share?.shareId) {
        const savedShareId = data.share.shareId;
        setMyLayouts((prev) => ({
          ...prev,
          [targetProject.id]: { layoutId: savedLayout, shareId: savedShareId },
        }));
      }
      setMyLatestLayout(savedLayout);
      if (data.currentUserName !== undefined) {
        setCurrentUserName(data.currentUserName);
      }

      setPickerProject(null);
      router.push(`/perumahan/${targetProject.id}`);
    } catch {
      setPickerError(
        "Koneksi terputus saat menyimpan gaya pilihan. Periksa jaringan lalu coba lagi."
      );
    } finally {
      setPickerSubmitting(false);
    }
  }

  return (
    <AppShell
      title="Katalog Perumahan"
      subtitle="Katalog bersama tim sales, tersinkron ke seluruh jalur MCP"
      actions={
        <>
          <Link href="/pengaturan/mcp" className="vk-btn">
            Jalur MCP
          </Link>
          <button
            type="button"
            className="vk-btn"
            disabled={projects.length === 0}
            onClick={() => setAddUnitOpen(true)}
          >
            <Plus aria-hidden="true" />
            <span>Tambah Unit</span>
          </button>
          <Link
            href="/perumahan/baru"
            className="vk-btn vk-btn--primary hidden lg:inline-flex"
          >
            <Plus aria-hidden="true" />
            <span>Tambah Perumahan</span>
          </Link>
        </>
      }
    >
      {toastMsg ? (
        <div
          className="bento-banner bento-banner--ok mb-4"
          data-state="success"
          role="status"
        >
          <span>{toastMsg}</span>
        </div>
      ) : null}
      <StaggerGroup className="bento-grid">
        <RevealCard className="bento-tile bento-span-8" spotlight>
          <div className="bento-search">
            <Search
              size={20}
              style={{ color: "var(--vk-color-muted)" }}
              aria-hidden="true"
            />
            <label htmlFor="cari-perumahan" className="sr-only">
              Cari nama perumahan atau developer
            </label>
            <input
              id="cari-perumahan"
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari nama perumahan, daerah, atau developer..."
            />
          </div>
          <LayoutGroup id="catalog-housing-filter">
            <div
              className="bento-chips"
              role="group"
              aria-label="Filter cepat katalog"
            >
              {(
                [
                  { id: "all", label: "Semua", pressed: !hasActiveFilter },
                  {
                    id: "subsidi",
                    label: "Subsidi",
                    pressed: filters.housingType === "subsidi",
                  },
                  {
                    id: "komersil",
                    label: "Komersil",
                    pressed: filters.housingType === "komersil",
                  },
                ] as const
              ).map((chip) => {
                const showPill =
                  chip.id === "all"
                    ? !hasActiveFilter
                    : filters.housingType === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    className="bento-chip bento-chip--pill"
                    aria-pressed={chip.pressed}
                    onClick={() => {
                      if (chip.id === "all") {
                        handleResetFilters();
                      } else {
                        setFilters((f) => ({
                          ...f,
                          housingType: f.housingType === chip.id ? "" : chip.id,
                        }));
                      }
                    }}
                  >
                    {showPill ? (
                      <motion.span
                        layoutId="catalog-housing-pill"
                        className="bento-chip-pill"
                        transition={
                          reduced
                            ? { duration: 0 }
                            : { type: "spring", stiffness: 460, damping: 34 }
                        }
                        aria-hidden="true"
                      />
                    ) : null}
                    <span className="bento-chip-label">{chip.label}</span>
                  </button>
                );
              })}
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
              aria-pressed={filters.buildingStatus === "indent"}
              onClick={() =>
                setFilters((f) => ({
                  ...f,
                  buildingStatus: f.buildingStatus === "indent" ? "" : "indent",
                }))
              }
            >
              Indent
            </button>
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
              aria-pressed={filters.availability === "terjual"}
              onClick={() =>
                setFilters((f) => ({
                  ...f,
                  availability: f.availability === "terjual" ? "" : "terjual",
                }))
              }
            >
              Habis Terjual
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
          </LayoutGroup>
        </RevealCard>

        <RevealCard className="bento-tile bento-tile--ink bento-span-4" spotlight>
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
                {activeProjectsCount}
              </p>
              <p className="bento-muted" style={{ fontSize: "13px" }}>
                Perumahan aktif
              </p>
            </div>
            <div>
              <p className="bento-kpi" style={{ color: "#FFFFFF" }}>
                {totalAvailableUnits}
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
          <section
            className="bento-tile bento-span-12"
            data-state="loading"
            role="status"
          >
            <h2 className="bento-tile-title">Sinkronisasi Katalog</h2>
            <p className="bento-muted">
              Memuat daftar perumahan terbaru dan sisa unit dari database tim...
            </p>
          </section>
        ) : null}

        {errorMsg ? (
          <section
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
          </section>
        ) : null}

        {!loading && !errorMsg && filtered.length === 0 ? (
          <section
            className="bento-tile bento-tile--soft bento-span-12"
            data-state="empty"
          >
            <h2 className="bento-tile-title">
              {!hasActiveFilter
                ? "Belum Ada Data Perumahan"
                : "Filter Tidak Menemukan Hasil"}
            </h2>
            <p className="bento-muted">
              {!hasActiveFilter
                ? "Tambahkan perumahan langsung dari HP lalu lengkapi daftar unit perumnya."
                : "Tidak ada perumahan yang cocok dengan kombinasi kata kunci dan filter saat ini."}
            </p>
            <div className="flex flex-wrap gap-2">
              <Link href="/perumahan/baru" className="vk-btn vk-btn--primary">
                Tambah Perumahan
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
          </section>
        ) : null}

        {!loading && filtered.length > 0 ? (
          <div className="dp-catalog-grid">
            {filtered.map((project) => {
              const isLowStock =
                project.status === "active" &&
                project.unitsAvailable > 0 &&
                project.unitsAvailable <= 3;

              return (
                <RevealCard
                  key={project.id}
                  className="bento-tile bento-tile--flush dp-catalog-card vk-card"
                  spotlight
                >
                  <ProjectCoverArtwork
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
                            : project.housingType === "subsidi"
                              ? "bento-badge--subsidi"
                              : "bento-badge--komersil"
                        }`}
                      >
                        {project.status === "sold_out"
                          ? "Habis Terjual"
                          : project.housingType === "subsidi"
                            ? "Subsidi"
                            : "Komersil"}
                      </span>
                    </div>

                    <div
                      className="flex items-center justify-between gap-2 pt-2"
                      style={{ borderTop: "1px solid var(--vk-color-border)" }}
                    >
                      <span className="bento-num text-[13.5px] truncate">
                        {formatRupiah(project.minPrice)}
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

                    {project.buildingStatuses.length > 0 ? (
                      <p className="bento-muted !text-[11.5px] truncate">
                        {project.buildingStatuses
                          .map((s) => formatBuildingStatus(s))
                          .join(" · ")}
                      </p>
                    ) : null}

                    <div className="mt-auto pt-1 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleOpenLayoutPicker(project)}
                        className="vk-btn vk-btn--primary dp-catalog-btn flex-1"
                      >
                        {project.status === "sold_out"
                          ? "Arsip Unit"
                          : "Detail"}
                      </button>
                      <Link
                        href={`/perumahan/${project.id}/unit`}
                        className="vk-btn dp-catalog-btn"
                      >
                        Unit
                      </Link>
                      <Link
                        href={`/perumahan/${project.id}/brosur`}
                        className="vk-btn dp-catalog-btn"
                      >
                        Brosur
                      </Link>
                    </div>
                  </div>
                </RevealCard>
              );
            })}
          </div>
        ) : null}
      </RevealSection>

      <Link
        href="/perumahan/baru"
        className="vk-btn vk-btn--primary vk-btn--lg fixed bottom-[76px] right-4 z-25 shadow-lg lg:hidden"
        aria-label="Tambah Perumahan Baru"
      >
        <Plus aria-hidden="true" />
        <span>Perumahan</span>
      </Link>

      <UnitFormModal
        open={addUnitOpen}
        onClose={() => setAddUnitOpen(false)}
        mode="create"
        projects={projects.map((p) => ({
          id: p.id,
          name: p.name,
          area: p.area,
        }))}
        onSaved={({ projectId }) => {
          const projName =
            projects.find((p) => p.id === projectId)?.name ?? "perumahan";
          setToastMsg(`Unit baru berhasil ditambahkan ke ${projName}.`);
          void loadProjects(filters);
        }}
      />

      <PublicLayoutPickerModal
        open={Boolean(pickerProject)}
        onClose={() => {
          setPickerProject(null);
          setPickerError(null);
        }}
        projectName={pickerProject?.name ?? ""}
        projectArea={pickerProject?.area}
        accountName={currentUserName}
        hasSavedForProject={pickerHasSaved}
        initialLayoutId={pickerSavedLayout ?? myLatestLayout}
        savedLayoutId={pickerSavedLayout}
        loadingDraft={pickerLoading}
        submitting={pickerSubmitting}
        errorMsg={pickerError}
        confirmLabelPrefix="Buka Detail"
        onConfirm={(chosenLayout) => void handleConfirmLayoutPicker(chosenLayout)}
      />
    </AppShell>
  );
}
