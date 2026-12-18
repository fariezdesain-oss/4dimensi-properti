"use client";

import { useState } from "react";
import { ExternalLink, Map, Maximize2, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { AccessibleModal } from "@/components/ui/AccessibleModal";

interface SiteplanMiniCardProps {
  siteplanUrl: string | null;
  siteplanThumbnailUrl?: string | null;
  projectName: string;
  onOpen: () => void;
  compact?: boolean;
}

/**
 * Kartu pratinjau Siteplan berukuran kompak dan proporsional agar tidak mendominasi layar,
 * sekaligus langsung dikenali klien dan mudah diklik untuk memperbesar peta kavling.
 */
export function SiteplanMiniCard({
  siteplanUrl,
  siteplanThumbnailUrl,
  projectName,
  onOpen,
  compact = false,
}: SiteplanMiniCardProps) {
  if (!siteplanUrl) return null;

  return (
    <div className="rounded-2xl border border-[#E6E3DC] dark:border-white/12 bg-white dark:bg-[#1A1815] p-4 flex flex-col gap-2.5 shadow-[0_2px_10px_rgba(23,20,18,0.03)]">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold">
          <Map size={14} aria-hidden="true" />
          <span>Siteplan Kawasan</span>
        </span>
        <button
          type="button"
          onClick={onOpen}
          className="dp-pub-btn dp-pub-btn--sm !min-h-[32px] !px-2.5 !text-[12px]"
        >
          <Maximize2 size={13} aria-hidden="true" />
          <span>Perbesar</span>
        </button>
      </div>

      <button
        type="button"
        onClick={onOpen}
        className="group relative block w-full overflow-hidden rounded-xl border border-[#EAE7DF] dark:border-white/12 bg-[#FAF9F6] dark:bg-white/[0.03] p-0 cursor-zoom-in text-left"
        style={{ height: compact ? "132px" : "164px" }}
        aria-label={`Perbesar gambar siteplan ${projectName}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={siteplanThumbnailUrl || siteplanUrl}
          alt={`Siteplan kawasan ${projectName}`}
          className="w-full h-full object-contain transition-transform duration-200 group-hover:scale-[1.02]"
        />
        <span
          className="absolute bottom-2 right-2 rounded-full bg-black/70 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm"
          aria-hidden="true"
        >
          Ketuk untuk zoom
        </span>
      </button>
    </div>
  );
}

interface SiteplanLightboxModalProps {
  open: boolean;
  onClose: () => void;
  siteplanUrl: string | null;
  projectName: string;
}

export function SiteplanLightboxModal({
  open,
  onClose,
  siteplanUrl,
  projectName,
}: SiteplanLightboxModalProps) {
  const [zoom, setZoom] = useState(1);

  if (!siteplanUrl) return null;

  return (
    <AccessibleModal
      open={open}
      onClose={() => {
        setZoom(1);
        onClose();
      }}
      title={`Siteplan Kawasan ${projectName}`}
      maxWidth="960px"
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
              disabled={zoom <= 1}
              className="vk-btn !min-h-[34px] !px-2.5"
              aria-label="Perkecil siteplan"
            >
              <ZoomOut size={15} aria-hidden="true" />
              <span>Perkecil</span>
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3, Number((z + 0.5).toFixed(1))))}
              disabled={zoom >= 3}
              className="vk-btn !min-h-[34px] !px-2.5"
              aria-label="Perbesar siteplan"
            >
              <ZoomIn size={15} aria-hidden="true" />
              <span>Perbesar ({Math.round(zoom * 100)}%)</span>
            </button>
            {zoom > 1 ? (
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="vk-btn !min-h-[34px] !px-2.5"
              >
                <RotateCcw size={14} aria-hidden="true" />
                <span>Reset</span>
              </button>
            ) : null}
          </div>

          <a
            href={siteplanUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="vk-btn !min-h-[34px] !px-3"
          >
            <ExternalLink size={14} aria-hidden="true" />
            <span>Buka Gambar Penuh</span>
          </a>
        </div>

        <div className="overflow-auto rounded-xl border border-black/10 bg-black/[0.03] max-h-[68vh] p-2">
          <div
            className="flex justify-center transition-transform duration-150 origin-top-left"
            style={{
              width: `${zoom * 100}%`,
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={siteplanUrl}
              alt={`Siteplan lengkap ${projectName}`}
              className="w-full h-auto rounded-lg object-contain"
            />
          </div>
        </div>
      </div>
    </AccessibleModal>
  );
}
