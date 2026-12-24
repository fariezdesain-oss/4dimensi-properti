"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bell, CheckCheck, RefreshCw, SlidersHorizontal } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { RevealCard, RevealSection } from "@/components/motion";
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
        label: "Perumahan Baru",
        badgeClass: "bento-badge--ok",
        ctaLabel: "Lihat Perumahan",
        isSales: false,
        isCrud: true,
        toUnits: false,
      };
    case "project_update":
      return {
        label: "Edit Perumahan",
        badgeClass: "bento-badge--komersil",
        ctaLabel: "Lihat Perumahan",
        isSales: false,
        isCrud: true,
        toUnits: false,
      };
    case "project_delete":
      return {
        label: "Hapus Perumahan",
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
        ctaLabel: "Lihat Perumahan",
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
  const [loading, setLoading] = useState(true);
  const [mutating, setMutating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const lastScrolledFocusRef = useRef<string | null>(null);
  const focusRefetchedRef = useRef<string | null>(null);

  const loadNotifications = useCallback(async (options?: { silent?: boolean }) => {
    const silent = options?.silent ?? false;
    if (!silent) {
      setLoading(true);
      setErrorMsg(null);
    }
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      const data = (await res.json()) as {
        items?: NotificationItem[];
        error?: string;
      };
      if (!res.ok) {
        if (!silent) {
          setErrorMsg(
            data.error ?? "Gagal memuat notifikasi dari server. Coba muat ulang."
          );
        }
        return;
      }
      setItems(data.items ?? []);
    } catch {
      if (!silent) {
        setErrorMsg(
          "Koneksi terputus saat memuat notifikasi. Tekan Muat Ulang saat sinyal kembali."
        );
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadNotifications();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadNotifications]);

  useRealtimeSync(
    () => loadNotifications({ silent: true }),
    { intervalMs: 8_000 }
  );

  useEffect(() => {
    if (!focusParam) return;
    if (items.length === 0) return;

    const existsInAll = items.some((item) => item.id === focusParam);
    if (!existsInAll) {
      if (focusRefetchedRef.current !== focusParam) {
        focusRefetchedRef.current = focusParam;
        void loadNotifications({ silent: true });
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
  }, [focusParam, items, filter, loadNotifications]);

  useEffect(() => {
    if (!highlightedId) return;
    const timer = window.setTimeout(() => {
      setHighlightedId(null);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [highlightedId]);

  const unreadCount = useMemo(
    () => items.filter((item) => !item.isRead).length,
    [items]
  );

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
      subtitle="Peringatan stok menipis per perumahan, booking, terjual, dan seluruh aktivitas CRUD tim"
      backHref="/"
      backLabel="Kembali ke Perumahan"
      unreadNotifications={unreadCount}
      hideMobileActions
      actions={
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-2">
          <button
            type="button"
            onClick={handleMarkAllRead}
            disabled={unreadCount === 0 || mutating}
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
          spotlight
        >
          <NotificationPreferencesCard collapsible />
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
            disabled={unreadCount === 0 || mutating}
            className="vk-btn w-full justify-center max-lg:!min-h-[42px] max-lg:!px-3 max-lg:!text-[12.5px]"
          >
            <CheckCheck size={15} aria-hidden="true" />
            <span>Tandai Dibaca</span>
          </button>
        </div>

        <RevealCard className="bento-tile bento-span-12 !p-3 sm:!p-3.5" spotlight>
          <div className="bento-chips" role="group" aria-label="Filter notifikasi">
            <button
              type="button"
              className="bento-chip max-lg:!min-h-[40px] max-lg:!px-3 max-lg:!text-[12.5px]"
              aria-pressed={filter === "all"}
              onClick={() => setFilter("all")}
            >
              Semua ({items.length})
            </button>
            <button
              type="button"
              className="bento-chip max-lg:!min-h-[40px] max-lg:!px-3 max-lg:!text-[12.5px]"
              aria-pressed={filter === "unread"}
              onClick={() => setFilter("unread")}
            >
              Belum Dibaca ({unreadCount})
            </button>
            <button
              type="button"
              className="bento-chip max-lg:!min-h-[40px] max-lg:!px-3 max-lg:!text-[12.5px]"
              aria-pressed={filter === "low_stock"}
              onClick={() => setFilter("low_stock")}
            >
              Stok Menipis
            </button>
            <button
              type="button"
              className="bento-chip max-lg:!min-h-[40px] max-lg:!px-3 max-lg:!text-[12.5px]"
              aria-pressed={filter === "sales"}
              onClick={() => setFilter("sales")}
            >
              Booking &amp; Terjual
            </button>
            <button
              type="button"
              className="bento-chip max-lg:!min-h-[40px] max-lg:!px-3 max-lg:!text-[12.5px]"
              aria-pressed={filter === "crud"}
              onClick={() => setFilter("crud")}
            >
              Aktivitas CRUD
            </button>
          </div>
          {actionMsg ? (
            <div className="bento-banner bento-banner--ok" role="status">
              <span>{actionMsg}</span>
            </div>
          ) : null}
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
              ? "Belum ada peringatan stok menipis atau konfirmasi unit terjual yang tercatat."
              : "Semua notifikasi pada kategori filter ini sudah dibaca atau belum tersedia."}
          </p>
          <div className="flex flex-wrap gap-2 max-lg:justify-end">
            {filter !== "all" ? (
              <button
                type="button"
                onClick={() => setFilter("all")}
                className="vk-btn"
              >
                Tampilkan Semua
              </button>
            ) : null}
            <Link href="/" className="vk-btn vk-btn--primary">
              Buka Katalog Perumahan
            </Link>
          </div>
        </section>
      ) : (
        <div className="mt-3 space-y-3">
          {unreadCards.length > 0 ? (
            <RevealSection className="bento-grid" refreshKey={filter}>
              {unreadCards.map((item) => {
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
              <RevealCard className="bento-tile bento-span-12 !p-3.5 sm:!p-4" spotlight>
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
