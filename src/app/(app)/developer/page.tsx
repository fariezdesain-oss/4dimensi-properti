"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { usePageLoading } from "@/components/loading/GlobalLoadingProvider";
import { CountUpNumber, RevealCard, RevealSection } from "@/components/motion";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import {
  canDeleteDeveloper,
  filterAndSortDevelopers,
  hasCompleteDeveloperContact,
  summarizeDevelopers,
  type DeveloperFilterKey,
  type DeveloperItem,
  type DeveloperProjectSummary,
  type DeveloperSortKey,
} from "@/lib/developers-view";
import { formatDateTimeId } from "@/lib/format";
import {
  formatPropertyType,
  normalizePropertyType,
  supportsHousingType,
} from "@/lib/property-type";
import { OFFLINE_MUTATION_MESSAGE, useOnlineStatus } from "@/lib/use-online-status";
import {
  emitRealtimeDataUpdate,
  useRealtimeSync,
} from "@/lib/use-realtime-sync";
import { developerSchema } from "@/lib/validators";

export type { DeveloperItem };

interface ActionFeedback {
  type: "success" | "error";
  message: string;
}

const FILTER_CHIPS: Array<{ value: DeveloperFilterKey; label: string }> = [
  { value: "all", label: "Semua" },
  { value: "with_projects", label: "Punya Properti" },
  { value: "without_projects", label: "Belum Ada Properti" },
  { value: "contact_complete", label: "Kontak Lengkap" },
  { value: "contact_incomplete", label: "Perlu Lengkapi Kontak" },
];

const SORT_OPTIONS: Array<{ value: DeveloperSortKey; label: string }> = [
  { value: "name_asc", label: "Nama (A–Z)" },
  { value: "projects_desc", label: "Properti Terbanyak" },
  { value: "units_desc", label: "Unit Tersedia Terbanyak" },
  { value: "updated_desc", label: "Terbaru Diperbarui" },
];

function getHousingTypeBadge(housingType: DeveloperProjectSummary["housingType"]) {
  if (housingType === "subsidi") {
    return { label: "Subsidi", className: "bento-badge bento-badge--subsidi" };
  }
  if (housingType === "komersil") {
    return { label: "Komersil", className: "bento-badge bento-badge--komersil" };
  }
  return { label: "Campuran", className: "bento-badge bento-badge--warn" };
}

function LinkedProjectList({
  projects,
  maxVisible,
  emptyText,
}: {
  projects: DeveloperProjectSummary[];
  maxVisible?: number;
  emptyText: string;
}) {
  if (projects.length === 0) {
    return (
      <div
        className="rounded-xl border border-dashed px-3.5 py-3 text-[13px]"
        style={{
          borderColor: "var(--vk-color-border)",
          color: "var(--vk-color-muted)",
        }}
      >
        {emptyText}
      </div>
    );
  }

  const visible =
    typeof maxVisible === "number" ? projects.slice(0, maxVisible) : projects;
  const remaining = projects.length - visible.length;

  return (
    <div className="flex min-w-0 flex-col gap-2">
      {visible.map((proj) => {
        const propType = normalizePropertyType(proj.propertyType);
        const typeBadge = supportsHousingType(propType)
          ? getHousingTypeBadge(proj.housingType)
          : {
              label: formatPropertyType(propType),
              className: "bento-badge bento-badge--komersil",
            };
        const allBooked =
          proj.unitsTotal > 0 &&
          proj.unitsAvailable === 0 &&
          (proj.unitsBooked ?? 0) > 0;
        const stockLabel =
          allBooked
            ? "Semua Dibooking"
            : proj.status === "sold_out" ||
                (proj.unitsTotal > 0 && proj.unitsAvailable === 0)
              ? "Habis"
              : proj.unitsTotal === 0
                ? "Belum ada unit"
                : `${proj.unitsAvailable} unit tersedia`;
        const stockClass =
          allBooked
            ? "bento-badge bento-badge--warn"
            : proj.unitsAvailable > 0 && proj.status !== "sold_out"
              ? "bento-badge bento-badge--ok"
              : "bento-badge bento-badge--danger";

        return (
          <Link
            key={proj.id}
            href={`/perumahan/${proj.id}`}
            className="flex w-full min-w-0 max-w-full flex-col items-stretch gap-2 overflow-hidden rounded-xl border px-3 py-2.5 transition-colors hover:border-[var(--vk-color-primary)] sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-3.5"
            style={{
              borderColor: "var(--vk-color-border)",
              background: "var(--vk-color-surface-alt)",
            }}
          >
            <div className="flex min-w-0 items-start gap-2.5 sm:flex-1 sm:items-center">
              <Building2
                size={16}
                className="mt-0.5 shrink-0 sm:mt-0"
                style={{ color: "var(--vk-color-primary)" }}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p
                  className="line-clamp-2 break-words text-[13.5px] font-semibold leading-snug sm:line-clamp-none sm:truncate sm:text-[14px]"
                  style={{ color: "var(--vk-color-text)" }}
                >
                  {proj.name}
                </p>
                <p
                  className="truncate text-[12px]"
                  style={{ color: "var(--vk-color-muted)" }}
                >
                  {proj.area}
                </p>
              </div>
            </div>
            <div className="flex max-w-full flex-wrap items-center gap-1.5 pl-[26px] sm:shrink-0 sm:pl-0">
              <span className={typeBadge.className}>{typeBadge.label}</span>
              <span className={stockClass}>{stockLabel}</span>
            </div>
          </Link>
        );
      })}
      {remaining > 0 ? (
        <p
          className="px-1 text-[12px] font-medium"
          style={{ color: "var(--vk-color-muted)" }}
        >
          +{remaining} perumahan lainnya terhubung dengan developer ini
        </p>
      ) : null}
    </div>
  );
}

export default function DeveloperPage() {
  const isOnline = useOnlineStatus();
  const [developers, setDevelopers] = useState<DeveloperItem[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<DeveloperFilterKey>("all");
  const [sort, setSort] = useState<DeveloperSortKey>("name_asc");
  const [loading, setLoading] = useState(true);
  usePageLoading(loading, "Memuat daftar developer...");
  const [saving, setSaving] = useState(false);
  const [loadErrorMsg, setLoadErrorMsg] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<ActionFeedback | null>(
    null
  );

  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<DeveloperItem | null>(null);
  const [deleting, setDeleting] = useState<DeveloperItem | null>(null);

  const [formName, setFormName] = useState("");
  const [formContact, setFormContact] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const devAbortRef = useRef<AbortController | null>(null);
  const devSeqRef = useRef(0);

  const loadDevelopers = useCallback(async (options?: { silent?: boolean }) => {
    const silent = options?.silent ?? false;
    devAbortRef.current?.abort();
    const controller = new AbortController();
    devAbortRef.current = controller;
    const seq = ++devSeqRef.current;

    if (!silent) {
      setLoading(true);
      setLoadErrorMsg(null);
    }
    try {
      const res = await fetch("/api/developers", {
        cache: "no-store",
        signal: controller.signal,
      });
      if (seq !== devSeqRef.current) return;
      const data = (await res.json()) as {
        developers?: Array<Partial<DeveloperItem> & { id: string; name: string }>;
        error?: string;
      };
      if (seq !== devSeqRef.current) return;
      if (!res.ok) {
        if (!silent) {
          setLoadErrorMsg(
            data.error ?? "Gagal memuat daftar developer dari server."
          );
        }
        return;
      }
      setDevelopers(
        (data.developers ?? []).map((dev) => ({
          id: dev.id,
          name: dev.name,
          contactName: dev.contactName ?? null,
          phone: dev.phone ?? null,
          notes: dev.notes ?? null,
          updatedAt: dev.updatedAt,
          projectCount: dev.projectCount ?? dev.projects?.length ?? 0,
          totalUnitsAvailable: dev.totalUnitsAvailable ?? 0,
          totalUnits: dev.totalUnits ?? 0,
          projects: dev.projects ?? [],
        }))
      );
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") return;
      if (seq !== devSeqRef.current) return;
      if (!silent) {
        setLoadErrorMsg(
          "Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba muat ulang."
        );
      }
    } finally {
      if (!silent && seq === devSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadDevelopers();
    }, 0);
    return () => {
      window.clearTimeout(timer);
      devAbortRef.current?.abort();
    };
  }, [loadDevelopers]);

  useRealtimeSync(
    () => loadDevelopers({ silent: true }),
    { intervalMs: 20_000 }
  );

  const summary = useMemo(() => summarizeDevelopers(developers), [developers]);

  const filteredDevelopers = useMemo(
    () => filterAndSortDevelopers(developers, { query, filter, sort }),
    [developers, query, filter, sort]
  );

  const hasActiveFilter = query.trim().length > 0 || filter !== "all";
  const isSingleResult = filteredDevelopers.length === 1;

  function openAddModal() {
    setFormName("");
    setFormContact("");
    setFormPhone("");
    setFormNotes("");
    setFormError(null);
    setAddOpen(true);
  }

  function openEditModal(dev: DeveloperItem) {
    setFormName(dev.name);
    setFormContact(dev.contactName ?? "");
    setFormPhone(dev.phone ?? "");
    setFormNotes(dev.notes ?? "");
    setFormError(null);
    setEditing(dev);
  }

  function resetFilters() {
    setQuery("");
    setFilter("all");
  }

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    if (!isOnline) {
      setFormError(OFFLINE_MUTATION_MESSAGE);
      return;
    }
    const parsed = developerSchema.safeParse({
      name: formName,
      contactName: formContact,
      phone: formPhone,
      notes: formNotes,
    });
    if (!parsed.success) {
      setFormError(
        parsed.error.issues[0]?.message ?? "Periksa kembali data developer."
      );
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/developers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const data = (await res.json()) as {
        developer?: DeveloperItem;
        error?: string;
      };
      if (!res.ok || !data.developer) {
        setFormError(data.error ?? "Gagal menyimpan developer baru.");
        return;
      }

      setAddOpen(false);
      setActionFeedback({
        type: "success",
        message:
          "Data developer tersimpan dan langsung tersedia di dropdown form perumahan.",
      });
      emitRealtimeDataUpdate();
      await loadDevelopers({ silent: true });
    } catch {
      setFormError(
        "Koneksi terputus saat menyimpan. Input Anda tetap aman, silakan coba lagi."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdate(event: FormEvent) {
    event.preventDefault();
    if (!editing) return;
    setFormError(null);
    if (!isOnline) {
      setFormError(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    const parsed = developerSchema.safeParse({
      name: formName,
      contactName: formContact,
      phone: formPhone,
      notes: formNotes,
    });
    if (!parsed.success) {
      setFormError(
        parsed.error.issues[0]?.message ?? "Periksa kembali data developer."
      );
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/developers/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFormError(data.error ?? "Gagal memperbarui developer.");
        return;
      }

      const updatedName = parsed.data.name;
      setEditing(null);
      setActionFeedback({
        type: "success",
        message: `Perubahan data ${updatedName} tersimpan.`,
      });
      emitRealtimeDataUpdate();
      await loadDevelopers({ silent: true });
    } catch {
      setFormError(
        "Koneksi terputus saat menyimpan perubahan. Input Anda tetap aman, silakan coba lagi."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteConfirm() {
    if (!deleting || !canDeleteDeveloper(deleting)) return;
    if (!isOnline) {
      setActionFeedback({ type: "error", message: OFFLINE_MUTATION_MESSAGE });
      setDeleting(null);
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/developers/${deleting.id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setActionFeedback({
          type: "error",
          message: data.error ?? "Gagal menghapus developer.",
        });
        setDeleting(null);
        return;
      }

      const deletedName = deleting.name;
      setDeleting(null);
      setActionFeedback({
        type: "success",
        message: `Developer ${deletedName} telah dihapus permanen.`,
      });
      emitRealtimeDataUpdate();
      await loadDevelopers({ silent: true });
    } catch {
      setActionFeedback({
        type: "error",
        message:
          "Koneksi terputus saat menghapus developer. Silakan coba lagi.",
      });
      setDeleting(null);
    } finally {
      setSaving(false);
    }
  }

  function renderActionButtons(dev: DeveloperItem) {
    return (
      <div className="mt-auto grid min-w-0 grid-cols-2 gap-2 pt-2 sm:grid-cols-3">
        <Link
          href={`/perumahan/baru?developerId=${dev.id}`}
          className="vk-btn vk-btn--primary col-span-2 w-full min-w-0 justify-center !px-2.5 !text-[13px] max-lg:!min-h-[42px] sm:col-span-1"
        >
          <Plus size={15} className="shrink-0" aria-hidden="true" />
          <span className="truncate">Properti</span>
        </Link>
        <button
          type="button"
          onClick={() => openEditModal(dev)}
          className="vk-btn w-full min-w-0 justify-center !px-2.5 !text-[13px] max-lg:!min-h-[42px]"
        >
          <Pencil size={14} className="shrink-0" aria-hidden="true" />
          <span className="truncate">Ubah</span>
        </button>
        <button
          type="button"
          onClick={() => setDeleting(dev)}
          className="vk-btn vk-btn--danger w-full min-w-0 justify-center !px-2.5 !text-[13px] max-lg:!min-h-[42px]"
        >
          <Trash2 size={14} className="shrink-0" aria-hidden="true" />
          <span className="truncate">Hapus</span>
        </button>
      </div>
    );
  }

  const deletingBlocked = Boolean(deleting && !canDeleteDeveloper(deleting));

  return (
    <AppShell
      title="Daftar Developer"
      subtitle="Kelola pengembang rekanan agar cepat dipilih saat menambah properti baru"
      hasMobileFab
      actions={
        <button
          type="button"
          onClick={openAddModal}
          className="vk-btn vk-btn--accent hidden lg:inline-flex"
        >
          <Plus aria-hidden="true" />
          <span>Tambah Developer</span>
        </button>
      }
    >
      <div className="bento-grid">
        <RevealCard
          className="bento-tile bento-span-8 order-2 flex min-w-0 flex-col gap-3 sm:order-none"
          spotlight
        >
          <div className="bento-search">
            <Search
              size={20}
              style={{ color: "var(--vk-color-muted)" }}
              aria-hidden="true"
            />
            <label htmlFor="cari-dev" className="sr-only">
              Cari nama developer, kontak PIC, nomor telepon, atau perumahan
            </label>
            <input
              id="cari-dev"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama developer, kontak PIC, nomor telepon, atau perumahan..."
            />
          </div>

          <div
            className="bento-chips"
            role="group"
            aria-label="Filter daftar developer"
          >
            {FILTER_CHIPS.map((chip) => (
              <button
                key={chip.value}
                type="button"
                className="bento-chip"
                aria-pressed={filter === chip.value}
                onClick={() => setFilter(chip.value)}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <div
            className="mt-auto flex flex-wrap items-center justify-between gap-2.5 border-t pt-3"
            style={{ borderColor: "var(--vk-color-border)" }}
          >
            <div
              className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]"
              style={{ color: "var(--vk-color-muted)" }}
            >
              <span>
                <strong style={{ color: "var(--vk-color-text)" }}>
                  {summary.totalProjects}
                </strong>{" "}
                properti terhubung
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong style={{ color: "var(--vk-color-text)" }}>
                  {summary.totalUnitsAvailable}
                </strong>{" "}
                unit tersedia
              </span>
              {summary.contactIncompleteCount > 0 ? (
                <>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() =>
                      setFilter((curr) =>
                        curr === "contact_incomplete"
                          ? "all"
                          : "contact_incomplete"
                      )
                    }
                    className="font-semibold underline-offset-2 hover:underline"
                    style={{ color: "var(--vk-color-accent-text)" }}
                  >
                    {summary.contactIncompleteCount} kontak belum lengkap
                  </button>
                </>
              ) : null}
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor="urut-dev"
                className="text-[12.5px] font-medium"
                style={{ color: "var(--vk-color-muted)" }}
              >
                Urutkan
              </label>
              <select
                id="urut-dev"
                value={sort}
                onChange={(e) => setSort(e.target.value as DeveloperSortKey)}
                className="bento-input !min-h-[38px] !w-auto !py-1.5 !text-[13px]"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </RevealCard>

        <RevealCard
          className="bento-tile bento-tile--ink bento-span-4 order-1 flex flex-col justify-between gap-3 sm:order-none"
          spotlight
        >
          <div>
            <span className="bento-badge bento-badge--ink">Total Rekanan</span>
            <p className="bento-kpi" style={{ color: "#FFFFFF" }}>
              <CountUpNumber value={summary.totalDevelopers} />
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-white/15 pt-3">
            <div>
              <p className="text-[11.5px] text-white/70">Properti Terhubung</p>
              <p
                className="bento-kpi !mt-1 !text-[24px]"
                style={{ color: "#FFFFFF" }}
              >
                <CountUpNumber value={summary.totalProjects} />
              </p>
            </div>
            <div>
              <p className="text-[11.5px] text-white/70">Kontak PIC Terisi</p>
              <p
                className="bento-kpi !mt-1 !text-[24px]"
                style={{ color: "#FFFFFF" }}
              >
                <CountUpNumber value={summary.contactCompleteCount} />/
                <CountUpNumber value={summary.totalDevelopers} />
              </p>
            </div>
          </div>

          <p className="bento-muted !text-[12.5px]">
            Kontak PIC & catatan internal hanya tampil di aplikasi tim, tidak
            masuk jalur publik/MCP.
          </p>
        </RevealCard>
      </div>

      {actionFeedback ? (
        <div
          className={`bento-banner mt-4 flex items-center justify-between gap-3 ${
            actionFeedback.type === "success"
              ? "bento-banner--ok"
              : "bento-banner--err"
          }`}
          data-state={actionFeedback.type}
          role={actionFeedback.type === "success" ? "status" : "alert"}
        >
          <div className="flex min-w-0 items-center gap-2">
            {actionFeedback.type === "success" ? (
              <CheckCircle2 size={16} className="shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle size={16} className="shrink-0" aria-hidden="true" />
            )}
            <span className="text-[13.5px]">{actionFeedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            className="shrink-0 rounded-md p-1 transition-opacity hover:opacity-75"
            aria-label="Tutup notifikasi"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <RevealSection
        className="bento-grid mt-4"
        refreshKey={`${filteredDevelopers.length}-${filter}-${sort}`}
      >
        {loading ? (
          <section
            className="bento-tile bento-span-12"
            data-state="loading"
            role="status"
          >
            <h2 className="bento-tile-title">Memuat Daftar Developer</h2>
            <p className="bento-muted">
              Mengambil daftar pengembang rekanan dari server...
            </p>
          </section>
        ) : null}

        {loadErrorMsg ? (
          <section
            className="bento-tile bento-tile--warm bento-span-12"
            data-state="error"
            role="alert"
          >
            <h2 className="bento-tile-title">Gagal Memproses Data</h2>
            <p className="bento-muted">{loadErrorMsg}</p>
            <div>
              <button
                type="button"
                onClick={() => void loadDevelopers()}
                className="vk-btn"
              >
                Muat Ulang
              </button>
            </div>
          </section>
        ) : null}

        {!loading && !loadErrorMsg && filteredDevelopers.length === 0 ? (
          <section
            className="bento-tile bento-tile--soft bento-span-12"
            data-state="empty"
          >
            <h2 className="bento-tile-title">
              {developers.length === 0
                ? "Belum Ada Developer"
                : "Tidak Ada Developer yang Cocok"}
            </h2>
            <p className="bento-muted">
              {developers.length === 0
                ? "Tambahkan data developer terlebih dahulu agar mudah dipilih di langkah pertama wizard perumahan."
                : "Ubah kata kunci pencarian atau reset filter untuk melihat semua pengembang rekanan."}
            </p>
            <div className="flex flex-wrap gap-2">
              {developers.length === 0 ? (
                <button
                  type="button"
                  onClick={openAddModal}
                  className="vk-btn vk-btn--primary"
                >
                  + Tambah Developer
                </button>
              ) : null}
              {hasActiveFilter ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="vk-btn"
                >
                  Reset Filter & Pencarian
                </button>
              ) : null}
            </div>
          </section>
        ) : null}

        {!loading &&
          !loadErrorMsg &&
          filteredDevelopers.map((dev, idx) => {
            const contactComplete = hasCompleteDeveloperContact(dev);
            const updatedLabel = dev.updatedAt
              ? formatDateTimeId(dev.updatedAt)
              : null;

            if (isSingleResult) {
              return (
                <RevealCard
                  key={dev.id}
                  staggerIndex={idx}
                  className="bento-tile bento-span-12 vk-card min-w-0 overflow-hidden"
                  spotlight
                >
                  <div className="grid min-w-0 gap-5 lg:grid-cols-12">
                    <div className="flex min-w-0 flex-col gap-3 lg:col-span-5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h2 className="bento-tile-title !text-[22px]">
                          {dev.name}
                        </h2>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="bento-badge bento-badge--subsidi">
                            {dev.projectCount} properti
                          </span>
                          <span
                            className={`bento-badge ${
                              contactComplete
                                ? "bento-badge--ok"
                                : "bento-badge--warn"
                            }`}
                          >
                            {contactComplete
                              ? "Kontak Lengkap"
                              : "Kontak Belum Lengkap"}
                          </span>
                        </div>
                      </div>

                      <div
                        className="rounded-xl border px-3.5 py-3 text-[13.5px]"
                        style={{
                          borderColor: "var(--vk-color-border)",
                          background:
                            "var(--vk-color-surface-alt)",
                        }}
                      >
                        <p className="font-medium" style={{ color: "var(--vk-color-text)" }}>
                          PIC:{" "}
                          <span className="font-normal">
                            {dev.contactName?.trim() || "Belum diisi"}
                          </span>
                        </p>
                        <p
                          className="mt-1 font-medium tabular-nums"
                          style={{ color: "var(--vk-color-text)" }}
                        >
                          Telepon:{" "}
                          <span
                            className="font-normal"
                            style={{
                              color: dev.phone?.trim()
                                ? "var(--vk-color-text)"
                                : "var(--vk-color-muted)",
                            }}
                          >
                            {dev.phone?.trim() || "Belum diisi"}
                          </span>
                        </p>
                      </div>

                      {dev.notes ? (
                        <p className="bento-muted whitespace-pre-wrap break-words">
                          {dev.notes}
                        </p>
                      ) : null}

                      {updatedLabel ? (
                        <p
                          className="text-[12px]"
                          style={{ color: "var(--vk-color-muted)" }}
                        >
                          Diperbarui {updatedLabel}
                        </p>
                      ) : null}

                      {renderActionButtons(dev)}
                    </div>

                    <div
                      className="flex min-w-0 flex-col gap-2.5 lg:col-span-7 lg:border-l lg:pl-5"
                      style={{ borderColor: "var(--vk-color-border)" }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3
                          className="text-[15px] font-semibold"
                          style={{ color: "var(--vk-color-text)" }}
                        >
                          Properti Terhubung ({dev.projectCount})
                        </h3>
                        <span
                          className="text-[12.5px]"
                          style={{ color: "var(--vk-color-muted)" }}
                        >
                          {dev.totalUnitsAvailable} dari {dev.totalUnits} unit
                          tersedia
                        </span>
                      </div>

                      <LinkedProjectList
                        projects={dev.projects}
                        emptyText="Belum ada perumahan yang terhubung dengan developer ini."
                      />
                    </div>
                  </div>
                </RevealCard>
              );
            }

            return (
              <RevealCard
                key={dev.id}
                staggerIndex={idx}
                className="bento-tile bento-span-6 vk-card flex min-w-0 flex-col gap-3 overflow-hidden"
                spotlight
              >
                <div className="bento-tile-head">
                  <div className="min-w-0">
                    <h2 className="bento-tile-title truncate">{dev.name}</h2>
                    <p className="bento-muted">
                      PIC: {dev.contactName?.trim() || "Belum diisi"} ·{" "}
                      <span className="tabular-nums">
                        {dev.phone?.trim() || "Telepon belum diisi"}
                      </span>
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
                    <span className="bento-badge bento-badge--subsidi">
                      {dev.projectCount} properti
                    </span>
                    <span
                      className={`bento-badge ${
                        contactComplete
                          ? "bento-badge--ok"
                          : "bento-badge--warn"
                      }`}
                    >
                      {contactComplete ? "Kontak Lengkap" : "Kontak Kurang"}
                    </span>
                  </div>
                </div>

                {dev.notes ? (
                  <p className="bento-muted line-clamp-2 whitespace-pre-wrap break-words">
                    {dev.notes}
                  </p>
                ) : null}

                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-[12.5px] font-semibold"
                      style={{ color: "var(--vk-color-text)" }}
                    >
                      Properti Terhubung
                    </span>
                    <span
                      className="text-[12px]"
                      style={{ color: "var(--vk-color-muted)" }}
                    >
                      {dev.totalUnitsAvailable} unit tersedia
                    </span>
                  </div>
                  <LinkedProjectList
                    projects={dev.projects}
                    maxVisible={4}
                    emptyText="Belum ada perumahan terhubung."
                  />
                </div>

                {updatedLabel ? (
                  <p
                    className="text-[12px]"
                    style={{ color: "var(--vk-color-muted)" }}
                  >
                    Diperbarui {updatedLabel}
                  </p>
                ) : null}

                {renderActionButtons(dev)}
              </RevealCard>
            );
          })}
      </RevealSection>

      <AccessibleModal
        open={addOpen}
        onClose={() => !saving && setAddOpen(false)}
        title="Tambah Developer Baru"
        closeOnBackdropClick={false}
        closeOnEscape={false}
      >
        <form onSubmit={handleCreate} className="vk-form-grid" noValidate>
          <div className="bento-field">
            <label className="bento-label" htmlFor="td-nama">
              Nama Developer
            </label>
            <input
              className="bento-input"
              id="td-nama"
              type="text"
              placeholder="Contoh: PT Graha Mulia"
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              required
            />
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="td-pic">
              Nama Kontak (PIC)
            </label>
            <input
              className="bento-input"
              id="td-pic"
              type="text"
              placeholder="Nama penanggung jawab"
              value={formContact}
              onChange={(e) => setFormContact(e.target.value)}
            />
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="td-telp">
              Nomor Telepon
            </label>
            <input
              className="bento-input"
              id="td-telp"
              type="tel"
              placeholder="08xx-xxxx-xxxx"
              value={formPhone}
              onChange={(e) => setFormPhone(e.target.value)}
            />
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="td-notes">
              Catatan Internal (Opsional)
            </label>
            <textarea
              className="bento-textarea"
              id="td-notes"
              placeholder="Catatan khusus tim sales..."
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
            />
          </div>
          {formError ? (
            <p className="bento-err" role="alert">
              {formError}
            </p>
          ) : null}
          <div className="vk-modal-actions">
            <button
              type="button"
              disabled={saving}
              onClick={() => setAddOpen(false)}
              className="vk-btn"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="vk-btn vk-btn--primary"
            >
              {saving ? "Menyimpan..." : "Simpan Developer"}
            </button>
          </div>
        </form>
      </AccessibleModal>

      <AccessibleModal
        open={Boolean(editing)}
        onClose={() => !saving && setEditing(null)}
        title="Ubah Data Developer"
        closeOnBackdropClick={false}
        closeOnEscape={false}
      >
        <form onSubmit={handleUpdate} className="vk-form-grid" noValidate>
          <div className="bento-field">
            <label className="bento-label" htmlFor="ud-nama">
              Nama Developer
            </label>
            <input
              className="bento-input"
              id="ud-nama"
              type="text"
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              required
            />
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="ud-pic">
              Nama Kontak (PIC)
            </label>
            <input
              className="bento-input"
              id="ud-pic"
              type="text"
              value={formContact}
              onChange={(e) => setFormContact(e.target.value)}
            />
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="ud-telp">
              Nomor Telepon
            </label>
            <input
              className="bento-input"
              id="ud-telp"
              type="tel"
              value={formPhone}
              onChange={(e) => setFormPhone(e.target.value)}
            />
          </div>
          <div className="bento-field">
            <label className="bento-label" htmlFor="ud-notes">
              Catatan Internal
            </label>
            <textarea
              className="bento-textarea"
              id="ud-notes"
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
            />
          </div>
          {formError ? (
            <p className="bento-err" role="alert">
              {formError}
            </p>
          ) : null}
          <div className="vk-modal-actions">
            <button
              type="button"
              disabled={saving}
              onClick={() => setEditing(null)}
              className="vk-btn"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="vk-btn vk-btn--primary"
            >
              {saving ? "Menyimpan..." : "Simpan Perubahan"}
            </button>
          </div>
        </form>
      </AccessibleModal>

      <AccessibleModal
        open={Boolean(deleting)}
        onClose={() => !saving && setDeleting(null)}
        title={
          deletingBlocked
            ? "Developer Tidak Dapat Dihapus"
            : "Konfirmasi Hapus Developer"
        }
        closeOnBackdropClick={false}
        closeOnEscape={false}
      >
        {deleting ? (
          deletingBlocked ? (
            <div className="flex flex-col gap-3">
              <div className="bento-banner bento-banner--warn !items-start gap-2.5">
                <AlertTriangle
                  size={18}
                  className="mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <p className="text-[13.5px] leading-relaxed">
                  Developer <strong>{deleting.name}</strong> tidak dapat dihapus
                  sekarang karena masih terhubung ke{" "}
                  <strong>{deleting.projectCount} perumahan</strong>. Pindahkan
                  atau hapus perumahan terkait terlebih dahulu.
                </p>
              </div>

              <div className="flex max-h-48 flex-col gap-2 overflow-y-auto pr-1">
                {deleting.projects.map((proj) => (
                  <Link
                    key={proj.id}
                    href={`/perumahan/${proj.id}`}
                    className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[13.5px] transition-colors hover:border-[var(--vk-color-primary)]"
                    style={{
                      borderColor: "var(--vk-color-border)",
                      color: "var(--vk-color-text)",
                    }}
                  >
                    <span className="truncate font-medium">{proj.name}</span>
                    <span
                      className="shrink-0 text-[12px]"
                      style={{ color: "var(--vk-color-muted)" }}
                    >
                      {proj.area}
                    </span>
                  </Link>
                ))}
              </div>

              <div className="vk-modal-actions">
                <button
                  type="button"
                  onClick={() => setDeleting(null)}
                  className="vk-btn"
                >
                  Tutup
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="bento-banner bento-banner--err !items-start gap-2.5">
                <AlertTriangle
                  size={18}
                  className="mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <p className="text-[13.5px] leading-relaxed">
                  Apakah Anda yakin ingin menghapus developer{" "}
                  <strong>{deleting.name}</strong>? Data developer yang dihapus
                  bersifat permanen dan tidak dapat dikembalikan.
                </p>
              </div>

              <div
                className="rounded-xl border px-3.5 py-2.5 text-[13px]"
                style={{
                  borderColor: "var(--vk-color-border)",
                  color: "var(--vk-color-muted)",
                }}
              >
                <p>
                  Nama:{" "}
                  <strong style={{ color: "var(--vk-color-text)" }}>
                    {deleting.name}
                  </strong>
                </p>
                <p className="mt-0.5">
                  PIC: {deleting.contactName?.trim() || "Belum diisi"} ·{" "}
                  <span className="tabular-nums">
                    {deleting.phone?.trim() || "Telepon belum diisi"}
                  </span>
                </p>
              </div>

              <div className="vk-modal-actions">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setDeleting(null)}
                  className="vk-btn"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleDeleteConfirm()}
                  className="vk-btn vk-btn--danger"
                >
                  {saving ? "Menghapus..." : "Ya, Hapus Developer"}
                </button>
              </div>
            </div>
          )
        ) : null}
      </AccessibleModal>

      <button
        type="button"
        onClick={openAddModal}
        className="vk-btn vk-mobile-fab"
        aria-label="Tambah Developer Baru"
      >
        <Plus aria-hidden="true" />
        <span>Developer</span>
      </button>
    </AppShell>
  );
}
