"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Copy, Download, Printer, RefreshCw, Share2 } from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { BrochureCanvas } from "@/components/brochure/BrochureCanvas";
import { ScrollReveal } from "@/components/motion";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { exportBrochureElementToPng } from "@/lib/brochure/export-png";
import { formatHousingType } from "@/lib/format";
import type { PublicBrochureProject } from "@/lib/public-brochure";
import { usePublicVersionSync } from "@/lib/use-realtime-sync";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function PublicBrosurPage() {
  const params = useParams<{ id: string }>();
  const projectId = params?.id ?? "";
  const isValidId = UUID_RE.test(projectId);

  const [project, setProject] = useState<PublicBrochureProject | null>(null);
  const [loading, setLoading] = useState(isValidId);
  const [exportingPng, setExportingPng] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    isValidId ? null : "Tautan brosur perumahan tidak valid."
  );
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  const [queryState, setQueryState] = useState<{
    ready: boolean;
    fromCatalogId: string | null;
    fromShareId: string | null;
    fromDetail: boolean;
  }>({ ready: false, fromCatalogId: null, fromShareId: null, fromDetail: false });
  const canvasRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const rawCatalog = sp.get("fromCatalog");
    const rawShare = sp.get("fromShare");
    const validCatalogId =
      rawCatalog && UUID_RE.test(rawCatalog) ? rawCatalog : null;
    const validShareId = rawShare && UUID_RE.test(rawShare) ? rawShare : null;
    const fromDetail = sp.get("fromDetail") === "1";
    const timer = window.setTimeout(() => {
      setQueryState({
        ready: true,
        fromCatalogId: validCatalogId,
        fromShareId: validShareId,
        fromDetail,
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const fromCatalogId = queryState.fromCatalogId;
  const fromShareId = queryState.fromShareId;
  const fromDetail = queryState.fromDetail;

  const loadBrochure = useCallback(async (options?: { silent?: boolean }) => {
    const silent = options?.silent ?? false;
    if (!UUID_RE.test(projectId)) {
      setErrorMsg("Tautan brosur perumahan tidak valid.");
      setLoading(false);
      return;
    }
    if (!queryState.ready) {
      return;
    }

    if (!silent) {
      setLoading(true);
      setErrorMsg(null);
    }
    try {
      const sp = new URLSearchParams();
      if (fromCatalogId) sp.set("fromCatalog", fromCatalogId);
      if (fromShareId) sp.set("fromShare", fromShareId);
      const qs = sp.toString() ? `?${sp.toString()}` : "";
      const res = await fetch(`/api/public/brochure/${projectId}${qs}`, {
        cache: "no-store",
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      const data = (await res.json()) as {
        project?: PublicBrochureProject;
        error?: string;
      };

      if (!res.ok || !data.project) {
        if (
          !silent ||
          res.status === 404 ||
          res.status === 403 ||
          res.status === 400
        ) {
          setProject(null);
          setErrorMsg(
            data.error ?? "Brosur perumahan tidak ditemukan atau belum tersedia."
          );
        }
        return;
      }

      setProject(data.project);
      setErrorMsg(null);
    } catch {
      if (!silent) {
        setErrorMsg(
          "Koneksi terputus saat mengambil brosur. Periksa sinyal lalu tekan Muat Ulang."
        );
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [fromCatalogId, fromShareId, projectId, queryState.ready]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadBrochure();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadBrochure]);

  usePublicVersionSync(
    () => loadBrochure({ silent: true }),
    { enabled: isValidId && queryState.ready, intervalMs: 5_000 }
  );

  async function handleCopyLink() {
    setShareMsg(null);
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShareMsg("Tautan brosur disalin ke papan klip.");
    } catch {
      setShareMsg("Salin tautan secara manual dari bilah alamat browser.");
    }
  }

  async function handleShare() {
    if (!project) return;
    setShareMsg(null);
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `Brosur ${project.brochure.config.titleOverride || project.name}`,
          text: `${project.name} (${formatHousingType(project.housingType)}) di ${project.area}`,
          url: window.location.href,
        });
        setShareMsg("Brosur siap dibagikan.");
        return;
      } catch {
        // Fallback ke salin tautan bila dialog share dibatalkan
      }
    }
    await handleCopyLink();
  }

  async function handleDownloadPng() {
    if (!canvasRef.current || !project || exportingPng) return;
    setExportingPng(true);
    setShareMsg(null);
    try {
      await exportBrochureElementToPng(
        canvasRef.current,
        project.brochure.config.titleOverride || project.name
      );
      setShareMsg("Gambar brosur PNG HD berhasil diunduh.");
    } catch {
      setShareMsg(
        "Gagal mengunduh gambar PNG. Pastikan seluruh gambar sudah dimuat."
      );
    } finally {
      setExportingPng(false);
    }
  }

  const backTarget =
    fromCatalogId && fromDetail && project?.id
      ? {
          href: `/katalog/${fromCatalogId}/perumahan/${project.id}`,
          label: "Detail",
          ariaLabel: "Kembali ke detail perumahan",
        }
      : fromShareId
        ? {
            href: `/publik/${fromShareId}`,
            label: "Detail",
            ariaLabel: "Kembali ke detail perumahan",
          }
        : fromCatalogId
          ? {
              href: `/katalog/${fromCatalogId}`,
              label: "Katalog",
              ariaLabel: "Kembali ke katalog publik",
            }
          : null;

  return (
    <div className="bento-shell">
      <header className="bento-topbar !p-0 !top-[var(--dp-pwa-bar-h,0px)]">
        <div className="mx-auto w-full max-w-[1180px] px-4 sm:px-6 min-h-[58px] flex items-center justify-between gap-3">
          <div className="min-w-0 flex items-center gap-3">
            <BrandLogo size={30} />
            {project ? (
              <h1 className="sr-only">Brosur {project.name}</h1>
            ) : (
              <h1 className="sr-only">Brosur Perumahan</h1>
            )}
          </div>

          <div className="bento-topbar-actions no-print">
          <ThemeToggle />
          <div className="hidden lg:flex lg:items-center lg:gap-2">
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
              onClick={() => void handleDownloadPng()}
              disabled={!project || exportingPng}
              className="vk-btn"
            >
              <Download aria-hidden="true" />
              <span>{exportingPng ? "Mengekspor..." : "Unduh PNG"}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={!project}
              className="vk-btn vk-btn--primary vk-btn--lg"
            >
              <Printer aria-hidden="true" />
              <span>Cetak / PDF A4</span>
            </button>
          </div>
          {backTarget ? (
            <Link
              href={backTarget.href}
              className="vk-btn !min-h-[36px] !px-2.5 !text-[12.5px] shrink-0 no-print"
              aria-label={backTarget.ariaLabel}
            >
              <ArrowLeft size={15} aria-hidden="true" />
              <span>{backTarget.label}</span>
            </Link>
          ) : null}
          </div>
        </div>
      </header>

      <main className="bento-main !pb-10">
        {project ? (
          <ScrollReveal className="grid grid-cols-2 gap-2 w-full mb-3 no-print lg:hidden">
            <button
              type="button"
              onClick={handleCopyLink}
              className="vk-btn w-full justify-center !min-h-[42px] !px-3 !text-[13px]"
            >
              <Copy size={15} aria-hidden="true" />
              <span>Salin Tautan</span>
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="vk-btn w-full justify-center !min-h-[42px] !px-3 !text-[13px]"
            >
              <Share2 size={15} aria-hidden="true" />
              <span>Bagikan</span>
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadPng()}
              disabled={exportingPng}
              className="vk-btn w-full justify-center !min-h-[42px] !px-3 !text-[13px]"
            >
              <Download size={15} aria-hidden="true" />
              <span>{exportingPng ? "Ekspor..." : "Unduh PNG"}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="vk-btn vk-btn--primary w-full justify-center !min-h-[42px] !px-3 !text-[13px]"
            >
              <Printer size={15} aria-hidden="true" />
              <span>Cetak PDF</span>
            </button>
          </ScrollReveal>
        ) : null}

        {shareMsg ? (
          <div className="bento-banner bento-banner--ok no-print mb-3" role="status">
            <span>{shareMsg}</span>
          </div>
        ) : null}

        {loading ? (
          <ScrollReveal
            as="section"
            className="bento-tile bento-tile--soft"
            data-state="loading"
            aria-busy={true}
          >
            <h2 className="bento-tile-title">Menyiapkan Brosur</h2>
            <p className="bento-muted">
              Memuat foto resolusi penuh dan daftar harga terbaru...
            </p>
          </ScrollReveal>
        ) : errorMsg || !project ? (
          <ScrollReveal
            as="section"
            className="bento-tile bento-tile--warm"
            data-state="error"
            role="alert"
          >
            <h2 className="bento-tile-title">Brosur Tidak Tersedia</h2>
            <p className="bento-muted">
              {errorMsg ?? "Data perumahan tidak tersedia."}
            </p>
            <div className="flex flex-wrap gap-2">
              {isValidId ? (
                <button
                  type="button"
                  onClick={() => void loadBrochure()}
                  className="vk-btn"
                >
                  <RefreshCw aria-hidden="true" />
                  <span>Muat Ulang</span>
                </button>
              ) : null}
            </div>
          </ScrollReveal>
        ) : (
          <ScrollReveal>
            <BrochureCanvas
              project={project}
              brochure={project.brochure}
              canvasRef={canvasRef}
            />
          </ScrollReveal>
        )}
      </main>
    </div>
  );
}
