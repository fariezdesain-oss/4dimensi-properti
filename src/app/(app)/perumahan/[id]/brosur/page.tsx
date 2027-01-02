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
import { usePageLoading } from "@/components/loading/GlobalLoadingProvider";
import { ScrollReveal } from "@/components/motion";
import {
  BrochureStudio,
  type StudioGalleryPhoto,
} from "@/components/brochure/BrochureStudio";
import { exportBrochureElementToPng } from "@/lib/brochure/export-png";
import type { BrochureState } from "@/lib/brochure/schema";
import {
  isStandalonePwa,
  openInExternalBrowser,
  shouldPreopenBlankWindow,
} from "@/lib/external-browser";
import { formatHousingType } from "@/lib/format";
import type { PublicBrochureProject } from "@/lib/public-brochure";
import {
  emitRealtimeDataUpdate,
  useRealtimeSync,
} from "@/lib/use-realtime-sync";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function BrosurPerumahanPage() {
  const params = useParams<{ id: string }>();
  const projectId = params?.id ?? "";
  const isValidId = UUID_RE.test(projectId);

  const [project, setProject] = useState<PublicBrochureProject | null>(null);
  const [brochureId, setBrochureId] = useState<string | null>(null);
  const [currentUserName, setCurrentUserName] = useState<string | null>(null);
  const [galleryPhotos, setGalleryPhotos] = useState<StudioGalleryPhoto[]>([]);
  const [brochure, setBrochure] = useState<BrochureState | null>(null);
  const [loading, setLoading] = useState(isValidId);
  usePageLoading(loading, "Menyiapkan studio brosur...");
  const [brochureDisabled, setBrochureDisabled] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exportingPng, setExportingPng] = useState(false);
  const [savedVersion, setSavedVersion] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    isValidId ? null : "ID perumahan tidak valid."
  );
  const [shareMsg, setShareMsg] = useState<string | null>(null);

  const canvasRef = useRef<HTMLDivElement>(null);

  const loadBrochure = useCallback(async (options?: { silent?: boolean }) => {
    const silent = options?.silent ?? false;
    if (!UUID_RE.test(projectId)) {
      setProject(null);
      setBrochureId(null);
      setErrorMsg("ID perumahan tidak valid.");
      setLoading(false);
      return;
    }

    if (!silent) {
      setLoading(true);
      setErrorMsg(null);
      setBrochureDisabled(false);
    }
    try {
      const res = await fetch(`/api/projects/${projectId}/brochure`, {
        cache: "no-store",
      });
      const data = (await res.json()) as {
        project?: PublicBrochureProject;
        brochureId?: string | null;
        currentUserName?: string | null;
        galleryPhotos?: StudioGalleryPhoto[];
        error?: string;
        code?: string;
      };

      if (res.status === 403 && data.code === "BROCHURE_DISABLED") {
        setBrochureDisabled(true);
        setProject(null);
        setBrochure(null);
        return;
      }

      if (!res.ok || !data.project) {
        if (!silent) {
          setErrorMsg(
            data.error ?? "Data brosur perumahan tidak ditemukan atau gagal dimuat."
          );
        }
        return;
      }

      setBrochureDisabled(false);
      setProject(data.project);
      setBrochureId(data.brochureId ?? data.project.brochureId ?? null);
      setCurrentUserName(data.currentUserName ?? null);
      setBrochure(data.project.brochure);
      setGalleryPhotos(data.galleryPhotos ?? []);
      setDirty(false);
    } catch {
      if (!silent) {
        setErrorMsg(
          "Koneksi terputus saat mengambil data brosur. Periksa sinyal lalu tekan Muat Ulang."
        );
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [projectId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadBrochure();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadBrochure]);

  useRealtimeSync(
    () => loadBrochure({ silent: true }),
    {
      enabled: isValidId && (brochureDisabled || !dirty),
      intervalMs: 20_000,
    }
  );

  function getPublicShareUrl(targetBrochureId: string) {
    return `${window.location.origin}/brosur/${targetBrochureId}`;
  }

  async function saveBrochureToServer(): Promise<string | null> {
    if (!brochure || !project) return null;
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
        brochureId?: string | null;
        error?: string;
      };
      if (!res.ok || !data.brochure) {
        setShareMsg(data.error ?? "Gagal menyimpan konfigurasi brosur.");
        return null;
      }
      const nextBrochureId = data.brochureId ?? brochureId ?? null;
      setBrochure(data.brochure);
      setBrochureId(nextBrochureId);
      setProject((prev) =>
        prev
          ? {
              ...prev,
              brochureId: nextBrochureId,
              brochure: data.brochure!,
              hasSavedBrochure: true,
            }
          : prev
      );
      setSavedVersion((v) => v + 1);
      setDirty(false);
      emitRealtimeDataUpdate();
      return nextBrochureId;
    } catch {
      setShareMsg(
        "Koneksi bermasalah saat menyimpan brosur. Perubahan Anda tetap ada di layar, silakan coba lagi."
      );
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveBrochure() {
    const savedId = await saveBrochureToServer();
    if (savedId) {
      setShareMsg(
        "Konfigurasi brosur akun Anda berhasil disimpan dan tersinkron ke tautan publik pribadi."
      );
    }
  }

  async function handleOpenPublic() {
    if (!project || !brochure || saving) return;
    const feedbackMsg = isStandalonePwa()
      ? "Tampilan publik diarahkan ke browser default perangkat Anda."
      : "Perubahan brosur akun Anda disimpan dan dibuka di tautan publik pribadi.";
    if (!dirty && brochureId && project.hasSavedBrochure) {
      openInExternalBrowser(getPublicShareUrl(brochureId));
      setShareMsg(feedbackMsg);
      return;
    }
    const popup = shouldPreopenBlankWindow()
      ? window.open("about:blank", "_blank")
      : null;
    const savedId = await saveBrochureToServer();
    if (savedId) {
      openInExternalBrowser(getPublicShareUrl(savedId), {
        preopenedWindow: popup,
      });
      setShareMsg(feedbackMsg);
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
    if (!project || saving) return;
    setShareMsg(null);
    let targetId = brochureId;
    if (dirty || !project.hasSavedBrochure || !targetId) {
      targetId = await saveBrochureToServer();
      if (!targetId) return;
    }
    const url = getPublicShareUrl(targetId);
    try {
      await navigator.clipboard.writeText(url);
      setShareMsg(
        "Tautan brosur publik pribadi akun Anda disalin. Pembeli melihat desain kreasi Anda sendiri."
      );
    } catch {
      setShareMsg(`Bagikan tautan publik pribadi ini secara manual: ${url}`);
    }
  }

  async function handleShare() {
    if (!project || saving) return;
    setShareMsg(null);
    let targetId = brochureId;
    if (dirty || !project.hasSavedBrochure || !targetId) {
      targetId = await saveBrochureToServer();
      if (!targetId) return;
    }
    const shareUrl = getPublicShareUrl(targetId);
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `Brosur ${brochure?.config.titleOverride || project.name}`,
          text: `${project.name} (${formatHousingType(project.housingType)}) di ${project.area}`,
          url: shareUrl,
        });
        setShareMsg("Tautan brosur publik pribadi siap dibagikan.");
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        // Fallback ke salin tautan bila user membatalkan dialog share native
      }
    }
    await handleCopyLink();
  }

  return (
    <AppShell
      title="Studio Brosur Properti"
      subtitle={
        project
          ? currentUserName
            ? `${project.name} · Kreasi pribadi akun ${currentUserName} (terpisah dari akun lain)`
            : `${project.name} · Atur template, gambar pendukung, deskripsi, dan ekspor ke publik/PDF/PNG`
          : "Memuat studio penyusunan brosur properti..."
      }
      backHref={isValidId ? `/perumahan/${projectId}` : "/"}
      backLabel={
        isValidId ? "Kembali ke Detail Properti" : "Kembali ke Katalog"
      }
      actions={
        loading || brochureDisabled ? undefined : (
        <div className="grid w-full grid-cols-6 gap-2 lg:flex lg:w-auto lg:flex-wrap lg:items-center lg:gap-1.5">
          <button
            type="button"
            onClick={() => void handleOpenPublic()}
            disabled={!project || saving}
            className="vk-btn vk-btn--primary col-span-3 !min-h-[42px] !px-2.5 !text-[12.5px] lg:!min-h-[40px] lg:!px-3 lg:!text-[13px] justify-center whitespace-nowrap"
          >
            <ExternalLink size={14} className="shrink-0" aria-hidden="true" />
            <span>Tampilan Publik</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={!project}
            className="vk-btn vk-btn--primary col-span-3 !min-h-[42px] !px-2.5 !text-[12.5px] lg:!min-h-[40px] lg:!px-3 lg:!text-[13px] justify-center whitespace-nowrap"
          >
            <Printer size={14} className="shrink-0" aria-hidden="true" />
            <span>Cetak / PDF A4</span>
          </button>
          <button
            type="button"
            onClick={handleCopyLink}
            disabled={!project}
            className="vk-btn col-span-2 !min-h-[42px] !px-2 !text-[12.5px] lg:!min-h-[40px] lg:!px-3 lg:!text-[13px] justify-center whitespace-nowrap"
          >
            <Copy size={14} className="shrink-0" aria-hidden="true" />
            <span className="sm:hidden">Salin</span>
            <span className="hidden sm:inline">Salin Tautan</span>
          </button>
          <button
            type="button"
            onClick={handleShare}
            disabled={!project}
            className="vk-btn col-span-2 !min-h-[42px] !px-2 !text-[12.5px] lg:!min-h-[40px] lg:!px-3 lg:!text-[13px] justify-center whitespace-nowrap"
          >
            <Share2 size={14} className="shrink-0" aria-hidden="true" />
            <span>Bagikan</span>
          </button>
          <button
            type="button"
            onClick={() => void handleDownloadPng()}
            disabled={!project || exportingPng}
            className="vk-btn col-span-2 !min-h-[42px] !px-2 !text-[12.5px] lg:!min-h-[40px] lg:!px-3 lg:!text-[13px] justify-center whitespace-nowrap"
          >
            <Download size={14} className="shrink-0" aria-hidden="true" />
            <span className="sm:hidden">
              {exportingPng ? "Ekspor..." : "PNG"}
            </span>
            <span className="hidden sm:inline">
              {exportingPng ? "Mengekspor..." : "Unduh PNG"}
            </span>
          </button>
        </div>
        )
      }
    >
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
          <h2 className="bento-tile-title">Menyiapkan Studio Brosur</h2>
          <p className="bento-muted">
            Memuat template, galeri foto proyek, dan daftar harga terbaru...
          </p>
        </ScrollReveal>
      ) : brochureDisabled ? (
        <ScrollReveal
          as="section"
          className="bento-tile bento-tile--soft flex flex-col gap-3"
          data-state="disabled"
          role="status"
        >
          <h2 className="bento-tile-title">
            Fitur Brosur Sedang Dinonaktifkan
          </h2>
          <p className="bento-muted">
            Fitur brosur pada akun Anda sedang dimatikan. Seluruh desain brosur
            yang pernah Anda simpan tetap aman dan tidak terhapus. Anda dapat
            mengaktifkannya kembali kapan saja melalui halaman Pengaturan.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link href="/pengaturan" className="vk-btn vk-btn--primary">
              Aktifkan di Pengaturan
            </Link>
            <Link
              href={isValidId ? `/perumahan/${projectId}` : "/"}
              className="vk-btn"
            >
              {isValidId
                ? "Kembali ke Detail Perumahan"
                : "Kembali ke Katalog"}
            </Link>
          </div>
        </ScrollReveal>
      ) : errorMsg || !project || !brochure ? (
        <ScrollReveal
          as="section"
          className="bento-tile bento-tile--warm"
          data-state="error"
          role="alert"
        >
          <h2 className="bento-tile-title">Brosur Gagal Dimuat</h2>
          <p className="bento-muted">
            {errorMsg ?? "Data properti tidak tersedia."}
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
        </ScrollReveal>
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
          savedVersion={savedVersion}
          canvasRef={canvasRef}
        />
      )}
    </AppShell>
  );
}
