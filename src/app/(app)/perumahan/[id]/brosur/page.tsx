"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  Copy,
  ExternalLink,
  MapPin,
  Printer,
  RefreshCw,
  Share2,
} from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { AppShell } from "@/components/layout/AppShell";
import { RevealCard, RevealSection } from "@/components/motion";
import { ProjectCoverArtwork } from "@/components/perumahan/ProjectCoverArtwork";
import {
  formatBuildingStatus,
  formatHousingType,
  formatPaymentMethod,
  formatRupiah,
} from "@/lib/format";

interface BrochureUnit {
  id: string;
  blockName: string | null;
  typeName: string;
  buildingStatus: "siap_huni" | "indent" | "siap_bangun";
  unitsAvailable: number;
  price: number | null;
}

interface BrochurePayment {
  id: string;
  method: "kpr" | "cash" | "tempo";
  downPayment: number | null;
  tenorMonths: number | null;
  installmentEstimate: number | null;
}

interface BrochureProject {
  id: string;
  name: string;
  developerName: string;
  area: string;
  address: string | null;
  mapsUrl: string | null;
  housingType: "subsidi" | "komersil";
  status: "active" | "sold_out";
  description: string | null;
  coverPhotoUrl: string | null;
  units: BrochureUnit[];
  payments: BrochurePayment[];
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const SAMPLE_BROCHURE: BrochureProject = {
  id: "contoh",
  name: "Griya Asri Cibinong",
  developerName: "PT Griya Nusantara",
  area: "Cibinong, Kab. Bogor",
  address: "Jl. Raya Sukahati No. 45, Cibinong, Kab. Bogor",
  mapsUrl: "https://maps.google.com/?q=-6.4816,106.8542",
  housingType: "subsidi",
  status: "active",
  description:
    "Hunian nyaman di Cibinong, Kab. Bogor, hanya 12 menit dari Stasiun Cibinong. Jalan lingkungan cor beton, sumber air PAM, dan dekat sarana pendidikan.",
  coverPhotoUrl: null,
  units: [
    {
      id: "sample-u1",
      blockName: "Blok A",
      typeName: "36/72",
      buildingStatus: "siap_huni",
      unitsAvailable: 6,
      price: 185000000,
    },
    {
      id: "sample-u2",
      blockName: "Blok B",
      typeName: "36/84 Hook",
      buildingStatus: "indent",
      unitsAvailable: 2,
      price: 215000000,
    },
    {
      id: "sample-u3",
      blockName: "Blok C",
      typeName: "30/60",
      buildingStatus: "siap_bangun",
      unitsAvailable: 6,
      price: 168000000,
    },
  ],
  payments: [
    {
      id: "sample-p1",
      method: "kpr",
      downPayment: 2000000,
      tenorMonths: 240,
      installmentEstimate: 1180000,
    },
    {
      id: "sample-p2",
      method: "cash",
      downPayment: null,
      tenorMonths: null,
      installmentEstimate: null,
    },
    {
      id: "sample-p3",
      method: "tempo",
      downPayment: 50000000,
      tenorMonths: 12,
      installmentEstimate: null,
    },
  ],
};

export default function BrosurPerumahanPage() {
  const params = useParams<{ id: string }>();
  const projectId = params?.id ?? "contoh";

  const [project, setProject] = useState<BrochureProject | null>(
    UUID_RE.test(projectId) ? null : { ...SAMPLE_BROCHURE, id: projectId }
  );
  const [loading, setLoading] = useState(UUID_RE.test(projectId));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shareMsg, setShareMsg] = useState<string | null>(null);

  const loadBrochure = useCallback(async () => {
    if (!UUID_RE.test(projectId)) {
      setProject({ ...SAMPLE_BROCHURE, id: projectId });
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as {
        project?: {
          id: string;
          name: string;
          developerName: string;
          area: string;
          address: string | null;
          mapsUrl: string | null;
          housingType: "subsidi" | "komersil";
          status: "active" | "sold_out";
          description: string | null;
          coverFullUrl?: string | null;
          coverUrl?: string | null;
          units?: BrochureUnit[];
          payments?: BrochurePayment[];
        };
        error?: string;
      };

      if (!res.ok || !data.project) {
        setErrorMsg(
          data.error ?? "Data brosur perumahan tidak ditemukan atau gagal dimuat."
        );
        return;
      }

      const raw = data.project;
      // Hanya ambil field katalog publik; abaikan catatan internal & kontak pribadi developer
      setProject({
        id: raw.id,
        name: raw.name,
        developerName: raw.developerName,
        area: raw.area,
        address: raw.address,
        mapsUrl: raw.mapsUrl,
        housingType: raw.housingType,
        status: raw.status,
        description: raw.description,
        coverPhotoUrl: raw.coverFullUrl ?? raw.coverUrl ?? null,
        units: (raw.units ?? []).map((u) => ({
          id: u.id,
          blockName: u.blockName,
          typeName: u.typeName,
          buildingStatus: u.buildingStatus,
          unitsAvailable: u.unitsAvailable,
          price: u.price,
        })),
        payments: (raw.payments ?? []).map((p) => ({
          id: p.id,
          method: p.method,
          downPayment: p.downPayment,
          tenorMonths: p.tenorMonths,
          installmentEstimate: p.installmentEstimate,
        })),
      });
    } catch {
      setErrorMsg(
        "Koneksi terputus saat mengambil data brosur. Periksa sinyal lalu tekan Muat Ulang."
      );
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadBrochure();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadBrochure]);

  const startingPrice =
    project?.units
      .map((u) => u.price)
      .filter((p): p is number => typeof p === "number" && p > 0)
      .sort((a, b) => a - b)[0] ?? null;

  async function handleCopyLink() {
    setShareMsg(null);
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      setShareMsg("Tautan brosur disalin ke papan klip.");
    } catch {
      setShareMsg("Salin tautan secara manual dari bilah alamat browser.");
    }
  }

  async function handleShare() {
    if (!project) return;
    setShareMsg(null);
    const shareUrl = window.location.href;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `Brosur ${project.name}`,
          text: `${project.name} (${formatHousingType(project.housingType)}) di ${project.area}`,
          url: shareUrl,
        });
        setShareMsg("Brosur siap dibagikan.");
        return;
      } catch {
        // Fallback ke salin tautan bila user membatalkan dialog share native
      }
    }
    await handleCopyLink();
  }

  return (
    <AppShell
      title="Brosur Perumahan"
      subtitle={
        project
          ? `${project.name} · Ringkasan publik siap cetak atau dibagikan ke pelanggan`
          : "Memuat ringkasan publik perumahan..."
      }
      backHref={`/perumahan/${projectId}`}
      backLabel="Kembali ke Detail Perumahan"
      hideMobileNav
      actions={
        <>
          <button
            type="button"
            onClick={handleCopyLink}
            disabled={!project}
            className="vk-btn"
          >
            <Copy aria-hidden="true" />
            <span>Salin Tautan</span>
          </button>
          <button
            type="button"
            onClick={handleShare}
            disabled={!project}
            className="vk-btn"
          >
            <Share2 aria-hidden="true" />
            <span>Bagikan</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={!project}
            className="vk-btn vk-btn--primary vk-btn--lg"
          >
            <Printer aria-hidden="true" />
            <span>Cetak / Simpan PDF</span>
          </button>
        </>
      }
    >
      {shareMsg ? (
        <div className="bento-banner bento-banner--ok no-print mb-3" role="status">
          <span>{shareMsg}</span>
        </div>
      ) : null}

      {loading ? (
        <section className="bento-tile bento-tile--soft" data-state="loading" aria-busy="true">
          <h2 className="bento-tile-title">Menyiapkan Brosur</h2>
          <p className="bento-muted">
            Memuat foto resolusi penuh dan daftar harga terbaru...
          </p>
        </section>
      ) : errorMsg || !project ? (
        <section className="bento-tile bento-tile--warm" data-state="error" role="alert">
          <h2 className="bento-tile-title">Brosur Gagal Dimuat</h2>
          <p className="bento-muted">
            {errorMsg ?? "Data perumahan tidak tersedia."}
          </p>
          <div>
            <button
              type="button"
              onClick={() => void loadBrochure()}
              className="vk-btn"
            >
              <RefreshCw aria-hidden="true" />
              <span>Muat Ulang</span>
            </button>
          </div>
        </section>
      ) : (
        <RevealSection className="bento-grid">
          <RevealCard
            className="bento-tile bento-tile--flush bento-span-7 vk-card"
            spotlight
          >
            <div className="bento-media">
              {project.coverPhotoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={project.coverPhotoUrl}
                  alt={`Foto utama brosur ${project.name}`}
                  className="h-full w-full object-cover"
                  style={{ aspectRatio: "16 / 10" }}
                />
              ) : (
                <ProjectCoverArtwork
                  name={project.name}
                  housingType={project.housingType}
                  status={project.status}
                />
              )}
            </div>
            <div className="bento-pad">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  <span
                    className={`bento-badge ${
                      project.housingType === "subsidi"
                        ? "bento-badge--subsidi"
                        : "bento-badge--komersil"
                    }`}
                  >
                    {formatHousingType(project.housingType)}
                  </span>
                  <span
                    className={`bento-badge ${
                      project.status === "sold_out"
                        ? "bento-badge--danger"
                        : "bento-badge--ok"
                    }`}
                  >
                    {project.status === "sold_out"
                      ? "Habis Terjual"
                      : "Unit Tersedia"}
                  </span>
                </div>
                <BrandLogo size={26} />
              </div>
              <h2 className="bento-tile-title text-2xl">{project.name}</h2>
              {project.description ? (
                <p className="bento-muted max-w-[65ch]">{project.description}</p>
              ) : null}
            </div>
          </RevealCard>

          <RevealCard className="bento-tile bento-tile--ink bento-span-5" spotlight>
            <span className="bento-badge bento-badge--ink self-start">
              Highlight Penawaran
            </span>
            <div>
              <div className="text-xs text-blue-100">Harga Mulai</div>
              <p className="bento-kpi text-[28px] text-white">
                {startingPrice !== null
                  ? formatRupiah(startingPrice)
                  : "Hubungi Sales"}
              </p>
            </div>
            <div className="border-t border-white/20 pt-3">
              <div className="text-xs text-blue-100">Developer</div>
              <div className="text-[15px] font-bold text-white">
                {project.developerName}
              </div>
            </div>
            <div className="border-t border-white/20 pt-3">
              <div className="text-xs text-blue-100">Lokasi</div>
              <div className="text-sm text-blue-50">
                {project.address ? `${project.address}, ` : ""}
                {project.area}
              </div>
            </div>
            {project.mapsUrl ? (
              <div className="mt-auto">
                <a
                  href={project.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="vk-btn vk-btn--primary vk-btn--block"
                >
                  <MapPin aria-hidden="true" />
                  <span>Buka Lokasi di Google Maps</span>
                  <ExternalLink size={16} aria-hidden="true" />
                </a>
              </div>
            ) : null}
          </RevealCard>

          <RevealCard className="bento-tile bento-span-7" spotlight>
            <h2 className="bento-tile-title">Daftar Tipe Unit &amp; Harga</h2>
            {project.units.length === 0 ? (
              <p className="bento-muted">
                Belum ada kelompok unit terdaftar untuk perumahan ini.
              </p>
            ) : (
              <div>
                {project.units.map((unit) => (
                  <div key={unit.id} className="bento-row">
                    <div>
                      <strong>
                        {unit.blockName ? `${unit.blockName} · ` : ""}Tipe{" "}
                        {unit.typeName}
                      </strong>
                      <p className="bento-muted">
                        {formatBuildingStatus(unit.buildingStatus)} · Tersedia{" "}
                        {unit.unitsAvailable} unit
                      </p>
                    </div>
                    <span className="bento-num shrink-0">
                      {formatRupiah(unit.price)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </RevealCard>

          <RevealCard className="bento-tile bento-span-5" spotlight>
            <h2 className="bento-tile-title">Skema Pembayaran</h2>
            {project.payments.length === 0 ? (
              <p className="bento-muted">
                Skema pembayaran mengikuti konfirmasi tim sales.
              </p>
            ) : (
              <div>
                {project.payments.map((payment) => (
                  <div key={payment.id} className="bento-row">
                    <div>
                      <strong>{formatPaymentMethod(payment.method)}</strong>
                      <p className="bento-muted">
                        {payment.downPayment !== null
                          ? `DP ${formatRupiah(payment.downPayment)}`
                          : "Tanpa DP / fleksibel"}
                        {payment.tenorMonths
                          ? ` · Tenor ${payment.tenorMonths} bulan`
                          : ""}
                      </p>
                    </div>
                    {payment.installmentEstimate !== null ? (
                      <span className="bento-num shrink-0">
                        {formatRupiah(payment.installmentEstimate)}/bln
                      </span>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
            <p className="bento-hint mt-auto">
              Brosur ini otomatis dihasilkan dari katalog resmi dan tidak memuat
              kontak pribadi developer maupun catatan internal tim.
            </p>
          </RevealCard>
        </RevealSection>
      )}
    </AppShell>
  );
}
