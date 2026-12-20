"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Clock, Home, RefreshCw } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell } from "@/components/layout/AppShell";
import { RevealCard, RevealSection } from "@/components/motion";
import { formatDateTimeId } from "@/lib/format";
import {
  getDefaultLast7DaysRange,
  getLastNDaysRange,
} from "@/lib/history-range";

type HistoryFilter = "all" | "sold" | "undo_sold" | "mutation";
type DateRangePreset = "7d" | "30d" | "all" | "custom";

export interface HistoryItem {
  id: string;
  action: "create" | "update" | "delete" | "sold" | "undo_sold";
  entityType: "project" | "unit" | "payment" | "photo" | "developer" | "mcp";
  entityId: string;
  actorName: string;
  summary: string;
  createdAt: string;
  href?: string | null;
  hrefLabel?: string | null;
}

const INITIAL_WEEKLY_SERIES = [
  { label: "Minggu 1", total: 0 },
  { label: "Minggu 2", total: 0 },
  { label: "Minggu 3", total: 0 },
  { label: "Minggu 4", total: 0 },
];

const FILTER_CHIPS: Array<{ value: HistoryFilter; label: string }> = [
  { value: "all", label: "Semua" },
  { value: "sold", label: "Unit Terjual" },
  { value: "undo_sold", label: "Batal Terjual" },
  { value: "mutation", label: "Perubahan Data" },
];

function getActionBadge(action: HistoryItem["action"]) {
  if (action === "sold") {
    return { label: "Unit Terjual", className: "bento-badge bento-badge--ok" };
  }
  if (action === "undo_sold") {
    return {
      label: "Batal Terjual",
      className: "bento-badge bento-badge--warn",
    };
  }
  if (action === "delete") {
    return {
      label: "Data Dihapus",
      className: "bento-badge bento-badge--danger",
    };
  }
  return {
    label: "Perubahan Data",
    className: "bento-badge bento-badge--subsidi",
  };
}

const subscribeMounted = () => () => {};
const getMountedSnapshot = () => true;
const getMountedServerSnapshot = () => false;

export default function RiwayatPage() {
  const initialRange = getDefaultLast7DaysRange();
  const [filter, setFilter] = useState<HistoryFilter>("all");
  const [datePreset, setDatePreset] = useState<DateRangePreset>("7d");
  const [dateFrom, setDateFrom] = useState(initialRange.from);
  const [dateTo, setDateTo] = useState(initialRange.to);
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [weeklySales, setWeeklySales] = useState(INITIAL_WEEKLY_SERIES);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const chartMounted = useSyncExternalStore(
    subscribeMounted,
    getMountedSnapshot,
    getMountedServerSnapshot
  );

  const loadHistory = useCallback(
    async (activeFilter: HistoryFilter, activeFrom: string, activeTo: string) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const params = new URLSearchParams({ type: activeFilter });
        if (activeFrom) params.set("from", activeFrom);
        if (activeTo) params.set("to", activeTo);
        const res = await fetch(`/api/history?${params.toString()}`, {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          items?: HistoryItem[];
          weeklySales?: Array<{ label: string; total: number }>;
          error?: string;
        };
        if (!res.ok) {
          setErrorMsg(
            data.error ??
              "Gagal memuat riwayat aktivitas. Tekan Muat Ulang untuk mencoba kembali."
          );
          return;
        }
        setItems(data.items ?? []);
        if (data.weeklySales && data.weeklySales.length > 0) {
          setWeeklySales(data.weeklySales);
        }
      } catch {
        setErrorMsg(
          "Koneksi terputus saat mengambil linimasa. Tekan Muat Ulang untuk mencoba kembali."
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadHistory(filter, dateFrom, dateTo);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [filter, dateFrom, dateTo, loadHistory]);

  function applyDatePreset(preset: Exclude<DateRangePreset, "custom">) {
    setDatePreset(preset);
    if (preset === "7d") {
      const range = getDefaultLast7DaysRange();
      setDateFrom(range.from);
      setDateTo(range.to);
    } else if (preset === "30d") {
      const range = getLastNDaysRange(30);
      setDateFrom(range.from);
      setDateTo(range.to);
    } else {
      setDateFrom("");
      setDateTo("");
    }
  }

  const filteredItems = items;

  return (
    <AppShell
      title="Riwayat Aktivitas & Terjual"
      subtitle="Jejak siapa yang menginput data, memperbarui harga, dan mengonfirmasi unit terjual"
      actions={
        <Link href="/" className="vk-btn vk-btn--primary shrink-0">
          <Home aria-hidden="true" />
          <span>Kembali ke Perumahan</span>
        </Link>
      }
    >
      <div className="bento-grid">
        <RevealSection className="bento-span-7">
          <RevealCard className="bento-tile">
            <div className="bento-tile-head flex-wrap gap-2">
              <div className="min-w-0 flex-1">
                <h2 className="bento-tile-title">
                  Unit Terjual per Minggu (4 Minggu Terakhir)
                </h2>
                <p className="bento-muted">
                  Ringkasan konfirmasi terjual seluruh tim sales.
                </p>
              </div>
              <span className="bento-badge bento-badge--subsidi shrink-0">
                Data Langsung
              </span>
            </div>

            <div style={{ width: "100%", height: 220 }}>
              {chartMounted ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={weeklySales}
                    margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--vk-color-border)"
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 12, fill: "var(--vk-color-muted)" }}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 12, fill: "var(--vk-color-muted)" }}
                    />
                    <Tooltip />
                    <Bar
                      dataKey="total"
                      name="Unit Terjual"
                      fill="var(--vk-chart-1)"
                      radius={[8, 8, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div
                  className="bento-banner bento-banner--info"
                  data-state="loading"
                >
                  <span>Menyiapkan grafik mingguan...</span>
                </div>
              )}
            </div>
          </RevealCard>
        </RevealSection>

        <RevealSection className="bento-span-5">
          <RevealCard className="bento-tile bento-tile--ink">
            <span className="bento-badge bento-badge--ink">Filter Riwayat</span>
            <h2 className="bento-tile-title" style={{ color: "#FFFFFF" }}>
              Saring Berdasarkan Jenis Aksi
            </h2>

            <div
              className="bento-chips"
              role="group"
              aria-label="Filter riwayat aktivitas"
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

            <p className="bento-muted" style={{ marginTop: "auto" }}>
              Setiap perubahan dicatat otomatis dari sesi login aktif masing
              masing sales tanpa menampilkan data pembeli.
            </p>
          </RevealCard>
        </RevealSection>

        <RevealSection className="bento-span-12">
          <RevealCard
            className="bento-tile min-w-0 overflow-hidden"
            hoverY={0}
            hoverScale={1}
            spotlight={false}
          >
            <div className="flex min-w-0 items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <Clock
                  size={18}
                  className="shrink-0"
                  aria-hidden="true"
                  color="var(--vk-color-primary)"
                />
                <h2 className="bento-tile-title truncate">Linimasa Terbaru</h2>
              </div>
              <button
                type="button"
                onClick={() => void loadHistory(filter, dateFrom, dateTo)}
                className="vk-btn shrink-0 !min-h-[34px] !px-2.5 !text-[12px]"
                disabled={loading}
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span>Muat Ulang</span>
              </button>
            </div>

            <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] p-2.5">
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                <div
                  className="flex flex-wrap items-center gap-1.5"
                  role="group"
                  aria-label="Preset rentang tanggal linimasa"
                >
                  {(
                    [
                      { value: "7d", label: "7 Hari Terakhir" },
                      { value: "30d", label: "30 Hari" },
                      { value: "all", label: "Semua" },
                    ] as const
                  ).map((preset) => (
                    <button
                      key={preset.value}
                      type="button"
                      className="bento-chip !min-h-[30px] !px-2.5 !text-[12px]"
                      aria-pressed={datePreset === preset.value}
                      onClick={() => applyDatePreset(preset.value)}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <span className="bento-muted shrink-0 !text-[12px]">
                  {filteredItems.length} catatan
                </span>
              </div>

              <div className="grid w-full min-w-0 grid-cols-1 gap-2 min-[380px]:grid-cols-2">
                <div className="flex min-w-0 flex-col gap-1">
                  <label
                    htmlFor="history-date-from"
                    className="text-[11.5px] font-semibold text-[var(--vk-color-muted)]"
                  >
                    Dari Tanggal
                  </label>
                  <input
                    id="history-date-from"
                    type="date"
                    className="bento-input w-full min-w-0 !min-h-[36px] !px-2.5 !py-1 !text-[12.5px]"
                    value={dateFrom}
                    max={dateTo || undefined}
                    onChange={(e) => {
                      setDateFrom(e.target.value);
                      setDatePreset("custom");
                    }}
                  />
                </div>
                <div className="flex min-w-0 flex-col gap-1">
                  <label
                    htmlFor="history-date-to"
                    className="text-[11.5px] font-semibold text-[var(--vk-color-muted)]"
                  >
                    Sampai Tanggal
                  </label>
                  <input
                    id="history-date-to"
                    type="date"
                    className="bento-input w-full min-w-0 !min-h-[36px] !px-2.5 !py-1 !text-[12.5px]"
                    value={dateTo}
                    min={dateFrom || undefined}
                    onChange={(e) => {
                      setDateTo(e.target.value);
                      setDatePreset("custom");
                    }}
                  />
                </div>
              </div>
            </div>

            {loading ? (
              <div
                className="bento-banner bento-banner--info"
                data-state="loading"
                role="status"
              >
                <span>
                  Mengambil jejak pembaruan dan konfirmasi terjual dari server...
                </span>
              </div>
            ) : null}

            {errorMsg ? (
              <div
                className="bento-tile bento-tile--warm"
                data-state="error"
                role="alert"
              >
                <h3 className="bento-tile-title">Gagal Memuat Riwayat</h3>
                <p className="bento-muted">{errorMsg}</p>
                <div>
                  <button
                    type="button"
                    onClick={() => void loadHistory(filter, dateFrom, dateTo)}
                    className="vk-btn"
                  >
                    Muat Ulang
                  </button>
                </div>
              </div>
            ) : null}

            {!loading && !errorMsg && filteredItems.length === 0 ? (
              <div className="bento-state" data-state="empty">
                <strong>Belum Ada Riwayat pada Rentang Ini</strong>
                <p className="bento-muted">
                  Coba ubah rentang tanggal atau pilih filter{" "}
                  <strong>Semua</strong> untuk melihat catatan lainnya.
                </p>
              </div>
            ) : null}

            {!loading && !errorMsg && filteredItems.length > 0 ? (
              <div className="min-w-0">
                {filteredItems.map((item) => {
                  const badge = getActionBadge(item.action);
                  return (
                    <div
                      key={item.id}
                      className="flex min-w-0 flex-col gap-2 border-b border-[var(--vk-color-border)] py-3 last:border-b-0 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                          <span className={`${badge.className} shrink-0`}>
                            {badge.label}
                          </span>
                          <strong className="truncate text-[13.5px]">
                            {item.actorName}
                          </strong>
                          <span className="bento-muted !text-[12px]">
                            {formatDateTimeId(item.createdAt)}
                          </span>
                        </div>
                        <p className="bento-muted mt-1 break-words !text-[12.5px] leading-snug">
                          {item.summary}
                        </p>
                      </div>
                      {item.href ? (
                        <Link
                          href={item.href}
                          className="vk-btn shrink-0 self-start sm:self-center !min-h-[34px] !px-3 !text-[12.5px]"
                        >
                          {item.hrefLabel ?? "Lihat"}
                        </Link>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : null}
          </RevealCard>
        </RevealSection>
      </div>
    </AppShell>
  );
}

