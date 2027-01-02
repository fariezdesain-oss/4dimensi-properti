"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Clock, Home, RefreshCw } from "lucide-react";
import { usePageLoading } from "@/components/loading/GlobalLoadingProvider";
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
import { useRealtimeSync } from "@/lib/use-realtime-sync";

type HistoryFilter =
  | "all"
  | "sold"
  | "undo_sold"
  | "booked"
  | "undo_booked"
  | "mutation";
type DateRangePreset = "7d" | "30d" | "all" | "custom";

export interface HistoryItem {
  id: string;
  action:
    | "create"
    | "update"
    | "delete"
    | "sold"
    | "undo_sold"
    | "booked"
    | "undo_booked";
  entityType: "project" | "unit" | "payment" | "photo" | "developer" | "mcp";
  entityId: string;
  actorName: string;
  summary: string;
  createdAt: string;
  href?: string | null;
  hrefLabel?: string | null;
}

const INITIAL_WEEKLY_SERIES = [
  { label: "Minggu 1", total: 0, sold: 0, booked: 0 },
  { label: "Minggu 2", total: 0, sold: 0, booked: 0 },
  { label: "Minggu 3", total: 0, sold: 0, booked: 0 },
  { label: "Minggu 4", total: 0, sold: 0, booked: 0 },
];

const FILTER_CHIPS: Array<{ value: HistoryFilter; label: string }> = [
  { value: "all", label: "Semua" },
  { value: "mutation", label: "Perubahan Data" },
  { value: "sold", label: "Unit Terjual" },
  { value: "undo_sold", label: "Batal Terjual" },
  { value: "booked", label: "Unit Dibooking" },
  { value: "undo_booked", label: "Batal Booking" },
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
  if (action === "booked") {
    return {
      label: "Unit Dibooking",
      className: "bento-badge bento-badge--warn",
    };
  }
  if (action === "undo_booked") {
    return {
      label: "Batal Booking",
      className: "bento-badge bento-badge--subsidi",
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
  const [weeklyTotals, setWeeklyTotals] = useState({ sold: 0, booked: 0 });
  const [loading, setLoading] = useState(true);
  usePageLoading(loading, "Memuat riwayat...");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const seqRef = useRef(0);
  const chartMounted = useSyncExternalStore(
    subscribeMounted,
    getMountedSnapshot,
    getMountedServerSnapshot
  );

  const loadHistory = useCallback(
    async (
      activeFilter: HistoryFilter,
      activeFrom: string,
      activeTo: string,
      options?: { silent?: boolean }
    ) => {
      const silent = options?.silent === true;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const seq = ++seqRef.current;

      if (!silent) {
        setLoading(true);
        setErrorMsg(null);
      }
      try {
        const params = new URLSearchParams({ type: activeFilter });
        if (activeFrom) params.set("from", activeFrom);
        if (activeTo) params.set("to", activeTo);
        const res = await fetch(`/api/history?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (seq !== seqRef.current) return;
        const data = (await res.json()) as {
          items?: HistoryItem[];
          weeklySales?: Array<{
            label: string;
            total: number;
            sold?: number;
            booked?: number;
          }>;
          weeklyTotals?: { sold: number; booked: number };
          error?: string;
        };
        if (seq !== seqRef.current) return;
        if (!res.ok) {
          if (!silent) {
            setErrorMsg(
              data.error ??
                "Gagal memuat riwayat aktivitas. Tekan Muat Ulang untuk mencoba kembali."
            );
          }
          return;
        }
        setItems(data.items ?? []);
        if (data.weeklySales && data.weeklySales.length > 0) {
          const normalized = data.weeklySales.map((point) => ({
            label: point.label,
            total: point.total,
            sold: point.sold ?? point.total,
            booked: point.booked ?? 0,
          }));
          setWeeklySales(normalized);
          if (data.weeklyTotals) {
            setWeeklyTotals(data.weeklyTotals);
          } else {
            setWeeklyTotals({
              sold: normalized.reduce((sum, p) => sum + p.sold, 0),
              booked: normalized.reduce((sum, p) => sum + p.booked, 0),
            });
          }
        }
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        if (seq !== seqRef.current) return;
        if (!silent) {
          setErrorMsg(
            "Koneksi terputus saat mengambil linimasa. Tekan Muat Ulang untuk mencoba kembali."
          );
        }
      } finally {
        if (!silent && seq === seqRef.current) {
          setLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadHistory(filter, dateFrom, dateTo);
    }, 0);
    return () => {
      window.clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [filter, dateFrom, dateTo, loadHistory]);

  useRealtimeSync(
    () => loadHistory(filter, dateFrom, dateTo, { silent: true }),
    { intervalMs: 15_000 }
  );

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
        <Link
          href="/"
          className="vk-btn vk-btn--primary shrink-0 w-full justify-center lg:w-auto"
        >
          <Home aria-hidden="true" />
          <span>Kembali ke Properti</span>
        </Link>
      }
    >
      <div className="bento-grid">
        <RevealSection className="bento-span-7">
          <RevealCard className="bento-tile">
            <div className="bento-tile-head flex-wrap gap-2">
              <div className="min-w-0 flex-1">
                <h2 className="bento-tile-title">
                  Unit Terjual &amp; Dibooking per Minggu (4 Minggu Terakhir)
                </h2>
                <p className="bento-muted">
                  Angka bersih otomatis menyesuaikan terjual, dibooking, batal
                  jual, dan batal booking.
                </p>
              </div>
              <span className="bento-badge bento-badge--subsidi shrink-0">
                Data Langsung
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[12px]">
              <span
                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-semibold"
                style={{
                  borderColor: "var(--vk-color-primary-soft)",
                  backgroundColor: "var(--vk-color-primary-soft)",
                  color: "var(--vk-color-primary-text)",
                }}
              >
                <span
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: "var(--vk-color-primary-text)" }}
                  aria-hidden="true"
                />
                <span>Terjual: {weeklyTotals.sold} unit</span>
              </span>
              <span
                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-semibold"
                style={{
                  borderColor: "var(--vk-color-accent-soft)",
                  backgroundColor: "var(--vk-color-accent-soft)",
                  color: "var(--vk-color-accent-text)",
                }}
              >
                <span
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: "var(--vk-color-accent-text)" }}
                  aria-hidden="true"
                />
                <span>Dibooking: {weeklyTotals.booked} unit</span>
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
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--vk-color-surface)",
                        borderColor: "var(--vk-color-border)",
                        color: "var(--vk-color-text)",
                        borderRadius: "10px",
                      }}
                      labelStyle={{ color: "var(--vk-color-text)", fontWeight: 600 }}
                    />
                    <Bar
                      dataKey="sold"
                      name="Terjual"
                      fill="var(--vk-color-primary)"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={36}
                    />
                    <Bar
                      dataKey="booked"
                      name="Dibooking"
                      fill="#D97706"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={36}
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

