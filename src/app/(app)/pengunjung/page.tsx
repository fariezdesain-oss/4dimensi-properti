"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  Globe,
  Monitor,
  RefreshCw,
  SlidersHorizontal,
  Smartphone,
  Tablet,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { usePageLoading } from "@/components/loading/GlobalLoadingProvider";
import {
  CollapsibleMotion,
  CountUpNumber,
  RevealCard,
  RevealSection,
} from "@/components/motion";
import { formatDateTimeId } from "@/lib/format";
import type {
  OwnerVisitorListItem,
  OwnerVisitorReport,
  VisitorDeviceType,
} from "@/lib/public-visits";
import { useRealtimeSync } from "@/lib/use-realtime-sync";

type LinkTypeFilter = "all" | "catalog" | "project";
type DatePreset = "today" | "7d" | "30d" | "all" | "custom";

const TYPE_CHIPS: Array<{ value: LinkTypeFilter; label: string }> = [
  { value: "all", label: "Semua" },
  { value: "catalog", label: "Link Katalog" },
  { value: "project", label: "Link Detail" },
];

const DATE_PRESETS: Array<{ value: DatePreset; label: string }> = [
  { value: "today", label: "Hari Ini" },
  { value: "7d", label: "7 Hari" },
  { value: "30d", label: "30 Hari" },
  { value: "all", label: "Semua" },
  { value: "custom", label: "Kustom" },
];

function getDeviceMeta(deviceType: VisitorDeviceType): {
  label: string;
  Icon: typeof Smartphone;
} {
  switch (deviceType) {
    case "mobile":
      return { label: "HP", Icon: Smartphone };
    case "tablet":
      return { label: "Tablet", Icon: Tablet };
    case "desktop":
      return { label: "PC", Icon: Monitor };
    default:
      return { label: "Perangkat", Icon: Globe };
  }
}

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
  const start = new Date(Date.UTC(y, m - 1, d - Math.max(0, Math.trunc(days) - 1)));
  const from = `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, "0")}-${String(start.getUTCDate()).padStart(2, "0")}`;
  return { from, to: today };
}

function getRangeForPreset(preset: DatePreset): { from: string; to: string } {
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

function formatDeviceSummary(item: OwnerVisitorListItem): string {
  const { label } = getDeviceMeta(item.deviceType);
  return `${label} · ${item.osName} · ${item.browserName}`;
}

export default function PengunjungPage() {
  const initialRange = getRangeForPreset("today");
  const [linkTypeFilter, setLinkTypeFilter] = useState<LinkTypeFilter>("all");
  const [datePreset, setDatePreset] = useState<DatePreset>("today");
  const [dateFrom, setDateFrom] = useState(initialRange.from);
  const [dateTo, setDateTo] = useState(initialRange.to);
  const [selectedTargetKey, setSelectedTargetKey] = useState("");
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [report, setReport] = useState<OwnerVisitorReport | null>(null);
  const [loading, setLoading] = useState(true);
  usePageLoading(loading, "Memuat data pengunjung...");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const seqRef = useRef(0);

  const loadVisitors = useCallback(
    async (options?: { silent?: boolean }) => {
      const silent = options?.silent ?? false;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const seq = ++seqRef.current;

      if (!silent) {
        setLoading(true);
        setErrorMsg(null);
      }

      const params = new URLSearchParams();
      params.set("type", linkTypeFilter);
      if (datePreset !== "all") {
        if (dateFrom) params.set("from", dateFrom);
        if (dateTo) params.set("to", dateTo);
      }
      if (selectedTargetKey) {
        params.set("targetKey", selectedTargetKey);
      }
      params.set("limit", "100");

      try {
        const res = await fetch(`/api/visitors?${params.toString()}`, {
          cache: "no-store",
          credentials: "include",
          signal: controller.signal,
        });
        if (seq !== seqRef.current) return;
        const data = (await res.json()) as OwnerVisitorReport & {
          error?: string;
        };
        if (seq !== seqRef.current) return;
        if (!res.ok) {
          if (!silent) {
            setErrorMsg(data.error ?? "Gagal memuat data pengunjung.");
          }
          return;
        }
        setReport(data);
        setErrorMsg(null);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        if (seq !== seqRef.current) return;
        if (!silent) {
          setErrorMsg(
            "Koneksi terputus saat memuat data pengunjung. Silakan coba lagi."
          );
        }
      } finally {
        if (!silent && seq === seqRef.current) {
          setLoading(false);
        }
      }
    },
    [linkTypeFilter, datePreset, dateFrom, dateTo, selectedTargetKey]
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadVisitors();
    }, 0);
    return () => {
      window.clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [loadVisitors]);

  useRealtimeSync(() => loadVisitors({ silent: true }), {
    intervalMs: 30_000,
  });

  function handleSelectPreset(preset: DatePreset) {
    setDatePreset(preset);
    if (preset === "custom") return;
    const nextRange = getRangeForPreset(preset);
    setDateFrom(nextRange.from);
    setDateTo(nextRange.to);
  }

  const summary = report?.summary ?? {
    todayCount: 0,
    rangeTotal: 0,
    catalogCount: 0,
    projectCount: 0,
    mobileCount: 0,
    desktopCount: 0,
    otherDeviceCount: 0,
  };
  const items = report?.items ?? [];
  const linkOptions = report?.links ?? [];
  const rangeLabel =
    datePreset === "today"
      ? "Hari ini (WIB)"
      : datePreset === "7d"
        ? "7 hari terakhir"
        : datePreset === "30d"
          ? "30 hari terakhir"
          : datePreset === "all"
            ? "Seluruh riwayat"
            : dateFrom && dateTo
              ? `${dateFrom} s.d. ${dateTo}`
              : "Rentang kustom";

  const activeTypeLabel =
    TYPE_CHIPS.find((c) => c.value === linkTypeFilter)?.label ?? "Semua";

  function renderFilterControls(idPrefix: string) {
    return (
      <>
        <div
          className="flex flex-wrap items-center justify-end lg:justify-start gap-1.5"
          role="group"
          aria-label="Filter jenis link publik"
        >
          {TYPE_CHIPS.map((chip) => {
            const active = linkTypeFilter === chip.value;
            return (
              <button
                key={chip.value}
                type="button"
                onClick={() => {
                  setLinkTypeFilter(chip.value);
                  setSelectedTargetKey("");
                }}
                aria-pressed={active}
                className={`vk-btn min-h-[44px] sm:min-h-[38px]${active ? " vk-btn--primary" : ""}`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        <div
          className="flex flex-wrap items-center justify-end lg:justify-start gap-1.5"
          role="group"
          aria-label="Filter rentang tanggal kunjungan"
        >
          {DATE_PRESETS.map((preset) => {
            const active = datePreset === preset.value;
            return (
              <button
                key={preset.value}
                type="button"
                onClick={() => handleSelectPreset(preset.value)}
                aria-pressed={active}
                className={`vk-btn min-h-[44px] sm:min-h-[36px] !text-[13px]${active ? " vk-btn--primary" : ""}`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {datePreset === "custom" ? (
            <>
              <div className="bento-field">
                <label className="bento-label" htmlFor={`${idPrefix}-from`}>
                  Dari Tanggal
                </label>
                <input
                  id={`${idPrefix}-from`}
                  type="date"
                  className="bento-input"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                />
              </div>
              <div className="bento-field">
                <label className="bento-label" htmlFor={`${idPrefix}-to`}>
                  Sampai Tanggal
                </label>
                <input
                  id={`${idPrefix}-to`}
                  type="date"
                  className="bento-input"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                />
              </div>
            </>
          ) : null}

          <div className="bento-field">
            <label className="bento-label" htmlFor={`${idPrefix}-link`}>
              Filter Link Spesifik
            </label>
            <select
              id={`${idPrefix}-link`}
              className="bento-select"
              value={selectedTargetKey}
              onChange={(e) => setSelectedTargetKey(e.target.value)}
            >
              <option value="">Semua Link Saya</option>
              {linkOptions.map((opt) => (
                <option key={opt.targetKey} value={opt.targetKey}>
                  {opt.linkType === "catalog" ? "Katalog" : "Detail"}:{" "}
                  {opt.label} ({opt.visitCount})
                </option>
              ))}
            </select>
          </div>
        </div>

        <p className="bento-hint !m-0">
          Data kunjungan hanya terlihat oleh akun Anda. 1 perangkat yang membuka
          link yang sama di hari yang sama (WIB) tetap dihitung 1 kunjungan.
          Alamat IP disamarkan untuk menjaga privasi pengunjung.
        </p>
      </>
    );
  }

  return (
    <AppShell
      title="Pengunjung"
      subtitle="Rekap kunjungan link publik milik akun Anda"
      actions={
        <button
          type="button"
          className="vk-btn ml-auto lg:ml-0"
          onClick={() => void loadVisitors()}
          disabled={loading}
        >
          <RefreshCw size={15} aria-hidden="true" />
          <span>Muat Ulang</span>
        </button>
      }
    >
      <div className="flex flex-col gap-4">
        <RevealSection className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <RevealCard staggerIndex={0} staggerColumns={4} className="bento-tile flex flex-col gap-1">
            <span className="bento-muted !text-[12px]">Hari Ini (WIB)</span>
            <strong className="bento-num font-serif text-[26px] leading-tight">
              {loading && !report ? "..." : <CountUpNumber value={summary.todayCount} />}
            </strong>
            <span className="bento-muted !text-[11.5px] truncate">
              {report?.todayWib ?? "1 perangkat/link/hari"}
            </span>
          </RevealCard>

          <RevealCard staggerIndex={1} staggerColumns={4} className="bento-tile flex flex-col gap-1">
            <span className="bento-muted !text-[12px]">Total Periode</span>
            <strong className="bento-num font-serif text-[26px] leading-tight">
              {loading && !report ? "..." : <CountUpNumber value={summary.rangeTotal} />}
            </strong>
            <span className="bento-muted !text-[11.5px] truncate">
              {rangeLabel}
            </span>
          </RevealCard>

          <RevealCard staggerIndex={2} staggerColumns={4} className="bento-tile flex flex-col gap-1">
            <span className="bento-muted !text-[12px]">Link Katalog</span>
            <strong className="bento-num font-serif text-[26px] leading-tight">
              {loading && !report ? "..." : <CountUpNumber value={summary.catalogCount} />}
            </strong>
            <span className="bento-muted !text-[11.5px] truncate">
              Termasuk klik detail di katalog
            </span>
          </RevealCard>

          <RevealCard staggerIndex={3} staggerColumns={4} className="bento-tile flex flex-col gap-1">
            <span className="bento-muted !text-[12px]">Link Detail</span>
            <strong className="bento-num font-serif text-[26px] leading-tight">
              {loading && !report ? "..." : <CountUpNumber value={summary.projectCount} />}
            </strong>
            <span className="bento-muted !text-[11.5px] truncate">
              Tautan detail properti
            </span>
          </RevealCard>
        </RevealSection>

        <RevealSection>
          <RevealCard className="bento-tile">
            {/* Header dan panel minimize dibungkus 1 container agar bebas gap 10px bawaan .bento-tile */}
            <div className="flex flex-col lg:hidden">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <strong className="block text-[14px] truncate">Filter</strong>
                  <span className="block bento-muted !text-[12px] truncate">
                    {activeTypeLabel} · {rangeLabel}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileFilterOpen((prev) => !prev)}
                  aria-expanded={mobileFilterOpen}
                  aria-controls="visitor-mobile-filter-panel"
                  className="vk-btn min-h-[44px] shrink-0"
                >
                  <SlidersHorizontal size={15} aria-hidden="true" />
                  <span>{mobileFilterOpen ? "Tutup Filter" : "Filter"}</span>
                  <ChevronDown
                    size={15}
                    aria-hidden="true"
                    className={`transition-transform duration-300 motion-reduce:transition-none ${
                      mobileFilterOpen ? "rotate-180" : "rotate-0"
                    }`}
                  />
                </button>
              </div>

              <CollapsibleMotion
                open={mobileFilterOpen}
                id="visitor-mobile-filter-panel"
                innerClassName="pt-3"
              >
                <div className="flex flex-col gap-3 pt-3 border-t border-[var(--vk-color-border)]">
                  {renderFilterControls("visitor-mobile")}
                </div>
              </CollapsibleMotion>
            </div>

            {/* Desktop (>= lg) selalu terbuka */}
            <div className="hidden lg:flex lg:flex-col lg:gap-3">
              {renderFilterControls("visitor-desktop")}
            </div>
          </RevealCard>
        </RevealSection>

        <RevealSection>
          <RevealCard className="bento-tile flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Users size={18} aria-hidden="true" />
                <h2 className="bento-tile-title !m-0">Daftar Kunjungan</h2>
              </div>
              <span className="bento-muted !text-[12.5px] bento-num">
                {items.length} baris ditampilkan
              </span>
            </div>

            {loading && !report ? (
              <div
                className="bento-banner bento-banner--info"
                data-state="loading"
                role="status"
              >
                <span>Memuat data pengunjung link publik...</span>
              </div>
            ) : errorMsg ? (
              <div
                className="bento-banner bento-banner--err flex flex-wrap items-center justify-between gap-2"
                data-state="error"
                role="alert"
              >
                <span>{errorMsg}</span>
                <button
                  type="button"
                  className="vk-btn min-h-[44px] sm:min-h-[36px]"
                  onClick={() => void loadVisitors()}
                >
                  Coba Lagi
                </button>
              </div>
            ) : items.length === 0 ? (
              <div
                className="rounded-xl border border-dashed border-[var(--vk-color-border)] p-6 text-center flex flex-col items-center gap-2"
                data-state="empty"
              >
                <Users size={24} aria-hidden="true" className="opacity-60" />
                <strong className="text-[14.5px]">
                  Belum ada pengunjung pada periode ini
                </strong>
                <p className="bento-muted !text-[13px] max-w-[440px]">
                  Bagikan link publik katalog atau detail properti Anda. Setiap
                  akses pertama dari HP atau PC akan otomatis tercatat di sini.
                </p>
              </div>
            ) : (
              <>
                {/* Tampilan kartu mobile (< md) */}
                <div className="flex flex-col gap-2.5 md:hidden">
                  {items.map((item) => {
                    const { Icon } = getDeviceMeta(item.deviceType);
                    return (
                      <article
                        key={item.id}
                        className="rounded-xl border border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] p-3 flex flex-col gap-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span
                            className={`bento-badge ${
                              item.linkType === "catalog"
                                ? "bento-badge--subsidi"
                                : "bento-badge--komersil"
                            }`}
                          >
                            {item.linkType === "catalog"
                              ? "Katalog"
                              : "Detail Properti"}
                          </span>
                          <span className="bento-muted !text-[11.5px] bento-num">
                            {formatDateTimeId(item.firstVisitedAt)}
                          </span>
                        </div>

                        <strong className="text-[14px] break-words">
                          {item.linkLabel}
                        </strong>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[var(--vk-color-muted)]">
                          <span className="inline-flex items-center gap-1.5">
                            <Icon size={14} aria-hidden="true" />
                            <span>{formatDeviceSummary(item)}</span>
                          </span>
                          <span className="bento-num font-mono text-[12px]">
                            {item.ipMasked}
                          </span>
                        </div>

                        {item.hitCount > 1 ? (
                          <div>
                            <span className="bento-badge bento-badge--ok">
                              Dibuka {item.hitCount}x hari ini
                            </span>
                          </div>
                        ) : null}
                      </article>
                    );
                  })}
                </div>

                {/* Tampilan tabel desktop (>= md) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full border-collapse text-left text-[13.5px]">
                    <thead>
                      <tr className="border-b border-[var(--vk-color-border)] text-[var(--vk-color-muted)] text-[12px]">
                        <th className="py-2.5 pr-3 font-semibold">
                          Waktu Pertama (WIB)
                        </th>
                        <th className="py-2.5 px-3 font-semibold">
                          Link Publik
                        </th>
                        <th className="py-2.5 px-3 font-semibold">Perangkat</th>
                        <th className="py-2.5 px-3 font-semibold">
                          Alamat IP (Mask)
                        </th>
                        <th className="py-2.5 pl-3 font-semibold text-right">
                          Kunjungan Hari Itu
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((item) => {
                        const { Icon } = getDeviceMeta(item.deviceType);
                        return (
                          <tr
                            key={item.id}
                            className="border-b border-[var(--vk-color-border)] last:border-b-0"
                          >
                            <td className="py-3 pr-3 whitespace-nowrap bento-num text-[12.5px]">
                              <div>{formatDateTimeId(item.firstVisitedAt)}</div>
                              <div className="text-[11.5px] text-[var(--vk-color-muted)]">
                                {item.visitDate}
                              </div>
                            </td>
                            <td className="py-3 px-3 min-w-[200px]">
                              <div className="flex flex-col gap-1 items-start">
                                <span
                                  className={`bento-badge ${
                                    item.linkType === "catalog"
                                      ? "bento-badge--subsidi"
                                      : "bento-badge--komersil"
                                  }`}
                                >
                                  {item.linkType === "catalog"
                                    ? "Katalog"
                                    : "Detail Properti"}
                                </span>
                                <span className="font-semibold">
                                  {item.linkLabel}
                                </span>
                              </div>
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5">
                                <Icon size={15} aria-hidden="true" />
                                <span>{formatDeviceSummary(item)}</span>
                              </span>
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap font-mono text-[12.5px]">
                              {item.ipMasked}
                            </td>
                            <td className="py-3 pl-3 whitespace-nowrap text-right">
                              {item.hitCount > 1 ? (
                                <span className="bento-badge bento-badge--ok">
                                  1 unik · {item.hitCount}x buka
                                </span>
                              ) : (
                                <span className="bento-muted !text-[12.5px]">
                                  1 unik
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </RevealCard>
        </RevealSection>
      </div>
    </AppShell>
  );
}
