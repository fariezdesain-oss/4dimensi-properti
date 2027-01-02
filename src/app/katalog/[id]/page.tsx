"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Copy, RefreshCw, Share2 } from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { usePageLoading } from "@/components/loading/GlobalLoadingProvider";
import { PublicCatalogRenderer } from "@/components/public-catalog/PublicCatalogRenderer";
import { PublicButtonRippleBridge } from "@/components/public-project/PublicButtonRippleBridge";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import type { PublicCatalogData } from "@/lib/public-catalog";
import {
  DEFAULT_PUBLIC_CATALOG_LAYOUT_ID,
  getPublicCatalogCanvasBgClass,
} from "@/lib/public-catalog-layouts";
import { trackPublicVisit } from "@/lib/public-visit-client";
import { usePublicVersionSync } from "@/lib/use-realtime-sync";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function PublicCatalogPage() {
  const params = useParams<{ id: string }>();
  const catalogId = params?.id ?? "";
  const isValidId = UUID_RE.test(catalogId);

  const [catalog, setCatalog] = useState<PublicCatalogData | null>(null);
  const [loading, setLoading] = useState(isValidId);
  usePageLoading(loading, "Memuat katalog properti...");
  const [errorMsg, setErrorMsg] = useState<string | null>(
    isValidId ? null : "Tautan katalog publik tidak valid."
  );
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  const trackedCatalogIdRef = useRef<string | null>(null);

  const loadCatalog = useCallback(async (options?: { silent?: boolean }) => {
    const silent = options?.silent ?? false;
    if (!UUID_RE.test(catalogId)) {
      setErrorMsg("Tautan katalog publik tidak valid.");
      setLoading(false);
      return;
    }

    if (!silent) {
      setLoading(true);
      setErrorMsg(null);
    }
    try {
      const res = await fetch(`/api/public/catalog/${catalogId}`, {
        cache: "no-store",
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      const data = (await res.json()) as {
        catalog?: PublicCatalogData;
        error?: string;
      };
      if (!res.ok || !data.catalog) {
        if (!silent || res.status === 404 || res.status === 400) {
          setCatalog(null);
          setErrorMsg(
            data.error ?? "Katalog publik tidak ditemukan atau belum dibagikan."
          );
        }
        return;
      }
      setCatalog(data.catalog);
      setErrorMsg(null);
      if (trackedCatalogIdRef.current !== catalogId) {
        trackedCatalogIdRef.current = catalogId;
        trackPublicVisit("catalog", catalogId);
      }
    } catch {
      if (!silent) {
        setErrorMsg(
          "Koneksi terputus saat memuat katalog. Periksa sinyal lalu tekan Muat Ulang."
        );
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [catalogId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadCatalog();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadCatalog]);

  usePublicVersionSync(
    () => loadCatalog({ silent: true }),
    { enabled: isValidId, intervalMs: 5_000 }
  );

  async function handleCopyLink() {
    setShareMsg(null);
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShareMsg("Tautan katalog disalin ke papan klip.");
    } catch {
      setShareMsg("Salin tautan secara manual dari bilah alamat browser.");
    }
  }

  async function handleShare() {
    if (!catalog) return;
    setShareMsg(null);
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: catalog.title,
          text: catalog.subtitle ?? `Lihat ${catalog.title}`,
          url: window.location.href,
        });
        setShareMsg("Tautan katalog siap dibagikan.");
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        // Fallback ke salin tautan bila dialog dibatalkan.
      }
    }
    await handleCopyLink();
  }

  const activeLayoutId =
    catalog?.layoutId ?? DEFAULT_PUBLIC_CATALOG_LAYOUT_ID;
  const displayedCatalog = catalog
    ? { ...catalog, layoutId: activeLayoutId }
    : null;
  const isObsidian = activeLayoutId === "obsidian_prestige";

  useEffect(() => {
    if (!displayedCatalog?.title) return;
    document.title = `${displayedCatalog.title} | 4Dimensi Properti`;
  }, [displayedCatalog?.title]);

  return (
    <div
      className={`min-h-screen w-full ${getPublicCatalogCanvasBgClass(
        activeLayoutId
      )}`}
    >
      <PublicButtonRippleBridge />
      <header
        className={`sticky top-[var(--dp-pwa-bar-h,0px)] z-20 w-full border-b sm:backdrop-blur-md [transform:translate3d(0,0,0)] [backface-visibility:hidden] ${
          isObsidian
            ? "border-[#2D2820] bg-[#12110F] sm:bg-[#12110F]/95 text-[#F5F2EC]"
            : "border-[#E6E3DC] dark:border-white/10 bg-white sm:bg-white/95 dark:bg-[#161513] sm:dark:bg-[#161513]/95"
        }`}
      >
        <div className="mx-auto w-full max-w-[1180px] px-4 sm:px-6 min-h-[58px] flex items-center justify-between gap-3">
          <div className="min-w-0 flex items-center gap-2.5">
            <BrandLogo size={30} inverted={isObsidian} />
            <h1 className="sr-only">
              {displayedCatalog?.title ?? "Katalog Properti Publik"}
            </h1>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {!isObsidian ? (
              <ThemeToggle className="dp-pub-btn dp-pub-btn--sm !w-[34px] !h-[34px] !min-h-[34px] !rounded-[9px] sm:!w-[36px] sm:!h-auto sm:!min-h-[36px] !px-0 [&_svg]:w-[15px] [&_svg]:h-[15px]" />
            ) : null}
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              disabled={!displayedCatalog}
              className={`dp-pub-motion-btn inline-flex w-[34px] h-[34px] min-h-[34px] px-0 justify-center rounded-[9px] sm:w-auto sm:h-auto sm:min-h-[38px] items-center gap-1.5 sm:rounded-xl border sm:px-3 text-[13px] font-semibold cursor-pointer ${
                isObsidian
                  ? "dp-btn-obsidian-outline-luxury"
                  : "dp-btn-ivory-luxury"
              }`}
            >
              <Copy size={14} aria-hidden="true" />
              <span className="hidden sm:inline">Salin Tautan</span>
            </button>
            <button
              type="button"
              onClick={() => void handleShare()}
              disabled={!displayedCatalog}
              className={`dp-pub-motion-btn dp-pub-sheen inline-flex w-[34px] h-[34px] min-h-[34px] px-0 justify-center rounded-[9px] sm:w-auto sm:h-auto sm:min-h-[38px] items-center gap-1.5 sm:rounded-xl border sm:px-3 text-[13px] font-semibold cursor-pointer ${
                isObsidian ? "dp-btn-gold-luxury" : "dp-btn-emerald-luxury"
              }`}
            >
              <Share2 size={14} aria-hidden="true" />
              <span className="hidden sm:inline">Bagikan</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1180px] px-4 sm:px-6 py-6 pb-16">
        {shareMsg ? (
          <div className="bento-banner bento-banner--ok mb-4" role="status">
            <span>{shareMsg}</span>
          </div>
        ) : null}

        {loading ? (
          <section
            className={`rounded-2xl border p-6 ${
              isObsidian
                ? "border-[#2F2A22] bg-[#1A1814] text-[#F5F2EC]"
                : "border-[#E6E3DC] dark:border-white/12 bg-white dark:bg-[#1A1815]"
            }`}
            data-state="loading"
            aria-busy="true"
          >
            <h2 className="font-serif text-[18px] font-bold">
              Memuat Katalog Properti
            </h2>
            <p className="text-[14px] mt-1 opacity-80">
              Mengambil daftar properti pilihan, harga mulai, dan sisa unit
              terbaru...
            </p>
          </section>
        ) : errorMsg || !displayedCatalog ? (
          <section
            className="rounded-2xl border border-[#E6E3DC] dark:border-white/12 bg-[#FAF4E8] dark:bg-[#221D15] p-6 flex flex-col gap-3"
            data-state="error"
            role="alert"
          >
            <h2 className="font-serif text-[18px] font-bold text-[#171412] dark:text-[#F5F2EC]">
              Katalog Tidak Tersedia
            </h2>
            <p className="text-[14px] text-[#575049] dark:text-[#B5AEA3]">
              {errorMsg ?? "Katalog properti tidak ditemukan."}
            </p>
            <div>
              <button
                type="button"
                onClick={() => void loadCatalog()}
                className="dp-pub-btn dp-pub-btn--lg dp-pub-icon-spin"
              >
                <RefreshCw size={15} aria-hidden="true" />
                <span>Muat Ulang</span>
              </button>
            </div>
          </section>
        ) : (
          <PublicCatalogRenderer catalog={displayedCatalog} />
        )}
      </main>
    </div>
  );
}
