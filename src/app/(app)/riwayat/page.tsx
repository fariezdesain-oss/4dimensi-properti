"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Bell, Clock, Home, RefreshCw } from "lucide-react";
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

type HistoryFilter = "all" | "sold" | "undo_sold" | "mutation";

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
  const [filter, setFilter] = useState<HistoryFilter>("all");
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [weeklySales, setWeeklySales] = useState(INITIAL_WEEKLY_SERIES);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const chartMounted = useSyncExternalStore(
    subscribeMounted,
    getMountedSnapshot,
    getMountedServerSnapshot
  );

  const loadHistory = useCallback(async (activeFilter: HistoryFilter) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/history?type=${encodeURIComponent(activeFilter)}`,
        { cache: "no-store" }
      );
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
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadHistory(filter);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [filter, loadHistory]);

  const filteredItems = items;

  return (
    <AppShell
      title="Riwayat Aktivitas & Terjual"
      subtitle="Jejak siapa yang menginput data, memperbarui harga, dan mengonfirmasi unit terjual"
      actions={
        <>
          <Link href="/notifikasi" className="vk-btn">
            <Bell aria-hidden="true" />
            <span>Notifikasi</span>
          </Link>
          <Link href="/" className="vk-btn vk-btn--primary">
            <Home aria-hidden="true" />
            <span>Kembali ke Perumahan</span>
          </Link>
        </>
      }
    >
      <div className="bento-grid">
        <RevealSection className="bento-span-7">
          <RevealCard className="bento-tile">
            <div className="bento-tile-head">
              <div>
                <h2 className="bento-tile-title">
                  Unit Terjual per Minggu (4 Minggu Terakhir)
                </h2>
                <p className="bento-muted">
                  Ringkasan konfirmasi terjual seluruh tim sales.
                </p>
              </div>
              <span className="bento-badge bento-badge--subsidi">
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
          <RevealCard className="bento-tile">
            <div className="bento-tile-head">
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Clock aria-hidden="true" color="var(--vk-color-primary)" />
                <h2 className="bento-tile-title">Linimasa Terbaru</h2>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span className="bento-muted">
                  Menampilkan {filteredItems.length} catatan
                </span>
                <button
                  type="button"
                  onClick={() => void loadHistory(filter)}
                  className="vk-btn"
                  disabled={loading}
                >
                  <RefreshCw aria-hidden="true" />
                  <span>Muat Ulang</span>
                </button>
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
                    onClick={() => void loadHistory(filter)}
                    className="vk-btn"
                  >
                    Muat Ulang
                  </button>
                </div>
              </div>
            ) : null}

            {!loading && !errorMsg && filteredItems.length === 0 ? (
              <div className="bento-state" data-state="empty">
                <strong>Belum Ada Riwayat untuk Filter Ini</strong>
                <p className="bento-muted">
                  Riwayat akan muncul otomatis setelah tim sales menambah
                  perumahan, memperbarui unit, atau menandai unit terjual.
                </p>
              </div>
            ) : null}

            {!loading && !errorMsg && filteredItems.length > 0 ? (
              <div>
                {filteredItems.map((item) => {
                  const badge = getActionBadge(item.action);
                  return (
                    <div key={item.id} className="bento-row">
                      <div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                            flexWrap: "wrap",
                          }}
                        >
                          <span className={badge.className}>
                            {badge.label}
                          </span>
                          <strong>{item.actorName}</strong>
                          <span className="bento-muted">
                            {formatDateTimeId(item.createdAt)}
                          </span>
                        </div>
                        <p className="bento-muted" style={{ marginTop: 4 }}>
                          {item.summary}
                        </p>
                      </div>
                      {item.href ? (
                        <Link href={item.href} className="vk-btn">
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

