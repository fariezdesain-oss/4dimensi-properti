"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { HiddenMapsSalesPopup } from "@/components/public-project/HiddenMapsSalesPopup";
import { PublicPhotoLightboxModal } from "@/components/public-project/PublicPhotoLightboxModal";
import { PublicProjectRenderer } from "@/components/public-project/PublicProjectRenderer";
import { PublicProjectTopbar } from "@/components/public-project/PublicProjectTopbar";
import { SiteplanLightboxModal } from "@/components/public-project/SiteplanCard";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { formatHousingType } from "@/lib/format";
import type { PublicProjectDetailData } from "@/lib/public-project";
import {
  DEFAULT_PUBLIC_LAYOUT_ID,
  getPublicCanvasBgClass,
  PUBLIC_PROJECT_LAYOUT_IDS,
  type PublicProjectLayoutId,
} from "@/lib/public-project-layouts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function PublicProjectDetailPage() {
  const params = useParams<{ id: string }>();
  const shareOrProjectId = params?.id ?? "";
  const isValidId = UUID_RE.test(shareOrProjectId);

  const [project, setProject] = useState<PublicProjectDetailData | null>(null);
  const [loading, setLoading] = useState(isValidId);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    isValidId ? null : "Tautan tampilan publik perumahan tidak valid."
  );
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [siteplanOpen, setSiteplanOpen] = useState(false);
  const [hiddenMapsPopupKey, setHiddenMapsPopupKey] = useState(0);
  const [previewLayout, setPreviewLayout] =
    useState<PublicProjectLayoutId | null>(null);
  const [fromCatalogId, setFromCatalogId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const raw = sp.get("previewLayout");
    const rawFromCatalog = sp.get("fromCatalog");
    const validCatalogId =
      rawFromCatalog && UUID_RE.test(rawFromCatalog) ? rawFromCatalog : null;

    if (
      (raw && (PUBLIC_PROJECT_LAYOUT_IDS as readonly string[]).includes(raw)) ||
      validCatalogId
    ) {
      const timer = window.setTimeout(() => {
        if (
          raw &&
          (PUBLIC_PROJECT_LAYOUT_IDS as readonly string[]).includes(raw)
        ) {
          setPreviewLayout(raw as PublicProjectLayoutId);
        }
        if (validCatalogId) {
          setFromCatalogId(validCatalogId);
        }
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, []);

  const loadPublicProject = useCallback(async () => {
    if (!UUID_RE.test(shareOrProjectId)) {
      setErrorMsg("Tautan tampilan publik perumahan tidak valid.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/public/project/${shareOrProjectId}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as {
        project?: PublicProjectDetailData;
        error?: string;
      };

      if (!res.ok || !data.project) {
        setErrorMsg(
          data.error ?? "Halaman detail perumahan tidak ditemukan atau belum tersedia."
        );
        return;
      }

      setProject(data.project);
    } catch {
      setErrorMsg(
        "Koneksi terputus saat memuat detail perumahan. Periksa sinyal lalu tekan Muat Ulang."
      );
    } finally {
      setLoading(false);
    }
  }, [shareOrProjectId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadPublicProject();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadPublicProject]);

  async function handleCopyLink() {
    setShareMsg(null);
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShareMsg("Tautan detail perumahan disalin ke papan klip.");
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
          title: `${project.name} (${formatHousingType(project.housingType)})`,
          text: `Lihat detail ${project.name} di ${project.area}`,
          url: window.location.href,
        });
        setShareMsg("Tautan detail perumahan siap dibagikan.");
        return;
      } catch {
        // Fallback ke salin tautan bila user membatalkan dialog share native
      }
    }
    await handleCopyLink();
  }

  const photos = project?.photos ?? [];

  function openLightboxByUrl(targetUrl: string | null) {
    if (!targetUrl || photos.length === 0) return;
    const idx = photos.findIndex(
      (p) => p.fullUrl === targetUrl || p.thumbnailUrl === targetUrl
    );
    setLightboxIndex(idx >= 0 ? idx : 0);
  }

  function handleOpenHiddenMaps() {
    setHiddenMapsPopupKey((k) => k + 1);
    if (isValidId) {
      void fetch(`/api/public/project/${shareOrProjectId}/maps-request`, {
        method: "POST",
      }).catch(() => {
        // Biarkan senyap bila gagal mengirim notif
      });
    }
  }

  const activeLayoutId =
    previewLayout ?? project?.layoutId ?? DEFAULT_PUBLIC_LAYOUT_ID;
  const displayedProject = project
    ? { ...project, layoutId: activeLayoutId }
    : null;
  const isSheetLayout = Boolean(
    displayedProject && activeLayoutId === "compact_split"
  );

  const backToCatalogHref = fromCatalogId ? `/katalog/${fromCatalogId}` : null;

  return (
    <div
      className={`min-h-screen w-full overflow-x-clip text-[#171412] dark:text-[#F5F2EC] transition-colors ${getPublicCanvasBgClass(
        activeLayoutId
      )}`}
    >
      {!isSheetLayout ? (
        displayedProject ? (
          <PublicProjectTopbar
            layoutId={activeLayoutId}
            projectName={displayedProject.name}
            brochureId={displayedProject.brochureId}
            backToCatalogHref={backToCatalogHref}
            siteplanUrl={displayedProject.siteplanUrl}
            mapsUrl={displayedProject.mapsUrl}
            mapsHidden={displayedProject.mapsHidden}
            onOpenHiddenMaps={handleOpenHiddenMaps}
            onOpenSiteplan={() => setSiteplanOpen(true)}
            onCopyLink={() => void handleCopyLink()}
            onShare={() => void handleShare()}
          />
        ) : (
          <header className="sticky top-0 z-20 w-full bg-white/95 dark:bg-[#161513]/95 backdrop-blur-md border-b border-[#E6E3DC] dark:border-white/10">
            <div className="mx-auto w-full max-w-[1180px] px-4 sm:px-6 min-h-[58px] flex items-center justify-between gap-3">
              <div className="min-w-0 flex items-center gap-2.5">
                <BrandLogo size={30} />
                <h1 className="sr-only">Detail Perumahan Publik</h1>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <ThemeToggle />
              </div>
            </div>
          </header>
        )
      ) : null}

      <main
        className={`mx-auto w-full max-w-[1180px] px-4 sm:px-6 pb-24 lg:pb-14 ${
          isSheetLayout ? "pt-5 sm:pt-7" : "pt-5 sm:pt-6"
        }`}
      >
        {isSheetLayout && backToCatalogHref ? (
          <div className="mb-3 flex justify-end">
            <Link
              href={backToCatalogHref}
              className="dp-pub-btn dp-pub-btn--sm !min-h-[38px] inline-flex"
            >
              <ArrowLeft size={15} aria-hidden="true" />
              <span>Kembali ke Katalog</span>
            </Link>
          </div>
        ) : null}
        {!isSheetLayout && shareMsg ? (
          <div className="bento-banner bento-banner--ok mb-4" role="status">
            <span>{shareMsg}</span>
          </div>
        ) : null}

        {loading ? (
          <section
            className="rounded-2xl border border-[#E6E3DC] dark:border-white/12 bg-white dark:bg-[#1A1815] p-6"
            data-state="loading"
            aria-busy="true"
          >
            <h2 className="font-serif text-[18px] font-bold">
              Memuat Informasi Perumahan
            </h2>
            <p className="text-[14px] text-[#575049] dark:text-[#B5AEA3] mt-1">
              Mengambil foto resolusi penuh, siteplan, daftar unit, dan ketersediaan terbaru...
            </p>
          </section>
        ) : errorMsg || !displayedProject ? (
          <section
            className="rounded-2xl border border-[#E6E3DC] dark:border-white/12 bg-[#FAF4E8] dark:bg-[#221D15] p-6 flex flex-col gap-3"
            data-state="error"
            role="alert"
          >
            <h2 className="font-serif text-[18px] font-bold">
              Tampilan Publik Tidak Tersedia
            </h2>
            <p className="text-[14px] text-[#575049] dark:text-[#B5AEA3]">
              {errorMsg ?? "Data perumahan tidak tersedia."}
            </p>
            <div className="flex flex-wrap gap-2">
              {isValidId ? (
                <button
                  type="button"
                  onClick={() => void loadPublicProject()}
                  className="dp-pub-btn"
                >
                  <RefreshCw aria-hidden="true" />
                  <span>Muat Ulang</span>
                </button>
              ) : null}
            </div>
          </section>
        ) : (
          <PublicProjectRenderer
            project={displayedProject}
            onOpenLightbox={(idx) => setLightboxIndex(idx)}
            onOpenPhotoUrl={openLightboxByUrl}
            onOpenSiteplan={() => setSiteplanOpen(true)}
            onOpenHiddenMaps={handleOpenHiddenMaps}
            onCopyLink={() => void handleCopyLink()}
            onShare={() => void handleShare()}
            shareBanner={shareMsg}
          />
        )}
      </main>

      <PublicPhotoLightboxModal
        photos={photos}
        activeIndex={lightboxIndex}
        projectName={project?.name ?? "Perumahan"}
        onChangeIndex={setLightboxIndex}
        onClose={() => setLightboxIndex(null)}
      />

      <SiteplanLightboxModal
        open={siteplanOpen}
        onClose={() => setSiteplanOpen(false)}
        siteplanUrl={project?.siteplanUrl ?? null}
        projectName={project?.name ?? "Perumahan"}
      />

      {displayedProject ? (
        <HiddenMapsSalesPopup
          openKey={hiddenMapsPopupKey}
          layoutId={activeLayoutId}
          projectName={displayedProject.name}
          area={displayedProject.area}
          salesContact={displayedProject.salesContact}
          onClose={() => setHiddenMapsPopupKey(0)}
        />
      ) : null}
    </div>
  );
}
