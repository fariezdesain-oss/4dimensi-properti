"use client";

import Link from "next/link";
import { ArrowLeft, Copy, FileText, Share2 } from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import type { PublicProjectLayoutId } from "@/lib/public-project-layouts";

interface PublicProjectTopbarProps {
  layoutId: PublicProjectLayoutId;
  projectName?: string;
  brochureId?: string | null;
  brochureCatalogId?: string | null;
  brochureShareId?: string | null;
  backToCatalogHref?: string | null;
  siteplanUrl?: string | null;
  mapsUrl?: string | null;
  mapsHidden?: boolean;
  onOpenHiddenMaps?: () => void;
  onOpenSiteplan?: () => void;
  onCopyLink: () => void;
  onShare: () => void;
  disabled?: boolean;
  insideSheet?: boolean;
}

export function PublicProjectTopbar({
  layoutId,
  projectName,
  brochureId,
  brochureCatalogId,
  brochureShareId,
  backToCatalogHref,
  siteplanUrl,
  mapsUrl,
  mapsHidden = false,
  onOpenHiddenMaps,
  onOpenSiteplan,
  onCopyLink,
  onShare,
  disabled = false,
  insideSheet = false,
}: PublicProjectTopbarProps) {
  const showTopbarBrochure =
    (layoutId === "architectural_bento" || layoutId === "warm_tropical") &&
    Boolean(brochureId);
  const brochureLabel = "Cek Brosur";
  const brochureHref = brochureId
    ? brochureCatalogId
      ? `/brosur/${brochureId}?fromCatalog=${brochureCatalogId}&fromDetail=1`
      : brochureShareId
        ? `/brosur/${brochureId}?fromShare=${brochureShareId}`
        : `/brosur/${brochureId}`
    : null;

  const innerContent = (
    <>
      <div className="flex w-full sm:w-auto items-center justify-between gap-2 min-w-0">
        <div className="min-w-0 flex items-center gap-2.5">
          <BrandLogo size={30} />

          {layoutId === "portal_modern" ? (
            <span className="hidden sm:inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold bg-[#E6F4EE] text-[#134E3A] dark:bg-emerald-950/70 dark:text-emerald-200">
              Katalog Publik
            </span>
          ) : null}

          {layoutId === "compact_split" ? (
            <span className="hidden sm:inline text-[13px] font-medium text-[#575049] dark:text-[#B5AEA3]">
              · Katalog Publik
            </span>
          ) : null}

          {layoutId === "architectural_bento" ? (
            <span className="hidden sm:inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold bg-[#E6EFEA] text-[#1B4D3E] dark:bg-emerald-950/70 dark:text-emerald-200">
              Tampilan Publik
            </span>
          ) : null}

          <h1 className="sr-only">{projectName || "Detail Properti Publik"}</h1>
        </div>

        {backToCatalogHref ? (
          <Link
            href={backToCatalogHref}
            className="sm:hidden dp-pub-btn dp-pub-btn--sm dp-pub-icon-left !h-[34px] !min-h-[34px] !rounded-[9px] !px-2.5 !text-[12px] shrink-0"
            aria-label="Kembali ke katalog publik"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Katalog</span>
          </Link>
        ) : null}
      </div>

      {layoutId === "zillow_premier" ? (
        <nav
          aria-label="Navigasi cepat halaman"
          className="hidden lg:flex items-center gap-5 text-[13.5px] font-medium text-[#4A4640] dark:text-[#C5BFB6]"
        >
          <a
            href="#galeri-foto"
            className="dp-pub-motion-btn dp-pub-no-ripple inline-flex items-center py-1.5 border-b-2 border-[#144A35] text-[#144A35] dark:text-emerald-300 dark:border-emerald-400 font-semibold"
          >
            Galeri
          </a>
          <a
            href="#tentang-perumahan"
            className="dp-pub-motion-btn dp-pub-no-ripple inline-flex items-center py-1.5 hover:text-[#171412] dark:hover:text-white transition-colors"
          >
            Ringkasan
          </a>
          <a
            href="#daftar-unit"
            className="dp-pub-motion-btn dp-pub-no-ripple inline-flex items-center py-1.5 hover:text-[#171412] dark:hover:text-white transition-colors"
          >
            Tipe Unit
          </a>
          {siteplanUrl && onOpenSiteplan ? (
            <button
              type="button"
              onClick={onOpenSiteplan}
              className="dp-pub-motion-btn dp-pub-no-ripple inline-flex items-center py-1.5 bg-transparent border-0 text-inherit hover:text-[#171412] dark:hover:text-white cursor-pointer font-medium"
            >
              Siteplan
            </button>
          ) : null}
          {mapsUrl ? (
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="dp-pub-motion-btn dp-pub-no-ripple inline-flex items-center py-1.5 hover:text-[#171412] dark:hover:text-white"
            >
              Lokasi
            </a>
          ) : mapsHidden && onOpenHiddenMaps ? (
            <button
              type="button"
              onClick={onOpenHiddenMaps}
              className="dp-pub-motion-btn dp-pub-no-ripple inline-flex items-center py-1.5 bg-transparent border-0 text-inherit hover:text-[#171412] dark:hover:text-white cursor-pointer font-medium"
            >
              Lokasi
            </button>
          ) : null}
        </nav>
      ) : null}

      <div className="flex w-full sm:w-auto items-center justify-start sm:justify-end gap-1.5 sm:gap-2 shrink-0">
        <ThemeToggle className="dp-pub-btn dp-pub-btn--sm !w-[34px] !h-[34px] !min-h-[34px] !rounded-[9px] sm:!w-[36px] sm:!h-auto sm:!min-h-[36px] !px-0 [&_svg]:w-[15px] [&_svg]:h-[15px] no-print" />
        {showTopbarBrochure && brochureHref ? (
          <Link
            href={brochureHref}
            className="dp-pub-btn dp-pub-btn--sm !min-h-[34px] sm:!min-h-[36px] hidden md:inline-flex"
          >
            <FileText size={15} aria-hidden="true" />
            <span>{brochureLabel}</span>
          </Link>
        ) : null}
        <button
          type="button"
          onClick={onCopyLink}
          disabled={disabled}
          className="dp-pub-btn dp-pub-btn--sm !w-[34px] !h-[34px] !min-h-[34px] !rounded-[9px] sm:!w-auto sm:!h-auto sm:!min-h-[36px] !px-0 sm:!px-3"
          aria-label="Salin tautan"
        >
          <Copy size={15} aria-hidden="true" />
          <span className="hidden sm:inline">Salin Tautan</span>
        </button>
        <button
          type="button"
          onClick={onShare}
          disabled={disabled}
          className="dp-pub-btn dp-pub-btn--sm !w-[34px] !h-[34px] !min-h-[34px] !rounded-[9px] sm:!w-auto sm:!h-auto sm:!min-h-[36px] !px-0 sm:!px-3"
          aria-label="Bagikan"
        >
          <Share2 size={15} aria-hidden="true" />
          <span className="hidden sm:inline">Bagikan</span>
        </button>
        {backToCatalogHref ? (
          <Link
            href={backToCatalogHref}
            className="hidden sm:inline-flex dp-pub-btn dp-pub-btn--sm dp-pub-icon-left !min-h-[36px] !px-2.5 shrink-0"
            aria-label="Kembali ke katalog publik"
          >
            <ArrowLeft size={15} aria-hidden="true" />
            <span>Katalog</span>
          </Link>
        ) : null}
      </div>
    </>
  );

  if (insideSheet) {
    return (
      <header className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 sm:gap-3 px-5 sm:px-6 py-3 sm:py-3.5 bg-white dark:bg-[#1A1815] border-b border-[#E6E3DC] dark:border-white/10">
        {innerContent}
      </header>
    );
  }

  return (
    <header className="sticky top-[var(--dp-pwa-bar-h,0px)] z-20 w-full bg-white sm:bg-white/95 dark:bg-[#161513] sm:dark:bg-[#161513]/95 sm:backdrop-blur-md border-b border-[#E6E3DC] dark:border-white/10 [transform:translate3d(0,0,0)] [backface-visibility:hidden]">
      <div className="mx-auto w-full max-w-[1180px] px-4 sm:px-6 py-2.5 sm:py-0 sm:min-h-[58px] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-3">
        {innerContent}
      </div>
    </header>
  );
}
