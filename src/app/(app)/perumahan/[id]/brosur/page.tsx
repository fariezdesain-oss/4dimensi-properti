"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Copy,
  Download,
  ExternalLink,
  Printer,
  RefreshCw,
  Share2,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import {
  BrochureStudio,
  type StudioGalleryPhoto,
} from "@/components/brochure/BrochureStudio";
import { exportBrochureElementToPng } from "@/lib/brochure/export-png";
import type { BrochureState } from "@/lib/brochure/schema";
import { formatHousingType } from "@/lib/format";
import type { PublicBrochureProject } from "@/lib/public-brochure";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function BrosurPerumahanPage() {
  const params = useParams<{ id: string }>();
  const projectId = params?.id ?? "";
  const isValidId = UUID_RE.test(projectId);

  const [project, setProject] = useState<PublicBrochureProject | null>(null);
  const [galleryPhotos, setGalleryPhotos] = useState<StudioGalleryPhoto[]>([]);
  const [brochure, setBrochure] = useState<BrochureState | null>(null);
  const [loading, setLoading] = useState(isValidId);
  const [saving, setSaving] = useState(false);
  const [exportingPng, setExportingPng] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    isValidId ? null : "ID perumahan tidak valid."
  );
  const [shareMsg, setShareMsg] = useState<string | null>(null);

  const canvasRef = useRef<HTMLDivElement>(null);

  const loadBrochure = useCallback(async () => {
    if (!UUID_RE.test(projectId)) {
      setProject(null);
      setErrorMsg("ID perumahan tidak valid.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/brochure`, {
        cache: "no-store",
      });
      const data = (await res.json()) as {
        project?: PublicBrochureProject;
        galleryPhotos?: StudioGalleryPhoto[];
        error?: string;
      };

      if (!res.ok || !data.project) {
        setErrorMsg(
          data.error ?? "Data brosur perumahan tidak ditemukan atau gagal dimuat."
        );
        return;
      }

      setProject(data.project);
      setBrochure(data.project.brochure);
      setGalleryPhotos(data.galleryPhotos ?? []);
      setDirty(false);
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

  function getPublicShareUrl() {
    return `${window.location.origin}/brosur/${projectId}`;
  }

  async function saveBrochureToServer(): Promise<boolean> {
    if (!brochure || !project) return false;
    setSaving(true);
    setShareMsg(null);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/projects/${project.id}/brochure`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(brochure),
      });
      const data = (await res.json()) as {
        brochure?: BrochureState;
        error?: string;
      };
      if (!res.ok || !data.brochure) {
        setShareMsg(data.error ?? "Gagal menyimpan konfigurasi brosur.");
        return false;
      }
      setBrochure(data.brochure);
      setProject((prev) =>
        prev ? { ...prev, brochure: data.brochure!, hasSavedBrochure: true } : prev
      );
      setDirty(false);
      return true;
    } catch {
      setShareMsg(
        "Koneksi bermasalah saat menyimpan brosur. Perubahan Anda tetap ada di layar, silakan coba lagi."
      );
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveBrochure() {
    const saved = await saveBrochureToServer();
    if (saved) {
      setShareMsg(
        "Konfigurasi brosur berhasil disimpan dan otomatis sinkron ke tautan publik."
      );
    }
  }

  async function handleOpenPublic() {
    if (!project || !brochure || saving) return;
    const publicUrl = getPublicShareUrl();
    if (!dirty && project.hasSavedBrochure) {
      window.open(publicUrl, "_blank", "noopener,noreferrer");
      return;
    }
    const popup = window.open("about:blank", "_blank");
    const saved = await saveBrochureToServer();
    if (saved) {
      if (popup) {
        popup.opener = null;
        popup.location.href = publicUrl;
      } else {
        window.open(publicUrl, "_blank", "noopener,noreferrer");
      }
      setShareMsg("Perubahan template disimpan dan dibuka di tampilan publik.");
    } else if (popup) {
      popup.close();
    }
  }

  async function handleDownloadPng() {
    if (!canvasRef.current || !project || !brochure || exportingPng) return;
    setExportingPng(true);
    setShareMsg(null);
    try {
      await exportBrochureElementToPng(
        canvasRef.current,
        brochure.config.titleOverride || project.name
      );
      setShareMsg("Gambar brosur PNG HD berhasil diunduh.");
    } catch {
      setShareMsg(
        "Gagal mengekspor gambar PNG. Pastikan seluruh gambar sudah selesai dimuat."
      );
    } finally {
      setExportingPng(false);
    }
  }

  async function handleCopyLink() {
    if (!project) return;
    setShareMsg(null);
    if (dirty || !project.hasSavedBrochure) {
      const saved = await saveBrochureToServer();
      if (!saved) return;
    }
    const url = getPublicShareUrl();
    try {
      await navigator.clipboard.writeText(url);
      setShareMsg(
        "Tautan brosur publik disalin. Pembeli dapat membukanya sesuai template yang dipilih."
      );
    } catch {
      setShareMsg(`Bagikan tautan publik ini secara manual: ${url}`);
    }
  }

  async function handleShare() {
    if (!project) return;
    setShareMsg(null);
    if (dirty || !project.hasSavedBrochure) {
      const saved = await saveBrochureToServer();
      if (!saved) return;
    }
    const shareUrl = getPublicShareUrl();
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `Brosur ${brochure?.config.titleOverride || project.name}`,
          text: `${project.name} (${formatHousingType(project.housingType)}) di ${project.area}`,
          url: shareUrl,
        });
        setShareMsg("Tautan brosur publik siap dibagikan.");
        return;
      } catch {
        // Fallback ke salin tautan bila user membatalkan dialog share native
      }
    }
    await handleCopyLink();
  }

  return (
    <AppShell
      title="Studio Brosur Perumahan"
      subtitle={
        project
          ? `${project.name} · Atur template, gambar pendukung, deskripsi, dan ekspor ke publik/PDF/PNG`
          : "Memuat studio penyusunan brosur perumahan..."
      }
      backHref={isValidId ? `/perumahan/${projectId}` : "/"}
      backLabel={
        isValidId ? "Kembali ke Detail Perumahan" : "Kembali ke Katalog"
      }
      hideMobileNav
      actions={
        <>
          <button
            type="button"
            onClick={() => void handleOpenPublic()}
            disabled={!project || saving}
            className="vk-btn"
          >
            <ExternalLink aria-hidden="true" />
            <span>Tampilan Publik</span>
          </button>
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
        </>
      }
    >
      {shareMsg ? (
        <div className="bento-banner bento-banner--ok no-print mb-3" role="status">
          <span>{shareMsg}</span>
        </div>
      ) : null}

      {loading ? (
        <section
          className="bento-tile bento-tile--soft"
          data-state="loading"
          aria-busy="true"
        >
          <h2 className="bento-tile-title">Menyiapkan Studio Brosur</h2>
          <p className="bento-muted">
            Memuat template, galeri foto proyek, dan daftar harga terbaru...
          </p>
        </section>
      ) : errorMsg || !project || !brochure ? (
        <section
          className="bento-tile bento-tile--warm"
          data-state="error"
          role="alert"
        >
          <h2 className="bento-tile-title">Brosur Gagal Dimuat</h2>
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
            <Link href="/" className="vk-btn vk-btn--primary">
              Kembali ke Katalog
            </Link>
          </div>
        </section>
      ) : (
        <BrochureStudio
          project={project}
          galleryPhotos={galleryPhotos}
          brochure={brochure}
          onChangeBrochure={(next) => {
            setBrochure(next);
            setDirty(true);
          }}
          onSaveBrochure={handleSaveBrochure}
          saving={saving}
          dirty={dirty}
          canvasRef={canvasRef}
        />
      )}
    </AppShell>
  );
}
