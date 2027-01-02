"use client";

import { useCallback, useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import {
  CheckCircle2,
  Copy,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { usePageLoading } from "@/components/loading/GlobalLoadingProvider";
import { RevealCard, RevealSection } from "@/components/motion";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import { formatDateTimeId } from "@/lib/format";
import { OFFLINE_MUTATION_MESSAGE, useOnlineStatus } from "@/lib/use-online-status";

interface McpConnectionSummary {
  slug: string;
  keyPrefix: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

interface PengaturanMcpClientProps {
  initialLoaded?: boolean;
  initialConnection?: McpConnectionSummary | null;
}

const READ_ONLY_TOOLS = [
  {
    name: "cari_perumahan",
    desc: "Filter daerah, jenis (Subsidi/Komersil), tipe, status bangunan, pembayaran, dan harga maks.",
  },
  {
    name: "detail_perumahan",
    desc: "Ringkasan perumahan, tautan Google Maps, daftar unit, pembayaran, dan foto sampul.",
  },
  {
    name: "daftar_unit",
    desc: "Menampilkan daftar blok, tipe, status bangunan, harga, dan stok seluruh unit.",
  },
  {
    name: "cek_stok",
    desc: "Mengecek ketersediaan sisa unit terkini berdasarkan perumahan, tipe, atau blok.",
  },
  {
    name: "info_pembayaran",
    desc: "Rincian metode KPR, Cash, atau Tempo lengkap dengan DP, tenor, dan estimasi cicilan.",
  },
  {
    name: "foto_perumahan",
    desc: "Mengambil 1 hingga 5 URL foto thumbnail (~150 KB, w_600) atau full (w_1200) siap kirim ke chat.",
  },
];

const subscribeOrigin = () => () => {};
const getOriginSnapshot = () => window.location.origin;
const getOriginServerSnapshot = () => "https://4dimensi-properti.vercel.app";

export function PengaturanMcpClient({
  initialLoaded = false,
  initialConnection = null,
}: PengaturanMcpClientProps) {
  const isOnline = useOnlineStatus();
  const origin = useSyncExternalStore(
    subscribeOrigin,
    getOriginSnapshot,
    getOriginServerSnapshot
  );
  const [connection, setConnection] = useState<McpConnectionSummary | null>(
    initialConnection ?? null
  );
  const [oneTimeKey, setOneTimeKey] = useState<string | null>(null);

  const [loading, setLoading] = useState(!initialLoaded);
  usePageLoading(loading, "Memuat pengaturan MCP...");
  const [mutating, setMutating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [rotateOpen, setRotateOpen] = useState(false);
  const [revokeOpen, setRevokeOpen] = useState(false);
  const [agentLabel, setAgentLabel] = useState("");
  const [rotateReason, setRotateReason] = useState("Ganti perangkat agent AI");

  const loadConnection = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/mcp-connection", { cache: "no-store" });
      const data = (await res.json()) as {
        connection?: McpConnectionSummary | null;
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(
          data.error ?? "Gagal memuat status jalur MCP pribadi Anda."
        );
        return;
      }
      setConnection(data.connection ?? null);
    } catch {
      setErrorMsg(
        "Gagal terhubung ke server saat memuat jalur MCP. Periksa jaringan lalu coba lagi."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialLoaded) return;
    const timer = window.setTimeout(() => {
      void loadConnection();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [initialLoaded, loadConnection]);

  const endpointUrl = connection ? `${origin}/api/mcp/${connection.slug}` : "";

  async function copyText(text: string, label: string) {
    setErrorMsg(null);
    try {
      await navigator.clipboard.writeText(text);
      setSuccessMsg(`${label} berhasil disalin ke clipboard.`);
    } catch {
      setErrorMsg(
        `Gagal menyalin ${label}. Tekan dan tahan teks di kotak kode untuk menyalin manual.`
      );
    }
  }

  async function handleCreateSubmit(event: FormEvent) {
    event.preventDefault();
    if (!isOnline) {
      setErrorMsg(OFFLINE_MUTATION_MESSAGE);
      setCreateOpen(false);
      return;
    }
    setMutating(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch("/api/mcp-connection", {
        method: "POST",
        cache: "no-store",
      });
      const data = (await res.json()) as {
        connection?: McpConnectionSummary;
        apiKey?: string;
        error?: string;
      };
      if (!res.ok || !data.connection || !data.apiKey) {
        setErrorMsg(
          data.error ?? "Gagal membuat jalur MCP pribadi. Silakan coba lagi."
        );
        return;
      }
      setConnection(data.connection);
      setOneTimeKey(data.apiKey);
      setSuccessMsg(
        "Jalur MCP pribadi berhasil dibuat. Salin API key sekarang karena hanya tampil satu kali."
      );
      setCreateOpen(false);
    } catch {
      setErrorMsg(
        "Koneksi terputus saat membuat jalur MCP. Periksa sinyal lalu coba ulang."
      );
    } finally {
      setMutating(false);
    }
  }

  async function handleRotateSubmit(event: FormEvent) {
    event.preventDefault();
    if (!connection) return;
    if (!isOnline) {
      setErrorMsg(OFFLINE_MUTATION_MESSAGE);
      setRotateOpen(false);
      return;
    }
    setMutating(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch("/api/mcp-connection/rotate", {
        method: "POST",
        cache: "no-store",
      });
      const data = (await res.json()) as {
        connection?: McpConnectionSummary;
        apiKey?: string;
        error?: string;
      };
      if (!res.ok || !data.connection || !data.apiKey) {
        setErrorMsg(
          data.error ?? "Gagal memutar ulang API key MCP. Silakan coba lagi."
        );
        return;
      }
      setConnection(data.connection);
      setOneTimeKey(data.apiKey);
      setSuccessMsg(
        `API key baru berhasil dibuat${rotateReason ? ` (${rotateReason})` : ""}. Key lama langsung dinonaktifkan.`
      );
      setRotateOpen(false);
    } catch {
      setErrorMsg(
        "Gagal memperbarui jalur MCP karena koneksi terputus. Coba ulang."
      );
    } finally {
      setMutating(false);
    }
  }

  async function handleConfirmRevoke() {
    if (!isOnline) {
      setErrorMsg(OFFLINE_MUTATION_MESSAGE);
      setRevokeOpen(false);
      return;
    }
    setMutating(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch("/api/mcp-connection/revoke", {
        method: "POST",
        cache: "no-store",
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "Gagal mencabut jalur MCP.");
        return;
      }
      setConnection(null);
      setOneTimeKey(null);
      setSuccessMsg(
        "Jalur MCP pribadi Anda telah dicabut. Jalur sales lain tetap berjalan normal."
      );
      setRevokeOpen(false);
    } catch {
      setErrorMsg(
        "Koneksi terputus saat mencabut jalur MCP. Periksa jaringan lalu coba lagi."
      );
    } finally {
      setMutating(false);
    }
  }

  return (
    <AppShell
      title="Jalur MCP Saya"
      subtitle="Koneksi read-only pribadi untuk Muse atau agent AI Anda tanpa memengaruhi sales lain"
      backHref="/pengaturan"
      backLabel="Kembali ke Pengaturan"
      actions={
        !loading && !connection ? (
          <button
            type="button"
            className="vk-btn vk-btn--primary w-full justify-center lg:w-auto"
            onClick={() => setCreateOpen(true)}
          >
            <Plus aria-hidden="true" />
            <span>Buat Jalur MCP</span>
          </button>
        ) : null
      }
    >
      <div className="bento-grid">
        {connection ? (
          <RevealSection className="bento-span-7">
            <RevealCard className="bento-tile bento-tile--ink">
              <div className="bento-tile-head">
                <span className="bento-badge bento-badge--ok">
                  <ShieldCheck aria-hidden="true" size={14} />
                  <span>Jalur Aktif</span>
                </span>
                <span className="bento-muted" style={{ fontSize: 12 }}>
                  Terakhir dipakai:{" "}
                  {connection.lastUsedAt
                    ? formatDateTimeId(connection.lastUsedAt)
                    : "Belum pernah dipanggil"}
                </span>
              </div>

              <h2
                className="bento-tile-title"
                style={{ color: "#FFFFFF", fontSize: 20 }}
              >
                Endpoint MCP Pribadi
              </h2>

              <div
                className="bento-code"
                style={{
                  background: "rgba(255,255,255,0.08)",
                  borderColor: "rgba(255,255,255,0.16)",
                  color: "#FFFFFF",
                }}
              >
                {endpointUrl}
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  flexWrap: "wrap",
                }}
              >
                <span className="bento-muted">
                  Awalan Key:{" "}
                  <strong style={{ color: "#FFFFFF" }} className="bento-num">
                    {connection.keyPrefix}...
                  </strong>{" "}
                  (disimpan sebagai hash SHA-256)
                </span>
              </div>

              <div className="mt-1 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                <button
                  type="button"
                  className="vk-btn vk-btn--primary col-span-2 order-1 w-full justify-center sm:order-none sm:w-auto"
                  onClick={() => void copyText(endpointUrl, "URL Jalur MCP")}
                >
                  <Copy aria-hidden="true" />
                  <span>Salin URL Jalur</span>
                </button>
                <button
                  type="button"
                  className="vk-btn order-3 w-full justify-center sm:order-none sm:w-auto"
                  onClick={() => setRotateOpen(true)}
                >
                  <RefreshCw aria-hidden="true" />
                  <span>Buat Ulang Key</span>
                </button>
                <button
                  type="button"
                  className="vk-btn vk-btn--danger order-2 w-full justify-center sm:order-none sm:w-auto"
                  onClick={() => setRevokeOpen(true)}
                >
                  <Trash2 aria-hidden="true" />
                  <span>Cabut Jalur</span>
                </button>
              </div>
            </RevealCard>
          </RevealSection>
        ) : loading ? (
          <RevealSection className="bento-span-7">
            <RevealCard className="bento-tile bento-tile--soft">
              <div className="bento-state" data-state="loading" role="status">
                <KeyRound aria-hidden="true" color="var(--vk-color-primary)" />
                <strong>Memeriksa jalur MCP pribadi...</strong>
                <p className="bento-muted">
                  Memuat status endpoint dan API key Anda dari server.
                </p>
              </div>
            </RevealCard>
          </RevealSection>
        ) : (
          <RevealSection className="bento-span-7">
            <RevealCard className="bento-tile bento-tile--soft">
              <div className="bento-state" data-state="empty">
                <KeyRound aria-hidden="true" color="var(--vk-color-primary)" />
                <strong>Belum ada jalur MCP aktif</strong>
                <p className="bento-muted">
                  Buat jalur MCP pribadi Anda untuk mendapatkan URL unik dan API
                  key read-only. Setiap sales memegang jalur sendiri agar tidak
                  saling mengganggu bila satu key dirotasi atau dicabut.
                </p>
                <button
                  type="button"
                  className="vk-btn vk-btn--primary vk-btn--lg"
                  onClick={() => setCreateOpen(true)}
                >
                  <Plus aria-hidden="true" />
                  <span>Buat Jalur MCP Sekarang</span>
                </button>
              </div>
            </RevealCard>
          </RevealSection>
        )}

        <RevealSection className="bento-span-5">
          <RevealCard className="bento-tile bento-tile--warm">
            <div className="bento-tile-head">
              <h2 className="bento-tile-title">
                {oneTimeKey
                  ? "API Key Baru (Tampil Sekali)"
                  : "Keamanan API Key MCP"}
              </h2>
              <span className="bento-badge bento-badge--warn">
                {oneTimeKey ? "Simpan Sekarang" : "Hash SHA-256"}
              </span>
            </div>

            {oneTimeKey ? (
              <>
                <p className="bento-muted">
                  Demi keamanan, API key polos tidak pernah disimpan di database
                  dan tidak dapat dilihat lagi setelah halaman ini ditutup.
                </p>
                <div className="bento-code">
                  Authorization: Bearer {oneTimeKey}
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="vk-btn vk-btn--ink"
                    onClick={() => void copyText(oneTimeKey, "API Key")}
                  >
                    <Copy aria-hidden="true" />
                    <span>Salin API Key</span>
                  </button>
                  <button
                    type="button"
                    className="vk-btn"
                    onClick={() =>
                      void copyText(
                        `Authorization: Bearer ${oneTimeKey}`,
                        "Header Bearer"
                      )
                    }
                  >
                    <Copy aria-hidden="true" />
                    <span>Salin Header Bearer</span>
                  </button>
                </div>
              </>
            ) : (
              <p className="bento-muted">
                Key aktif Anda hanya disimpan sebagai sidik jari SHA-256 di
                server. Jika lupa key lama, gunakan tombol Buat Ulang Key untuk
                menerbitkan key baru.
              </p>
            )}

            {loading || mutating ? (
              <div
                className="bento-banner bento-banner--info"
                data-state="loading"
                role="status"
              >
                <span>
                  {mutating
                    ? "Menghasilkan slug acak dan hash API key SHA-256..."
                    : "Memuat status jalur MCP dari server..."}
                </span>
              </div>
            ) : null}

            {successMsg ? (
              <div
                className="bento-banner bento-banner--ok"
                data-state="success"
                role="status"
              >
                <CheckCircle2 aria-hidden="true" style={{ flexShrink: 0 }} />
                <span>{successMsg}</span>
              </div>
            ) : null}

            {errorMsg ? (
              <div
                className="bento-banner bento-banner--err"
                data-state="error"
                role="alert"
              >
                <ShieldAlert aria-hidden="true" style={{ flexShrink: 0 }} />
                <span>{errorMsg}</span>
              </div>
            ) : null}
          </RevealCard>
        </RevealSection>

        <RevealSection className="bento-span-7">
          <RevealCard className="bento-tile">
            <h2 className="bento-tile-title">
              6 Tool Read-Only yang Tersedia untuk Agent AI
            </h2>
            <p className="bento-muted">
              Semua jalur sales membaca satu katalog yang sama (hanya perumahan
              aktif, foto thumbnail ~150 KB, tanpa kontak developer pribadi atau
              catatan internal).
            </p>
            <div>
              {READ_ONLY_TOOLS.map((tool) => (
                <div key={tool.name} className="bento-row">
                  <div>
                    <strong className="bento-num">{tool.name}</strong>
                    <p className="bento-muted">{tool.desc}</p>
                  </div>
                  <span className="bento-badge bento-badge--ok">Read-Only</span>
                </div>
              ))}
            </div>
          </RevealCard>
        </RevealSection>

        <RevealSection className="bento-span-5">
          <RevealCard className="bento-tile">
            <h2 className="bento-tile-title">
              Cara Pasang di Muse atau Agent AI Lain
            </h2>
            <ol
              style={{
                margin: 0,
                paddingLeft: 18,
                display: "flex",
                flexDirection: "column",
                gap: 8,
                fontSize: 14,
                color: "var(--vk-color-muted)",
              }}
            >
              <li>
                Buka menu Custom Connector / MCP di dashboard Muse atau agent AI
                pilihan Anda.
              </li>
              <li>
                Pilih transport <strong>Streamable HTTP</strong> lalu tempel URL
                jalur pribadi Anda di atas.
              </li>
              <li>
                Tambahkan header autentikasi{" "}
                <strong>Authorization: Bearer &lt;API_KEY&gt;</strong>.
              </li>
              <li>
                Uji dengan bertanya: &ldquo;Ada rumah subsidi di Cibinong di
                bawah 200 juta yang masih ada unitnya?&rdquo;
              </li>
            </ol>
          </RevealCard>
        </RevealSection>
      </div>

      {/* Modal Buat Jalur MCP */}
      <AccessibleModal
        open={createOpen}
        onClose={() => !mutating && setCreateOpen(false)}
        title="Buat Jalur MCP Pribadi"
      >
        <form onSubmit={handleCreateSubmit} className="vk-form-grid">
          <p className="bento-muted">
            Sistem akan menghasilkan URL endpoint acak dan API key 32+ byte
            khusus untuk akun Anda.
          </p>
          <div className="bento-field">
            <label className="bento-label" htmlFor="tj-label">
              Catatan Perangkat / Agent AI (Opsional)
            </label>
            <input
              className="bento-input"
              id="tj-label"
              type="text"
              placeholder="Contoh: Muse WhatsApp Bisnis"
              value={agentLabel}
              onChange={(e) => setAgentLabel(e.target.value)}
            />
          </div>
          <div className="vk-modal-actions">
            <button
              type="button"
              className="vk-btn"
              onClick={() => setCreateOpen(false)}
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={mutating}
              className="vk-btn vk-btn--primary"
            >
              {mutating ? "Menghasilkan..." : "Hasilkan URL & Key"}
            </button>
          </div>
        </form>
      </AccessibleModal>

      {/* Modal Rotasi API Key */}
      <AccessibleModal
        open={rotateOpen}
        onClose={() => !mutating && setRotateOpen(false)}
        title="Buat Ulang (Rotasi) API Key"
      >
        <form onSubmit={handleRotateSubmit} className="vk-form-grid">
          <p className="bento-muted">
            Key lama (
            <strong className="bento-num">
              {connection?.keyPrefix ?? ""}...
            </strong>
            ) langsung tidak berlaku. Jalur sales lain tetap berjalan normal.
          </p>
          <div className="bento-field">
            <label className="bento-label" htmlFor="uk-alasan">
              Alasan Rotasi (Opsional)
            </label>
            <input
              className="bento-input"
              id="uk-alasan"
              type="text"
              value={rotateReason}
              onChange={(e) => setRotateReason(e.target.value)}
            />
          </div>
          <div className="vk-modal-actions">
            <button
              type="button"
              className="vk-btn"
              onClick={() => setRotateOpen(false)}
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={mutating}
              className="vk-btn vk-btn--primary"
            >
              {mutating ? "Memproses..." : "Buat Ulang Key"}
            </button>
          </div>
        </form>
      </AccessibleModal>

      {/* Modal Cabut Jalur MCP */}
      <AccessibleModal
        open={revokeOpen}
        onClose={() => !mutating && setRevokeOpen(false)}
        title="Cabut Jalur MCP Anda?"
      >
        <p className="bento-muted">
          Agent AI Anda tidak akan bisa membaca katalog lagi dari{" "}
          <strong className="bento-num">
            {connection ? `/api/mcp/${connection.slug}` : ""}
          </strong>{" "}
          sampai Anda membuat jalur baru. Sales lain tidak terpengaruh.
        </p>
        <div className="vk-modal-actions">
          <button
            type="button"
            className="vk-btn"
            onClick={() => setRevokeOpen(false)}
          >
            Batal
          </button>
          <button
            type="button"
            disabled={mutating}
            className="vk-btn vk-btn--danger"
            onClick={() => void handleConfirmRevoke()}
          >
            {mutating ? "Mencabut..." : "Cabut Jalur MCP"}
          </button>
        </div>
      </AccessibleModal>
    </AppShell>
  );
}

