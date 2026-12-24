"use client";

import { Map, Maximize2 } from "lucide-react";
import { UnitMediaLightbox } from "@/components/perumahan/UnitMediaLightbox";
import type { UnitMediaItem } from "@/lib/unit-assets";

interface SiteplanMiniCardProps {
  siteplanUrl: string | null;
  siteplanThumbnailUrl?: string | null;
  projectName: string;
  onOpen: () => void;
  compact?: boolean;
  variant?: "white" | "dark_forest";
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
  variant = "white",
}: SiteplanMiniCardProps) {
  if (!siteplanUrl) return null;

  const isDark = variant === "dark_forest";

  return (
    <div
      className={
        isDark
          ? "w-full rounded-2xl border border-[#1E5C43] bg-[#144A35] text-white p-4 flex flex-col gap-2.5 shadow-[0_12px_32px_rgba(20,74,53,0.22)]"
          : "w-full rounded-2xl border border-[#E6E3DC] dark:border-white/12 bg-white dark:bg-[#1A1815] p-4 flex flex-col gap-2.5 shadow-[0_2px_10px_rgba(23,20,18,0.03)]"
      }
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold">
          <Map size={14} aria-hidden="true" />
          <span>Siteplan Kawasan</span>
        </span>
        <button
          type="button"
          onClick={onOpen}
          className={`dp-pub-btn dp-pub-btn--sm !min-h-[32px] !px-2.5 !text-[12px] ${
            isDark ? "dp-pub-btn--ghost-light" : ""
          }`}
        >
          <Maximize2 size={13} aria-hidden="true" />
          <span>Perbesar</span>
        </button>
      </div>

      <button
        type="button"
        onClick={onOpen}
        className={`dp-pub-motion-btn group relative block w-full overflow-hidden rounded-xl border p-0 cursor-zoom-in text-left ${
          isDark
            ? "border-white/20 bg-[#0F3A29]"
            : "border-[#EAE7DF] dark:border-white/12 bg-[#FAF9F6] dark:bg-white/[0.03]"
        }`}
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
  if (!siteplanUrl) return null;

  const siteplanItems: UnitMediaItem[] = [
    {
      id: `siteplan-${projectName}`,
      assetId: `siteplan-${projectName}`,
      kind: "floor_plan",
      label: null,
      thumbnailUrl: siteplanUrl,
      fullUrl: siteplanUrl,
    },
  ];

  return (
    <UnitMediaLightbox
      open={open}
      onClose={onClose}
      title="Siteplan Kawasan"
      subtitle={projectName}
      unitPhotos={[]}
      floorPlans={siteplanItems}
      initialTab="floor_plan"
      initialIndex={0}
      captionLabel={`Siteplan Kawasan · ${projectName}`}
    />
  );
}
