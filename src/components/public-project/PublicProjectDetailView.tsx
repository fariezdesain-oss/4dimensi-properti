"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { usePageLoading } from "@/components/loading/GlobalLoadingProvider";
import { HiddenMapsSalesPopup } from "@/components/public-project/HiddenMapsSalesPopup";
import { PublicButtonRippleBridge } from "@/components/public-project/PublicButtonRippleBridge";
import { PublicPhotoLightboxModal } from "@/components/public-project/PublicPhotoLightboxModal";
import { PublicProjectRenderer } from "@/components/public-project/PublicProjectRenderer";
import { PublicProjectTopbar } from "@/components/public-project/PublicProjectTopbar";
import { SiteplanLightboxModal } from "@/components/public-project/SiteplanCard";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { formatHousingType } from "@/lib/format";
import {
  formatPropertyType,
  normalizePropertyType,
  supportsHousingType,
} from "@/lib/property-type";
import type { PublicProjectDetailData } from "@/lib/public-project";
import {
  DEFAULT_PUBLIC_LAYOUT_ID,
  getPublicCanvasBgClass,
  type PublicProjectLayoutId,
} from "@/lib/public-project-layouts";
import {
  openInExternalBrowser,
  shouldPreopenBlankWindow,
} from "@/lib/external-browser";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";
import { trackPublicVisit } from "@/lib/public-visit-client";
import { usePublicVersionSync } from "@/lib/use-realtime-sync";

interface PublicProjectDetailViewProps {
  isValidId: boolean;
  fetchUrl: string;
  mapsRequestUrl: string;
  mapsAccessUrl?: string | null;
  backToCatalogHref?: string | null;
  brochureCatalogId?: string | null;
  previewLayout?: PublicProjectLayoutId | null;
  invalidMessage?: string;
  visitTracking?: { linkType: "catalog" | "project"; shareId: string } | null;
}

export function PublicProjectDetailView({
  isValidId,
  fetchUrl,
  mapsRequestUrl,
  mapsAccessUrl = null,
  backToCatalogHref = null,
  brochureCatalogId = null,
  previewLayout = null,
  invalidMessage = "Tautan tampilan publik properti tidak valid.",
  visitTracking = null,
}: PublicProjectDetailViewProps) {
  const mapsCheckingRef = useRef(false);
  const trackedVisitKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || window.location.hash) return;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [fetchUrl]);
  const visitLinkType = visitTracking?.linkType ?? null;
  const visitShareId = visitTracking?.shareId ?? null;
  const [project, setProject] = useState<PublicProjectDetailData | null>(null);
  const [loading, setLoading] = useState(isValidId);
  usePageLoading(loading, "Memuat detail properti...");
  const [errorMsg, setErrorMsg] = useState<string | null>(
    isValidId ? null : invalidMessage
  );
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [siteplanOpen, setSiteplanOpen] = useState(false);
  const [hiddenMapsPopupKey, setHiddenMapsPopupKey] = useState(0);

  const loadPublicProject = useCallback(async (options?: { silent?: boolean }) => {
    const silent = options?.silent ?? false;
    if (!isValidId) {
      setErrorMsg(invalidMessage);
      setLoading(false);
      return;
    }
    if (!fetchUrl) {
      return;
    }

    if (!silent) {
      setLoading(true);
      setErrorMsg(null);
    }
    try {
      const res = await fetch(fetchUrl, {
        cache: "no-store",
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      const data = (await res.json()) as {
        project?: PublicProjectDetailData;
        error?: string;
      };

      if (!res.ok || !data.project) {
        if (!silent || res.status === 404 || res.status === 400) {
          setProject(null);
          setErrorMsg(
            data.error ??
              "Halaman detail properti tidak ditemukan atau belum tersedia."
          );
        }
        return;
      }

      setProject(data.project);
      setErrorMsg(null);
    } catch {
      if (!silent) {
        setErrorMsg(
          "Koneksi terputus saat memuat detail properti. Periksa sinyal lalu tekan Muat Ulang."
        );
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [fetchUrl, invalidMessage, isValidId]);

  useEffect(() => {
    if (!project || !visitLinkType || !visitShareId) return;
    const trackingKey = `${visitLinkType}:${visitShareId}`;
    if (trackedVisitKeyRef.current === trackingKey) return;
    trackedVisitKeyRef.current = trackingKey;
    trackPublicVisit(visitLinkType, visitShareId);
  }, [project, visitLinkType, visitShareId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadPublicProject();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadPublicProject]);

  usePublicVersionSync(
    () => loadPublicProject({ silent: true }),
    { enabled: isValidId && Boolean(fetchUrl), intervalMs: 5_000 }
  );

  async function handleCopyLink() {
    setShareMsg(null);
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShareMsg("Tautan detail properti disalin ke papan klip.");
    } catch {
      setShareMsg("Salin tautan secara manual dari bilah alamat browser.");
    }
  }

  async function handleShare() {
    if (!project) return;
    setShareMsg(null);
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        const sharePropType = normalizePropertyType(project.propertyType);
        const shareCategoryLabel = supportsHousingType(sharePropType)
          ? formatHousingType(project.housingType)
          : formatPropertyType(sharePropType);
        await navigator.share({
          title: `${project.name} (${shareCategoryLabel})`,
          text: `Lihat detail ${project.name} di ${project.area}`,
          url: window.location.href,
        });
        setShareMsg("Tautan detail properti siap dibagikan.");
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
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
      void fetch(mapsRequestUrl, {
        method: "POST",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        keepalive: true,
      }).catch(() => {
        // Biarkan senyap bila gagal mengirim notif
      });
    }
  }

  async function handleMapsAction() {
    if (!mapsAccessUrl) {
      handleOpenHiddenMaps();
      return;
    }
    if (mapsCheckingRef.current) return;
    mapsCheckingRef.current = true;

    const isMobile =
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
      window.matchMedia("(max-width: 767px)").matches;
    const preopened =
      !isMobile && !project?.mapsHidden && shouldPreopenBlankWindow()
        ? window.open("", "_blank")
        : null;
    if (preopened) {
      preopened.opener = null;
    }
    const closePreopened = () => {
      if (!preopened) return;
      try {
        preopened.close();
      } catch {
        // Abaikan bila tab sudah tertutup
      }
    };

    try {
      const res = await fetch(mapsAccessUrl, {
        cache: "no-store",
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      const data = (await res.json().catch(() => ({}))) as {
        allowed?: boolean;
        mapsUrl?: string | null;
      };
      const safeMapsUrl = sanitizeExternalHttpUrl(data.mapsUrl);
      if (res.ok && data.allowed && safeMapsUrl) {
        setProject((prev) =>
          prev ? { ...prev, mapsUrl: safeMapsUrl, mapsHidden: false } : prev
        );
        if (isMobile) {
          closePreopened();
          window.location.href = safeMapsUrl;
          return;
        }
        const openResult = openInExternalBrowser(safeMapsUrl, {
          preopenedWindow: preopened,
        });
        if (openResult === "blocked") {
          window.location.href = safeMapsUrl;
        }
        return;
      }
      closePreopened();
      if (res.ok && data.allowed === false) {
        setProject((prev) =>
          prev ? { ...prev, mapsUrl: null, mapsHidden: true } : prev
        );
        handleOpenHiddenMaps();
        return;
      }
      setShareMsg(
        "Gagal memeriksa tautan Google Maps. Silakan coba lagi sebentar."
      );
    } catch {
      closePreopened();
      setShareMsg(
        "Gagal memeriksa tautan Google Maps. Periksa koneksi lalu coba lagi."
      );
    } finally {
      mapsCheckingRef.current = false;
    }
  }

  const activeLayoutId =
    previewLayout ?? project?.layoutId ?? DEFAULT_PUBLIC_LAYOUT_ID;
  const hasAnyMapsEntry = Boolean(project?.mapsUrl || project?.mapsHidden);
  // Bila mapsAccessUrl tersedia, jangan tanam URL Google Maps statis di DOM href;
  // setiap klik selalu memverifikasi izin terbaru dari database tanpa perlu refresh.
  const displayedProject = project
    ? {
        ...project,
        layoutId: activeLayoutId,
        mapsUrl: mapsAccessUrl ? null : project.mapsUrl,
        mapsHidden: mapsAccessUrl ? hasAnyMapsEntry : project.mapsHidden,
      }
    : null;

  return (
    <div
      className={`min-h-screen w-full overflow-x-clip text-[#171412] dark:text-[#F5F2EC] transition-colors ${getPublicCanvasBgClass(
        activeLayoutId
      )}`}
    >
      <PublicButtonRippleBridge />
      {displayedProject ? (
        <PublicProjectTopbar
          layoutId={activeLayoutId}
          projectName={displayedProject.name}
          brochureId={displayedProject.brochureId}
          brochureCatalogId={brochureCatalogId}
          brochureShareId={brochureCatalogId ? null : displayedProject.shareId}
          backToCatalogHref={backToCatalogHref}
          siteplanUrl={displayedProject.siteplanUrl}
          mapsUrl={displayedProject.mapsUrl}
          mapsHidden={displayedProject.mapsHidden}
          onOpenHiddenMaps={() => void handleMapsAction()}
          onOpenSiteplan={() => setSiteplanOpen(true)}
          onCopyLink={() => void handleCopyLink()}
          onShare={() => void handleShare()}
        />
      ) : (
        <header className="sticky top-[var(--dp-pwa-bar-h,0px)] z-20 w-full bg-white sm:bg-white/95 dark:bg-[#161513] sm:dark:bg-[#161513]/95 sm:backdrop-blur-md border-b border-[#E6E3DC] dark:border-white/10 [transform:translate3d(0,0,0)] [backface-visibility:hidden]">
          <div className="mx-auto w-full max-w-[1180px] px-4 sm:px-6 min-h-[58px] flex items-center justify-between gap-3">
            <div className="min-w-0 flex items-center gap-2.5">
              <BrandLogo size={30} />
              <h1 className="sr-only">Detail Properti Publik</h1>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <ThemeToggle />
            </div>
          </div>
        </header>
      )}

      <main className="mx-auto w-full max-w-[1180px] px-4 sm:px-6 pt-5 sm:pt-6 pb-24 lg:pb-14">
        {shareMsg ? (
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
              Memuat Informasi Properti
            </h2>
            <p className="text-[14px] text-[#575049] dark:text-[#B5AEA3] mt-1">
              Mengambil foto resolusi penuh, siteplan, daftar unit, dan
              ketersediaan terbaru...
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
              {errorMsg ?? "Data properti tidak tersedia."}
            </p>
            <div className="flex flex-wrap gap-2">
              {isValidId ? (
                <button
                  type="button"
                  onClick={() => void loadPublicProject()}
                  className="dp-pub-btn dp-pub-icon-spin"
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
            brochureCatalogId={brochureCatalogId}
            enableEntranceMotion
            onOpenLightbox={(idx) => setLightboxIndex(idx)}
            onOpenPhotoUrl={openLightboxByUrl}
            onOpenSiteplan={() => setSiteplanOpen(true)}
            onOpenHiddenMaps={() => void handleMapsAction()}
            onCopyLink={() => void handleCopyLink()}
            onShare={() => void handleShare()}
            shareBanner={shareMsg}
          />
        )}
      </main>

      <PublicPhotoLightboxModal
        photos={photos}
        coverUrl={project?.coverFullUrl ?? project?.coverUrl ?? null}
        activeIndex={lightboxIndex}
        projectName={project?.name ?? "Properti"}
        onChangeIndex={setLightboxIndex}
        onClose={() => setLightboxIndex(null)}
      />

      <SiteplanLightboxModal
        open={siteplanOpen}
        onClose={() => setSiteplanOpen(false)}
        siteplanUrl={project?.siteplanUrl ?? null}
        projectName={project?.name ?? "Properti"}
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
