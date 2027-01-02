"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bell, CheckCheck, ChevronDown, RefreshCw, SlidersHorizontal } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { usePageLoading } from "@/components/loading/GlobalLoadingProvider";
import { CollapsibleMotion, RevealCard, RevealSection } from "@/components/motion";
import { NotificationPreferencesCard } from "@/components/pwa/NotificationPreferencesCard";
import { formatDateTimeId } from "@/lib/format";
import { OFFLINE_MUTATION_MESSAGE, useOnlineStatus } from "@/lib/use-online-status";
import {
  emitRealtimeDataUpdate,
  useRealtimeSync,
} from "@/lib/use-realtime-sync";

type NotificationType =
  | "low_stock"
  | "unit_sold"
  | "unit_undo_sold"
  | "unit_booked"
  | "unit_undo_booked"
  | "project_create"
  | "project_update"
  | "project_delete"
  | "unit_create"
  | "unit_update"
  | "unit_delete"
  | "maps_request"
  | "account_pending";

type NotificationFilter = "all" | "unread" | "low_stock" | "sales" | "crud";
type NotificationDatePreset = "today" | "7d" | "30d" | "all" | "custom";

const DATE_PRESETS: Array<{ value: NotificationDatePreset; label: string }> = [
  { value: "today", label: "Hari Ini" },
  { value: "7d", label: "7 Hari" },
  { value: "30d", label: "30 Hari" },
  { value: "all", label: "Semua" },
  { value: "custom", label: "Set Tanggal" },
];

function getWibTodayInput(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function getWibLastNDaysRange(days: number): { from: string; to: string } {
  const today = getWibTodayInput();
  const [y, m, d] = today.split("-").map(Number);
  const start = new Date(
    Date.UTC(y, m - 1, d - Math.max(0, Math.trunc(days) - 1))
  );
  const from = `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, "0")}-${String(start.getUTCDate()).padStart(2, "0")}`;
  return { from, to: today };
}

function getRangeForPreset(preset: NotificationDatePreset): {
  from: string;
  to: string;
} {
  if (preset === "today") {
    const today = getWibTodayInput();
    return { from: today, to: today };
  }
  if (preset === "7d") {
    return getWibLastNDaysRange(7);
  }
  if (preset === "30d") {
    return getWibLastNDaysRange(30);
  }
  return { from: "", to: "" };
}

function getCategoryLabel(filter: NotificationFilter): string {
  switch (filter) {
    case "unread":
      return "Belum Dibaca";
    case "low_stock":
      return "Stok Menipis";
    case "sales":
      return "Booking & Terjual";
    case "crud":
      return "Aktivitas CRUD";
    default:
      return "Semua";
  }
}

function getNotificationMeta(type: NotificationType): {
  label: string;
  badgeClass: string;
  ctaLabel: string;
  isSales: boolean;
  isCrud: boolean;
  toUnits: boolean;
} {
  switch (type) {
    case "low_stock":
      return {
        label: "Stok Menipis",
        badgeClass: "bento-badge--warn",
        ctaLabel: "Buka Kelola Unit",
        isSales: false,
        isCrud: false,
        toUnits: true,
      };
    case "unit_sold":
      return {
        label: "Unit Terjual",
        badgeClass: "bento-badge--ok",
        ctaLabel: "Lihat Unit",
        isSales: true,
        isCrud: false,
        toUnits: true,
      };
    case "unit_undo_sold":
      return {
        label: "Batal Terjual",
        badgeClass: "bento-badge--warn",
        ctaLabel: "Lihat Unit",
        isSales: true,
        isCrud: false,
        toUnits: true,
      };
    case "unit_booked":
      return {
        label: "Unit Dibooking",
        badgeClass: "bento-badge--warn",
        ctaLabel: "Lihat Unit",
        isSales: true,
        isCrud: false,
        toUnits: true,
      };
    case "unit_undo_booked":
      return {
        label: "Batal Booking",
        badgeClass: "bento-badge--komersil",
        ctaLabel: "Lihat Unit",
        isSales: true,
        isCrud: false,
        toUnits: true,
      };
    case "project_create":
      return {
        label: "Properti Baru",
        badgeClass: "bento-badge--ok",
        ctaLabel: "Lihat Properti",
        isSales: false,
        isCrud: true,
        toUnits: false,
      };
    case "project_update":
      return {
        label: "Edit Properti",
        badgeClass: "bento-badge--komersil",
        ctaLabel: "Lihat Properti",
        isSales: false,
        isCrud: true,
        toUnits: false,
      };
    case "project_delete":
      return {
        label: "Hapus Properti",
        badgeClass: "bento-badge--danger",
        ctaLabel: "Buka Katalog",
        isSales: false,
        isCrud: true,
        toUnits: false,
      };
    case "maps_request":
      return {
        label: "Minta Lokasi Maps",
        badgeClass: "bento-badge--warn",
        ctaLabel: "Lihat Properti",
        isSales: true,
        isCrud: false,
        toUnits: false,
      };
    case "account_pending":
      return {
        label: "Persetujuan Akun",
        badgeClass: "bento-badge--warn",
        ctaLabel: "Kelola Akun Sales",
        isSales: false,
        isCrud: false,
        toUnits: false,
      };
    case "unit_create":
      return {
        label: "Unit Baru",
        badgeClass: "bento-badge--ok",
        ctaLabel: "Lihat Unit",
        isSales: false,
        isCrud: true,
        toUnits: true,
      };
    case "unit_update":
      return {
        label: "Edit Unit",
        badgeClass: "bento-badge--komersil",
        ctaLabel: "Lihat Unit",
        isSales: false,
        isCrud: true,
        toUnits: true,
      };
    case "unit_delete":
      return {
        label: "Hapus Unit",
        badgeClass: "bento-badge--danger",
        ctaLabel: "Lihat Unit",
        isSales: false,
        isCrud: true,
        toUnits: true,
      };
    default:
      return {
        label: "Info",
        badgeClass: "",
        ctaLabel: "Lihat Detail",
        isSales: false,
        isCrud: false,
        toUnits: false,
      };
  }
}

interface NotificationItem {
  id: string;
  type: NotificationType;
  projectId: string | null;
  projectName: string;
  actorName: string | null;
  message: string;
  createdAt: string;
  isRead: boolean;
}

function resolveNotificationHref(item: NotificationItem): string {
  if (item.type === "account_pending") return "/pengaturan#kelola-tim-sales";
  if (item.type === "project_delete") return "/";
  const meta = getNotificationMeta(item.type);
  if (item.projectId) {
    return meta.toUnits
      ? `/perumahan/${item.projectId}/unit`
      : `/perumahan/${item.projectId}`;
  }
  return "/riwayat";
}

function NotifikasiPageContent() {
  const searchParams = useSearchParams();
  const focusParam = searchParams.get("focus")?.trim() || null;
  const isOnline = useOnlineStatus();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const [datePreset, setDatePreset] = useState<NotificationDatePreset>("today");
  const [dateFrom, setDateFrom] = useState<string>(() => getRangeForPreset("today").from);
  const [dateTo, setDateTo] = useState<string>(() => getRangeForPreset("today").to);
  const [filterOpen, setFilterOpen] = useState(false);
  const [serverUnreadCount, setServerUnreadCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  usePageLoading(loading, "Memuat notifikasi...");
  const [refreshing, setRefreshing] = useState(false);
  const [mutating, setMutating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const lastScrolledFocusRef = useRef<string | null>(null);
  const focusStageRef = useRef<string | null>(null);
  const hasLoadedOnceRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const seqRef = useRef(0);

  const loadNotifications = useCallback(
    async (options?: { silent?: boolean }) => {
      const silent = options?.silent ?? false;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const seq = ++seqRef.current;

      if (!silent) {
        if (!hasLoadedOnceRef.current) {
          setLoading(true);
        } else {
          setRefreshing(true);
        }
        setErrorMsg(null);
      }

      const params = new URLSearchParams();
      if (datePreset !== "all") {
        if (dateFrom) params.set("from", dateFrom);
        if (dateTo) params.set("to", dateTo);
      }
      const qs = params.toString() ? `?${params.toString()}` : "";

      try {
        const res = await fetch(`/api/notifications${qs}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (seq !== seqRef.current) return;
        const data = (await res.json()) as {
          items?: NotificationItem[];
          unreadCount?: number;
          error?: string;
        };
        if (seq !== seqRef.current) return;
        if (!res.ok) {
          if (!silent) {
            setErrorMsg(
              data.error ?? "Gagal memuat notifikasi dari server. Coba muat ulang."
            );
          }
          return;
        }
        hasLoadedOnceRef.current = true;
        setItems(data.items ?? []);
        if (typeof data.unreadCount === "number") {
          setServerUnreadCount(data.unreadCount);
        }
        setErrorMsg(null);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        if (seq !== seqRef.current) return;
        if (!silent) {
          setErrorMsg(
            "Koneksi terputus saat memuat notifikasi. Tekan Muat Ulang saat sinyal kembali."
          );
        }
      } finally {
        if (seq === seqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [datePreset, dateFrom, dateTo]
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadNotifications();
    }, 0);
    return () => {
      window.clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [loadNotifications]);

  useRealtimeSync(
    () => loadNotifications({ silent: true }),
    { intervalMs: 8_000 }
  );

  useEffect(() => {
    if (!focusParam) return;
    if (loading || refreshing) return;

    const existsInAll = items.some((item) => item.id === focusParam);
    if (!existsInAll) {
      const stageKey = `${focusParam}:${datePreset}`;
      if (focusStageRef.current !== stageKey) {
        focusStageRef.current = stageKey;
        void loadNotifications({ silent: true });
        return;
      }
      if (datePreset !== "all") {
        const expandTimer = window.setTimeout(() => {
          setDatePreset("all");
          setDateFrom("");
          setDateTo("");
        }, 0);
        return () => window.clearTimeout(expandTimer);
      }
      return;
    }

    const targetEl = document.getElementById(`notif-${focusParam}`);
    if (!targetEl) {
      if (filter !== "all") {
        const resetTimer = window.setTimeout(() => {
          setFilter("all");
        }, 0);
        return () => window.clearTimeout(resetTimer);
      }
      return;
    }

    if (lastScrolledFocusRef.current === focusParam) return;

    const highlightTimer = window.setTimeout(() => {
      lastScrolledFocusRef.current = focusParam;
      setHighlightedId(focusParam);
      targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 60);

    return () => {
      window.clearTimeout(highlightTimer);
    };
  }, [focusParam, items, filter, datePreset, loading, refreshing, loadNotifications]);

  useEffect(() => {
    if (!highlightedId) return;
    const timer = window.setTimeout(() => {
      setHighlightedId(null);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [highlightedId]);

  function handleSelectPreset(preset: NotificationDatePreset) {
    setActionMsg(null);
    setDatePreset(preset);
    if (preset === "custom") {
      if (!dateFrom && !dateTo) {
        const today = getWibTodayInput();
        setDateFrom(today);
        setDateTo(today);
      }
      return;
    }
    const nextRange = getRangeForPreset(preset);
    setDateFrom(nextRange.from);
    setDateTo(nextRange.to);
  }

  function handleSelectCategory(next: NotificationFilter) {
    setActionMsg(null);
    setFilter(next);
  }

  const unreadCount = useMemo(
    () => items.filter((item) => !item.isRead).length,
    [items]
  );

  const globalUnreadCount = serverUnreadCount ?? unreadCount;
  const outsideUnreadCount =
    datePreset !== "all" ? Math.max(0, globalUnreadCount - unreadCount) : 0;

  const orderedFrom =
    dateFrom && dateTo ? (dateFrom <= dateTo ? dateFrom : dateTo) : dateFrom;
  const orderedTo =
    dateFrom && dateTo ? (dateFrom <= dateTo ? dateTo : dateFrom) : dateTo;

  const rangeLabel =
    datePreset === "today"
      ? "Hari ini (WIB)"
      : datePreset === "7d"
        ? "7 hari terakhir"
        : datePreset === "30d"
          ? "30 hari terakhir"
          : datePreset === "all"
            ? "Seluruh riwayat"
            : orderedFrom && orderedTo
              ? `${orderedFrom} s.d. ${orderedTo}`
              : orderedFrom
                ? `Mulai ${orderedFrom}`
                : orderedTo
                  ? `Sampai ${orderedTo}`
                  : "Pilih tanggal";

  const activeFilterSummary = `${getCategoryLabel(filter)} · ${rangeLabel}${refreshing ? " · Memperbarui..." : ""}`;

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (filter === "unread") return !item.isRead;
      if (filter === "low_stock") return item.type === "low_stock";
      if (filter === "sales") return getNotificationMeta(item.type).isSales;
      if (filter === "crud") return getNotificationMeta(item.type).isCrud;
      return true;
    });
  }, [items, filter]);

  const unreadCards = useMemo(
    () => filteredItems.filter((item) => !item.isRead),
    [filteredItems]
  );

  const readRows = useMemo(
    () => filteredItems.filter((item) => item.isRead),
    [filteredItems]
  );

  async function handleMarkAllRead() {
    setErrorMsg(null);
    setActionMsg(null);
    if (!isOnline) {
      setErrorMsg(OFFLINE_MUTATION_MESSAGE);
      return;
    }
    setMutating(true);
    try {
      const res = await fetch("/api/notifications/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "Gagal menandai semua notifikasi dibaca.");
        return;
      }
      setItems((prev) => prev.map((item) => ({ ...item, isRead: true })));
      setServerUnreadCount(0);
      setActionMsg("Semua notifikasi ditandai sudah dibaca.");
      emitRealtimeDataUpdate();
    } catch {
      setErrorMsg(
        "Koneksi terputus saat memperbarui status notifikasi. Coba lagi."
      );
    } finally {
      setMutating(false);
    }
  }

  async function handleMarkOneRead(id: string) {
    setErrorMsg(null);
    setActionMsg(null);
    if (!isOnline) {
      setErrorMsg(OFFLINE_MUTATION_MESSAGE);
      return;
    }
    setMutating(true);
    try {
      const res = await fetch("/api/notifications/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationId: id }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "Gagal menandai notifikasi dibaca.");
        return;
      }
      setItems((prev) =>
        prev.map((item) => (item.id === id ? { ...item, isRead: true } : item))
      );
      setServerUnreadCount((prev) =>
        prev === null ? null : Math.max(0, prev - 1)
      );
      setActionMsg("Notifikasi ditandai sudah dibaca.");
      emitRealtimeDataUpdate();
    } catch {
      setErrorMsg("Koneksi terputus saat menandai notifikasi dibaca.");
    } finally {
      setMutating(false);
    }
  }

  return (
    <AppShell
      title="Pusat Notifikasi"
      subtitle="Peringatan stok menipis per properti, booking, terjual/tersewa, dan seluruh aktivitas CRUD tim"
      backHref="/"
      backLabel="Kembali ke Properti"
      unreadNotifications={globalUnreadCount}
      hideMobileActions
      actions={
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-2">
          <button
            type="button"
            onClick={handleMarkAllRead}
            disabled={globalUnreadCount === 0 || mutating}
            className="vk-btn order-2 w-full justify-center max-lg:!min-h-[42px] max-lg:!px-3 max-lg:!text-[12.5px] sm:w-auto lg:order-1"
          >
            <CheckCheck size={15} aria-hidden="true" />
            <span className="sm:hidden">Tandai Dibaca</span>
            <span className="hidden sm:inline">Tandai Semua Dibaca</span>
          </button>
          <Link
            href="/pengaturan"
            className="vk-btn order-1 w-full justify-center max-lg:!min-h-[42px] max-lg:!px-3 max-lg:!text-[12.5px] sm:w-auto lg:order-2"
          >
            <SlidersHorizontal size={15} aria-hidden="true" />
            <span className="sm:hidden">Atur Ambang</span>
            <span className="hidden sm:inline">Atur Ambang Stok</span>
          </Link>
        </div>
      }
    >
      <div className="bento-grid">
        <RevealCard
          className="bento-tile bento-tile--soft bento-span-12 !p-3.5 sm:!p-4"
          hoverY={0}
          hoverScale={1}
          spotlight
        >
          <NotificationPreferencesCard collapsible defaultMinimized />
        </RevealCard>

        <div className="bento-span-12 grid w-full grid-cols-2 gap-2 lg:hidden">
          <Link
            href="/pengaturan"
            className="vk-btn w-full justify-center max-lg:!min-h-[42px] max-lg:!px-3 max-lg:!text-[12.5px]"
          >
            <SlidersHorizontal size={15} aria-hidden="true" />
            <span>Atur Ambang</span>
          </Link>
          <button
            type="button"
            onClick={handleMarkAllRead}
            disabled={globalUnreadCount === 0 || mutating}
            className="vk-btn w-full justify-center max-lg:!min-h-[42px] max-lg:!px-3 max-lg:!text-[12.5px]"
          >
            <CheckCheck size={15} aria-hidden="true" />
            <span>Tandai Dibaca</span>
          </button>
        </div>

        <RevealCard
          className="bento-tile bento-span-12 !p-3 sm:!p-3.5"
          hoverY={0}
          hoverScale={1}
          spotlight
        >
          <div className="flex flex-col">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <strong className="block text-[14px] truncate">
                  Filter Notifikasi
                </strong>
                <span className="block bento-muted !text-[12px] truncate">
                  {activeFilterSummary}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setFilterOpen((prev) => !prev)}
                aria-expanded={filterOpen}
                aria-controls="notif-filter-panel"
                className="vk-btn min-h-[40px] sm:min-h-[38px] shrink-0"
              >
                <SlidersHorizontal size={15} aria-hidden="true" />
                <span>{filterOpen ? "Tutup Filter" : "Filter"}</span>
                <ChevronDown
                  size={15}
                  aria-hidden="true"
                  className={`transition-transform duration-300 motion-reduce:transition-none ${
                    filterOpen ? "rotate-180" : "rotate-0"
                  }`}
                />
              </button>
            </div>

            <CollapsibleMotion
              open={filterOpen}
              id="notif-filter-panel"
              innerClassName="pt-3"
            >
              <div className="flex flex-col gap-3 pt-3 border-t border-[var(--vk-color-border)]">
                <div className="flex flex-col gap-1.5">
                  <span className="bento-label !text-[12px]">Rentang Waktu</span>
                  <div
                    className="bento-chips"
                    role="group"
                    aria-label="Filter rentang waktu notifikasi"
                  >
                    {DATE_PRESETS.map((preset) => (
                      <button
                        key={preset.value}
                        type="button"
                        className="bento-chip max-lg:!min-h-[40px] max-lg:!px-3 max-lg:!text-[12.5px]"
                        aria-pressed={datePreset === preset.value}
                        onClick={() => handleSelectPreset(preset.value)}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  <CollapsibleMotion
                    open={datePreset === "custom"}
                    id="notif-custom-date-panel"
                    innerClassName="pt-1"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="bento-field">
                        <label className="bento-label" htmlFor="notif-date-from">
                          Dari Tanggal
                        </label>
                        <input
                          id="notif-date-from"
                          type="date"
                          className="bento-input"
                          value={dateFrom}
                          onChange={(e) => {
                            setActionMsg(null);
                            setDateFrom(e.target.value);
                          }}
                        />
                      </div>
                      <div className="bento-field">
                        <label className="bento-label" htmlFor="notif-date-to">
                          Sampai Tanggal
                        </label>
                        <input
                          id="notif-date-to"
                          type="date"
                          className="bento-input"
                          value={dateTo}
                          onChange={(e) => {
                            setActionMsg(null);
                            setDateTo(e.target.value);
                          }}
                        />
                      </div>
                    </div>
                  </CollapsibleMotion>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="bento-label !text-[12px]">Kategori</span>
                  <div
                    className="bento-chips"
                    role="group"
                    aria-label="Filter notifikasi"
                  >
                    <button
                      type="button"
                      className="bento-chip max-lg:!min-h-[40px] max-lg:!px-3 max-lg:!text-[12.5px]"
                      aria-pressed={filter === "all"}
                      onClick={() => handleSelectCategory("all")}
                    >
                      Semua ({items.length})
                    </button>
                    <button
                      type="button"
                      className="bento-chip max-lg:!min-h-[40px] max-lg:!px-3 max-lg:!text-[12.5px]"
                      aria-pressed={filter === "unread"}
                      onClick={() => handleSelectCategory("unread")}
                    >
                      Belum Dibaca ({unreadCount})
                    </button>
                    <button
                      type="button"
                      className="bento-chip max-lg:!min-h-[40px] max-lg:!px-3 max-lg:!text-[12.5px]"
                      aria-pressed={filter === "low_stock"}
                      onClick={() => handleSelectCategory("low_stock")}
                    >
                      Stok Menipis
                    </button>
                    <button
                      type="button"
                      className="bento-chip max-lg:!min-h-[40px] max-lg:!px-3 max-lg:!text-[12.5px]"
                      aria-pressed={filter === "sales"}
                      onClick={() => handleSelectCategory("sales")}
                    >
                      Booking &amp; Terjual
                    </button>
                    <button
                      type="button"
                      className="bento-chip max-lg:!min-h-[40px] max-lg:!px-3 max-lg:!text-[12.5px]"
                      aria-pressed={filter === "crud"}
                      onClick={() => handleSelectCategory("crud")}
                    >
                      Aktivitas CRUD
                    </button>
                  </div>
                </div>
              </div>
            </CollapsibleMotion>

            {outsideUnreadCount > 0 ? (
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--vk-color-border)] bg-[var(--vk-color-surface-alt)] px-3 py-2 text-[12.5px]">
                <span className="bento-muted">
                  Ada <strong>{outsideUnreadCount}</strong> notifikasi belum dibaca di luar periode ini.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setActionMsg(null);
                    setDatePreset("all");
                    setDateFrom("");
                    setDateTo("");
                    setFilter("unread");
                  }}
                  className="vk-btn shrink-0 !min-h-[34px] !px-2.5 !text-[12px]"
                >
                  Lihat Semua
                </button>
              </div>
            ) : null}

            {actionMsg ? (
              <div className="bento-banner bento-banner--ok mt-2.5" role="status">
                <span>{actionMsg}</span>
              </div>
            ) : null}
          </div>
        </RevealCard>
      </div>

      {loading ? (
        <section className="bento-tile mt-3" data-state="loading" aria-busy="true">
          <h2 className="bento-tile-title">Memeriksa Notifikasi</h2>
          <p className="bento-muted">
            Mengambil pemberitahuan stok dan unit terjual terbaru dari server...
          </p>
        </section>
      ) : errorMsg ? (
        <section
          className="bento-tile bento-tile--warm mt-3"
          data-state="error"
          role="alert"
        >
          <h2 className="bento-tile-title">Gagal Memproses Notifikasi</h2>
          <p className="bento-muted">{errorMsg}</p>
          <div className="max-lg:flex max-lg:justify-end">
            <button
              type="button"
              onClick={() => void loadNotifications()}
              className="vk-btn"
            >
              <RefreshCw aria-hidden="true" />
              <span>Muat Ulang</span>
            </button>
          </div>
        </section>
      ) : filteredItems.length === 0 ? (
        <section className="bento-tile bento-tile--soft mt-3" data-state="empty">
          <div className="flex items-center gap-2">
            <Bell size={20} style={{ color: "var(--vk-color-muted)" }} aria-hidden="true" />
            <h2 className="bento-tile-title">Belum Ada Notifikasi</h2>
          </div>
          <p className="bento-muted">
            {items.length === 0
              ? datePreset === "all"
                ? "Belum ada peringatan stok menipis atau konfirmasi unit terjual yang tercatat."
                : `Belum ada notifikasi pada periode ${rangeLabel.toLowerCase()}.`
              : "Semua notifikasi pada kategori filter ini sudah dibaca atau belum tersedia."}
          </p>
          <div className="flex flex-wrap gap-2 max-lg:justify-end">
            {filter !== "all" ? (
              <button
                type="button"
                onClick={() => setFilter("all")}
                className="vk-btn"
              >
                Tampilkan Semua Kategori
              </button>
            ) : null}
            {datePreset !== "all" ? (
              <button
                type="button"
                onClick={() => {
                  setDatePreset("all");
                  setDateFrom("");
                  setDateTo("");
                  setFilter("all");
                }}
                className="vk-btn"
              >
                Tampilkan Semua Waktu
              </button>
            ) : null}
            <Link href="/" className="vk-btn vk-btn--primary">
              Buka Katalog Properti
            </Link>
          </div>
        </section>
      ) : (
        <div className="mt-3 space-y-3">
          {unreadCards.length > 0 ? (
            <RevealSection
              className="bento-grid"
              refreshKey={`${filter}:${datePreset}:${dateFrom}:${dateTo}`}
            >
              {unreadCards.map((item, idx) => {
                const isLowStock = item.type === "low_stock";
                const meta = getNotificationMeta(item.type);
                const targetHref = resolveNotificationHref(item);
                const headingTitle =
                  item.type === "account_pending"
                    ? "Persetujuan Akun Tim Sales"
                    : `${item.projectName} · ${meta.label}`;

                const isFocused = highlightedId === item.id;

                return (
                  <div
                    key={item.id}
                    id={`notif-${item.id}`}
                    className={`bento-span-6 scroll-mt-20 rounded-[16px] transition-shadow ${
                      isFocused
                        ? "ring-2 ring-[var(--vk-color-primary)] ring-offset-2 ring-offset-[var(--vk-color-bg)]"
                        : ""
                    }`}
                  >
                  <RevealCard
                    staggerIndex={idx}
                    staggerColumns={2}
                    className={`bento-tile vk-card h-full !p-3.5 sm:!p-4 ${
                      isLowStock ? "bento-tile--warm" : ""
                    }`}
                    spotlight
                  >
                    <div className="bento-tile-head">
                      <span className={`bento-badge ${meta.badgeClass}`}>
                        {meta.label} · Belum Dibaca
                      </span>
                      <span className="bento-muted text-xs">
                        {formatDateTimeId(item.createdAt)}
                      </span>
                    </div>

                    <h2 className="bento-tile-title !text-[14.5px] sm:!text-[15.5px]">
                      {headingTitle}
                    </h2>

                    <p className="bento-muted !text-[13px]">{item.message}</p>

                    <div className="mt-auto grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
                      <Link
                        href={targetHref}
                        className={`vk-btn w-full justify-center !min-h-[36px] !px-3 !text-[12.5px] sm:w-auto ${
                          isLowStock ? "vk-btn--accent" : "vk-btn--primary"
                        }`}
                      >
                        {meta.ctaLabel}
                      </Link>
                      <button
                        type="button"
                        disabled={mutating}
                        onClick={() => void handleMarkOneRead(item.id)}
                        className="vk-btn w-full justify-center !min-h-[36px] !px-3 !text-[12.5px] sm:w-auto"
                      >
                        Tandai Dibaca
                      </button>
                    </div>
                  </RevealCard>
                  </div>
                );
              })}
            </RevealSection>
          ) : null}

          {readRows.length > 0 ? (
            <RevealSection className="bento-grid">
              <RevealCard
                className="bento-tile bento-span-12 !p-3.5 sm:!p-4"
                hoverY={-2}
                hoverScale={1}
                spotlight
              >
                <div className="bento-tile-head">
                  <h2 className="bento-tile-title !text-[15.5px]">
                    Notifikasi Sudah Dibaca
                  </h2>
                  <span className="bento-badge">
                    {readRows.length} pemberitahuan
                  </span>
                </div>

                <div>
                  {readRows.map((item) => {
                    const meta = getNotificationMeta(item.type);
                    const href = resolveNotificationHref(item);
                    const rowTitle =
                      item.type === "account_pending"
                        ? "Persetujuan Akun Tim Sales"
                        : item.projectName;
                    const isFocused = highlightedId === item.id;
                    return (
                      <div
                        key={item.id}
                        id={`notif-${item.id}`}
                        className={`bento-row scroll-mt-20 !flex-col sm:!flex-row !items-start sm:!items-center !justify-between !gap-2 sm:!gap-4 !py-2.5 rounded-xl px-2 transition-colors ${
                          isFocused
                            ? "ring-2 ring-[var(--vk-color-primary)] bg-[var(--vk-color-primary-soft)]/50"
                            : ""
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="mb-1 flex flex-wrap items-center gap-2">
                            <span className={`bento-badge ${meta.badgeClass}`}>
                              {meta.label}
                            </span>
                            <span className="bento-muted text-xs">
                              {formatDateTimeId(item.createdAt)}
                            </span>
                          </div>
                          <strong className="block text-[13.5px] leading-snug">
                            {rowTitle}
                            {item.actorName ? ` · Pelaku: ${item.actorName}` : ""}
                          </strong>
                          <p className="bento-muted mt-0.5 text-[12.5px] leading-snug">
                            {item.message}
                          </p>
                        </div>
                        <Link
                          href={href}
                          className="vk-btn shrink-0 max-sm:self-end max-lg:!min-h-[38px] max-lg:!px-3 max-lg:!text-[12px]"
                        >
                          {meta.ctaLabel}
                        </Link>
                      </div>
                    );
                  })}
                </div>
              </RevealCard>
            </RevealSection>
          ) : null}
        </div>
      )}
    </AppShell>
  );
}

export default function NotifikasiPage() {
  return (
    <Suspense fallback={null}>
      <NotifikasiPageContent />
    </Suspense>
  );
}
