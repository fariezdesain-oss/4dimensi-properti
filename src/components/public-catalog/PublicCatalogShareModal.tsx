"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  MessageCircle,
  Search,
} from "lucide-react";
import { PublicCatalogWireframe } from "@/components/public-catalog/PublicCatalogWireframe";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import { formatHousingType, type HousingType } from "@/lib/format";
import {
  buildWhatsappCatalogUrl,
  DEFAULT_PUBLIC_CATALOG_LAYOUT_ID,
  getPublicCatalogShareUrl,
  normalizePublicCatalogLayoutId,
  PUBLIC_CATALOG_LAYOUTS,
  type PublicCatalogLayoutId,
} from "@/lib/public-catalog-layouts";
import {
  OFFLINE_MUTATION_MESSAGE,
  useOnlineStatus,
} from "@/lib/use-online-status";

export interface CatalogModalProjectOption {
  id: string;
  name: string;
  area: string;
  housingType: HousingType;
  status: "active" | "sold_out";
  unitsAvailable: number;
  unitsTotal: number;
  coverUrl: string | null;
}

interface PublicCatalogShareModalProps {
  open: boolean;
  onClose: () => void;
  projects: CatalogModalProjectOption[];
}

interface ShareApiPayload {
  share?: {
    catalogId: string | null;
    layoutId: PublicCatalogLayoutId;
    selectedProjectIds: string[];
    title: string | null;
    subtitle: string | null;
    salesName: string | null;
    whatsappNumber: string | null;
  };
  currentUserName?: string | null;
  error?: string;
}

export function PublicCatalogShareModal({
  open,
  onClose,
  projects,
}: PublicCatalogShareModalProps) {
  const isOnline = useOnlineStatus();

  const [loadingDraft, setLoadingDraft] = useState(false);
  const [allProjects, setAllProjects] = useState<CatalogModalProjectOption[]>(
    []
  );
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [catalogId, setCatalogId] = useState<string | null>(null);
  const [layoutId, setLayoutId] = useState<PublicCatalogLayoutId>(
    DEFAULT_PUBLIC_CATALOG_LAYOUT_ID
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [salesName, setSalesName] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    const timer = window.setTimeout(() => {
      setErrorMsg(null);
      setStatusMsg(null);
      setLoadingDraft(true);
      setLoadingProjects(true);

      void (async () => {
        try {
          const [draftRes, projectsRes] = await Promise.all([
            fetch("/api/catalog/public-share", { cache: "no-store" }),
            fetch("/api/projects", { cache: "no-store" }),
          ]);

          if (!cancelled && projectsRes.ok) {
            const pData = (await projectsRes.json()) as {
              projects?: CatalogModalProjectOption[];
            };
            if (Array.isArray(pData.projects)) {
              setAllProjects(pData.projects);
            } else {
              setAllProjects(projects);
            }
          } else if (!cancelled) {
            setAllProjects(projects);
          }

          if (!cancelled && draftRes.ok) {
            const data = (await draftRes.json()) as ShareApiPayload;
            if (data.share) {
              setCatalogId(data.share.catalogId);
              setLayoutId(normalizePublicCatalogLayoutId(data.share.layoutId));
              setSelectedIds(data.share.selectedProjectIds ?? []);
              setTitle(data.share.title ?? "");
              setSubtitle(data.share.subtitle ?? "");
              setSalesName(
                data.share.salesName ?? data.currentUserName ?? ""
              );
              setWhatsappNumber(data.share.whatsappNumber ?? "");
            }
          } else if (!cancelled) {
            const errData = (await draftRes.json().catch(() => ({}))) as {
              error?: string;
            };
            setErrorMsg(
              errData.error ?? "Gagal memuat pengaturan katalog publik."
            );
          }
        } catch {
          if (!cancelled) {
            setAllProjects(projects);
            setErrorMsg(
              "Tidak dapat terhubung ke server. Periksa koneksi internet Anda."
            );
          }
        } finally {
          if (!cancelled) {
            setLoadingDraft(false);
            setLoadingProjects(false);
          }
        }
      })();
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, projects]);

  const projectOptions = allProjects.length > 0 ? allProjects : projects;

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return projectOptions;
    return projectOptions.filter(
      (p) =>
        p.name.toLowerCase().includes(q) || p.area.toLowerCase().includes(q)
    );
  }, [projectOptions, searchQuery]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const validSelectedCount = useMemo(
    () => projectOptions.filter((p) => selectedSet.has(p.id)).length,
    [projectOptions, selectedSet]
  );

  function toggleProject(id: string) {
    setErrorMsg(null);
    setStatusMsg(null);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function handleSelectAllActive() {
    setErrorMsg(null);
    setStatusMsg(null);
    const activeIds = projectOptions
      .filter((p) => p.status === "active")
      .map((p) => p.id);
    setSelectedIds(activeIds);
  }

  function handleClearSelection() {
    setErrorMsg(null);
    setStatusMsg(null);
    setSelectedIds([]);
  }

  async function saveCatalog(openAfterSave: boolean) {
    setErrorMsg(null);
    setStatusMsg(null);

    if (!isOnline) {
      setErrorMsg(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    if (validSelectedCount === 0) {
      setErrorMsg(
        "Pilih minimal 1 perumahan terlebih dahulu sebelum menampilkan katalog ke publik."
      );
      return;
    }

    setSaving(true);
    try {
      const validIdSet = new Set(projectOptions.map((p) => p.id));
      const cleanIds = selectedIds.filter((id) => validIdSet.has(id));

      const res = await fetch("/api/catalog/public-share", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          layoutId,
          selectedProjectIds: cleanIds,
          title: title.trim() || null,
          subtitle: subtitle.trim() || null,
          salesName: salesName.trim() || null,
          whatsappNumber: whatsappNumber.trim() || null,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as ShareApiPayload;
      if (!res.ok || !data.share?.catalogId) {
        setErrorMsg(
          data.error ?? "Gagal menyimpan pengaturan tampilan publik katalog."
        );
        return;
      }

      const savedId = data.share.catalogId;
      setCatalogId(savedId);
      setLayoutId(normalizePublicCatalogLayoutId(data.share.layoutId));
      setSelectedIds(data.share.selectedProjectIds);
      setStatusMsg(
        `Tampilan publik katalog disimpan (${data.share.selectedProjectIds.length} perumahan).`
      );

      if (openAfterSave) {
        window.open(`/katalog/${savedId}`, "_blank", "noopener,noreferrer");
      }
    } catch {
      setErrorMsg(
        "Koneksi terputus saat menyimpan katalog publik. Coba lagi saat online."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleCopyUrl() {
    if (!catalogId) return;
    const url = getPublicCatalogShareUrl(catalogId);
    try {
      await navigator.clipboard.writeText(url);
      setStatusMsg("Tautan katalog publik disalin ke papan klip.");
    } catch {
      setStatusMsg("Salin tautan secara manual dari kotak tautan di atas.");
    }
  }

  const shareUrl = catalogId ? getPublicCatalogShareUrl(catalogId) : "";
  const waShareHref = catalogId
    ? `https://wa.me/?text=${encodeURIComponent(
        `Lihat ${title.trim() || "Katalog Perumahan"} terbaru kami:\n${shareUrl}`
      )}`
    : null;

  const ownerWaPreview = buildWhatsappCatalogUrl({
    whatsappNumber,
    message: "Halo, saya tertarik dengan katalog perumahan ini.",
  });

  return (
    <AccessibleModal
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title="Tampilan Publik Katalog Perumahan"
      maxWidth="780px"
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="vk-btn vk-btn--lg"
          >
            Tutup
          </button>
          <button
            type="button"
            disabled={saving || loadingDraft}
            onClick={() => void saveCatalog(false)}
            className="vk-btn vk-btn--lg"
          >
            {saving ? "Menyimpan..." : "Simpan Pengaturan"}
          </button>
          <button
            type="button"
            disabled={saving || loadingDraft}
            onClick={() => void saveCatalog(true)}
            className="vk-btn vk-btn--primary vk-btn--lg"
          >
            <ExternalLink size={16} aria-hidden="true" />
            <span>{saving ? "Menyimpan..." : "Simpan & Buka Katalog"}</span>
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        {/* Langkah 1: Pemilihan Wajib Perumahan */}
        <section className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3
                className="font-semibold text-[14.5px]"
                style={{ color: "var(--vk-color-text)", margin: 0 }}
              >
                1. Pilih Perumahan yang Ditampilkan (Wajib)
              </h3>
              <p className="bento-hint !text-[12px]" style={{ margin: 0 }}>
                Tautan publik hanya menampilkan perumahan yang Anda centang.
                Setiap kartu otomatis terhubung ke Detail dan Brosur akun Anda.
              </p>
            </div>
            <span
              className={`bento-badge shrink-0 ${
                validSelectedCount > 0 ? "bento-badge--ok" : "bento-badge--warn"
              }`}
            >
              {validSelectedCount} dari {projectOptions.length} dipilih
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
                style={{ color: "var(--vk-color-muted)" }}
                aria-hidden="true"
              />
              <label htmlFor="catalog-share-search" className="sr-only">
                Cari perumahan
              </label>
              <input
                id="catalog-share-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama perumahan atau daerah..."
                className="bento-input w-full !pl-9"
              />
            </div>
            <button
              type="button"
              onClick={handleSelectAllActive}
              className="vk-btn !min-h-[40px] !px-3 !text-[12.5px]"
            >
              Pilih Semua Aktif
            </button>
            <button
              type="button"
              onClick={handleClearSelection}
              className="vk-btn !min-h-[40px] !px-3 !text-[12.5px]"
            >
              Bersihkan
            </button>
          </div>

          <div
            className="max-h-[240px] overflow-y-auto rounded-xl border p-1.5 flex flex-col gap-1"
            style={{
              borderColor: "var(--vk-color-border)",
              backgroundColor: "var(--vk-color-surface-alt)",
            }}
          >
            {loadingProjects && projectOptions.length === 0 ? (
              <p
                className="p-4 text-center bento-muted !text-[13px]"
                role="status"
              >
                Memuat daftar perumahan...
              </p>
            ) : filteredProjects.length === 0 ? (
              <p className="p-4 text-center bento-muted !text-[13px]">
                Tidak ada perumahan yang cocok dengan kata kunci.
              </p>
            ) : (
              filteredProjects.map((project) => {
                const checked = selectedSet.has(project.id);
                return (
                  <label
                    key={project.id}
                    className="flex min-h-[52px] items-center gap-3 rounded-lg border px-2.5 py-1.5 cursor-pointer transition-colors"
                    style={{
                      borderColor: checked
                        ? "var(--vk-color-primary)"
                        : "transparent",
                      backgroundColor: checked
                        ? "var(--vk-color-primary-soft)"
                        : "var(--vk-color-surface)",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleProject(project.id)}
                      className="h-5 w-5 shrink-0 accent-[#0F5132] cursor-pointer"
                    />
                    <div
                      className="h-10 w-14 shrink-0 overflow-hidden rounded-md border"
                      style={{
                        borderColor: "var(--vk-color-border)",
                        backgroundColor: "var(--vk-color-surface-alt)",
                      }}
                    >
                      {project.coverUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={project.coverUrl}
                          alt=""
                          width={56}
                          height={40}
                          className="h-full w-full object-cover"
                        />
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p
                        className="truncate font-semibold text-[13.5px]"
                        style={{ color: "var(--vk-color-text)", margin: 0 }}
                      >
                        {project.name}
                      </p>
                      <p
                        className="truncate bento-hint !text-[11.5px]"
                        style={{ margin: 0 }}
                      >
                        {project.area} · {formatHousingType(project.housingType)}
                      </p>
                    </div>
                    <span
                      className={`bento-badge shrink-0 !text-[11px] ${
                        project.status === "sold_out"
                          ? "bento-badge--danger"
                          : "bento-badge--ok"
                      }`}
                    >
                      {project.status === "sold_out"
                        ? "Habis"
                        : `${project.unitsAvailable} unit`}
                    </span>
                  </label>
                );
              })
            )}
          </div>
        </section>

        {/* Langkah 2: Pilih 6 Gaya Katalog */}
        <section className="flex flex-col gap-2.5">
          <div>
            <h3
              className="font-semibold text-[14.5px]"
              style={{ color: "var(--vk-color-text)", margin: 0 }}
            >
              2. Pilih Gaya Katalog Publik (6 Pilihan Elegan)
            </h3>
            <p className="bento-hint !text-[12px]" style={{ margin: 0 }}>
              Khusus akun Anda, tidak memengaruhi pengaturan akun sales lain.
            </p>
          </div>

          <div
            className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3"
            role="radiogroup"
            aria-label="Pilihan 6 gaya katalog publik"
          >
            {PUBLIC_CATALOG_LAYOUTS.map((layout) => {
              const active = layoutId === layout.id;
              return (
                <button
                  key={layout.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setLayoutId(layout.id)}
                  className="flex flex-col gap-2 rounded-xl border p-2.5 text-left transition cursor-pointer"
                  style={{
                    borderColor: active
                      ? "var(--vk-color-primary)"
                      : "var(--vk-color-border)",
                    backgroundColor: active
                      ? "var(--vk-color-primary-soft)"
                      : "var(--vk-color-surface)",
                    boxShadow: active
                      ? "0 0 0 1px var(--vk-color-primary)"
                      : "none",
                  }}
                >
                  <PublicCatalogWireframe layoutId={layout.id} />
                  <div className="flex items-center justify-between gap-1">
                    <span className="bento-badge !min-h-[20px] !px-1.5 !py-0 !text-[10.5px]">
                      Gaya {layout.code}
                    </span>
                    {active ? (
                      <span
                        className="inline-flex items-center gap-0.5 text-[11px] font-semibold"
                        style={{ color: "var(--vk-color-primary-text)" }}
                      >
                        <Check size={12} aria-hidden="true" />
                        <span>Dipilih</span>
                      </span>
                    ) : null}
                  </div>
                  <div>
                    <p
                      className="font-semibold text-[12.5px] leading-tight"
                      style={{ color: "var(--vk-color-text)", margin: 0 }}
                    >
                      {layout.name}
                    </p>
                    <p
                      className="bento-hint !text-[11px] !leading-snug mt-0.5"
                      style={{ margin: 0 }}
                    >
                      {layout.tagline}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Langkah 3: Identitas & Kontak Sales */}
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="bento-field">
            <label className="bento-label" htmlFor="catalog-title">
              Judul Katalog (Opsional)
            </label>
            <input
              id="catalog-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Katalog Perumahan Pilihan"
              maxLength={120}
              className="bento-input"
            />
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="catalog-subtitle">
              Sambutan Singkat (Opsional)
            </label>
            <input
              id="catalog-subtitle"
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Daftar hunian aktif siap survei dan konsultasi KPR"
              maxLength={240}
              className="bento-input"
            />
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="catalog-sales-name">
              Nama Sales
            </label>
            <input
              id="catalog-sales-name"
              type="text"
              value={salesName}
              onChange={(e) => setSalesName(e.target.value)}
              placeholder="Nama Anda"
              maxLength={120}
              className="bento-input"
            />
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="catalog-wa">
              Nomor WhatsApp Sales
            </label>
            <input
              id="catalog-wa"
              type="tel"
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              placeholder="0812xxxxxxxx"
              maxLength={40}
              className="bento-input"
            />
            {ownerWaPreview ? (
              <span className="bento-hint !text-[11px]" style={{ margin: 0 }}>
                Tombol WhatsApp di halaman katalog langsung terhubung ke nomor
                ini.
              </span>
            ) : null}
          </div>
        </section>

        {catalogId ? (
          <div
            className="rounded-xl border p-3 flex flex-col gap-2"
            style={{
              borderColor: "var(--vk-color-border)",
              backgroundColor: "var(--vk-color-surface-alt)",
            }}
          >
            <span className="bento-label">Tautan Katalog Publik Anda</span>
            <code className="block rounded-lg border border-black/10 bg-white/80 dark:bg-black/30 px-2.5 py-2 text-[12px] break-all">
              {shareUrl}
            </code>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleCopyUrl()}
                className="vk-btn !min-h-[38px] !px-3 !text-[13px]"
              >
                <Copy size={14} aria-hidden="true" />
                <span>Salin Tautan</span>
              </button>
              {waShareHref ? (
                <a
                  href={waShareHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="vk-btn !min-h-[38px] !px-3 !text-[13px]"
                >
                  <MessageCircle size={14} aria-hidden="true" />
                  <span>Kirim via WhatsApp</span>
                </a>
              ) : null}
            </div>
          </div>
        ) : null}

        {errorMsg ? (
          <div className="bento-banner bento-banner--err" role="alert">
            <span>{errorMsg}</span>
          </div>
        ) : null}

        {statusMsg ? (
          <div className="bento-banner bento-banner--ok" role="status">
            <span>{statusMsg}</span>
          </div>
        ) : null}
      </div>
    </AccessibleModal>
  );
}
