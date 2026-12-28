"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, FileText, Images, LayoutGrid } from "lucide-react";
import { ProjectCoverArtwork } from "@/components/perumahan/ProjectCoverArtwork";
import { ProjectStatusBadges } from "@/components/public-project/ProjectStatusBadges";
import type { HousingType } from "@/lib/format";
import type { PublicProjectPhoto } from "@/lib/public-project";

export type GalleryVariant =
  | "mosaic_a"
  | "mosaic_e"
  | "hero_banner"
  | "compact_c"
  | "bento_d"
  | "filmstrip_f";

interface PublicPhotoGalleryProps {
  variant: GalleryVariant;
  projectName: string;
  propertyType?: import("@/lib/property-type").PropertyType;
  housingType: HousingType;
  status: "active" | "sold_out";
  area: string;
  address: string | null;
  coverUrl: string | null;
  photos: PublicProjectPhoto[];
  onOpenLightbox: (index: number) => void;
  brochureId?: string | null;
  brochureCatalogId?: string | null;
  brochureShareId?: string | null;
  sectionId?: string;
}

export function PublicPhotoGallery({
  variant,
  projectName,
  propertyType,
  housingType,
  status,
  area,
  address,
  coverUrl,
  photos,
  onOpenLightbox,
  brochureId,
  brochureCatalogId,
  brochureShareId,
  sectionId = "galeri-foto",
}: PublicPhotoGalleryProps) {
  const [slideIdx, setSlideIdx] = useState(0);

  const displayPhotos =
    photos.length > 0
      ? photos
      : coverUrl
        ? [
            {
              id: "cover",
              fullUrl: coverUrl,
              thumbnailUrl: coverUrl,
              isCover: true,
              unitListingId: null,
            },
          ]
        : [];

  if (variant === "hero_banner") {
    const heroSrc = displayPhotos[0]?.fullUrl ?? coverUrl;
    return (
      <div
        id={sectionId}
        className="relative overflow-hidden rounded-2xl border border-[#E6E3DC] dark:border-white/12 bg-[#142A22] sm:bg-black/[0.04]"
      >
        <div className="relative">
          {heroSrc ? (
            <div className="block w-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={heroSrc}
                alt={projectName}
                className="w-full h-[220px] sm:h-[350px] lg:h-[420px] object-cover"
              />
            </div>
          ) : (
            <div className="h-[220px] sm:h-[340px] [&_.bento-media]:h-full">
              <ProjectCoverArtwork
                housingType={housingType}
                status={status}
                name={projectName}
                coverUrl={null}
              />
            </div>
          )}

          {displayPhotos.length > 0 ? (
            <div className="sm:hidden absolute bottom-2.5 right-2.5 z-10">
              <button
                type="button"
                onClick={() => onOpenLightbox(0)}
                className="dp-pub-btn dp-pub-btn--sm dp-pub-btn--white !min-h-[32px] !rounded-full !px-3 !text-[11.5px] shadow-md"
              >
                <Images size={13} aria-hidden="true" />
                <span>Lihat Foto ({displayPhotos.length})</span>
              </button>
            </div>
          ) : null}
        </div>

        <div className="p-4 bg-[#142A22] sm:bg-transparent sm:pointer-events-none sm:absolute sm:inset-x-0 sm:bottom-0 sm:p-8 flex flex-wrap items-end justify-between gap-4 sm:bg-[linear-gradient(180deg,rgba(16,32,24,0)_0%,rgba(16,32,24,0.82)_100%)]">
          <div className="min-w-0">
            <div className="mb-2 sm:mb-2.5">
              <ProjectStatusBadges
                layoutId="editorial_luxury"
                propertyType={propertyType}
                housingType={housingType}
                status={status}
              />
            </div>
            <h2 className="font-serif text-[21px] sm:text-[38px] font-bold leading-[1.24] sm:leading-tight text-white break-words">
              {projectName}
            </h2>
            <p className="text-[13px] sm:text-[13.5px] text-white/85 sm:text-white/90 mt-1.5 sm:mt-1 break-words">
              {address ? `${area} · ${address}` : area}
            </p>
          </div>

          {displayPhotos.length > 0 ? (
            <div className="hidden sm:block">
              <button
                type="button"
                onClick={() => onOpenLightbox(0)}
                className="pointer-events-auto dp-pub-btn dp-pub-btn--sm dp-pub-btn--white !rounded-full shadow-md"
              >
                <Images size={15} aria-hidden="true" />
                <span>Lihat Semua Foto ({displayPhotos.length})</span>
              </button>
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  if (variant === "compact_c") {
    const safeSlideIdx =
      displayPhotos.length > 0
        ? Math.min(slideIdx, displayPhotos.length - 1)
        : 0;
    const activePhoto = displayPhotos[safeSlideIdx] ?? displayPhotos[0];
    const stripPhotos = displayPhotos.slice(0, 5);
    const extraCount = Math.max(0, displayPhotos.length - 5);
    const stripCols =
      stripPhotos.length === 2
        ? "grid-cols-2"
        : stripPhotos.length === 3
          ? "grid-cols-3"
          : stripPhotos.length === 4
            ? "grid-cols-4"
            : "grid-cols-5";

    return (
      <div id={sectionId} className="flex flex-col gap-2.5 h-full">
        <div className="relative overflow-hidden rounded-xl border border-[#E6E3DC] dark:border-white/12 bg-black/[0.04] h-[235px] sm:h-[285px]">
          {activePhoto ? (
            <div className="block w-full h-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activePhoto.fullUrl}
                alt={projectName}
                className="w-full h-full object-cover"
              />
            </div>
          ) : (
            <ProjectCoverArtwork
              housingType={housingType}
              status={status}
              name={projectName}
              coverUrl={null}
              fill
            />
          )}
          {displayPhotos.length > 0 ? (
            <button
              type="button"
              onClick={() => onOpenLightbox(safeSlideIdx)}
              className="dp-pub-btn dp-pub-btn--sm dp-pub-btn--white !rounded-lg absolute bottom-2.5 right-2.5 z-10 shadow-md"
            >
              <Images size={14} aria-hidden="true" />
              <span>Lihat Semua Foto ({displayPhotos.length})</span>
            </button>
          ) : null}
        </div>

        {stripPhotos.length > 1 ? (
          <div className={`grid ${stripCols} gap-2`}>
            {stripPhotos.map((photo, idx) => {
              const selected = idx === safeSlideIdx;
              const isLastWithMore = idx === 4 && extraCount > 0;
              return (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() =>
                    isLastWithMore ? onOpenLightbox(idx) : setSlideIdx(idx)
                  }
                  className={`dp-pub-motion-btn relative h-[64px] overflow-hidden rounded-lg p-0 bg-transparent cursor-pointer border-2 ${
                    selected
                      ? "border-[#268558] opacity-100"
                      : "border-transparent opacity-80 hover:opacity-100"
                  }`}
                  aria-label={
                    isLastWithMore
                      ? `Lihat ${extraCount + 1} foto lainnya`
                      : `Pilih foto ${idx + 1}`
                  }
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.thumbnailUrl}
                    alt={`${projectName} #${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                  {isLastWithMore ? (
                    <span className="absolute inset-0 bg-black/55 text-white text-[11px] font-semibold flex items-center justify-center">
                      +{extraCount} Foto
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
    );
  }

  if (variant === "bento_d") {
    const safeSlideIdx =
      displayPhotos.length > 0
        ? Math.min(slideIdx, displayPhotos.length - 1)
        : 0;
    const activePhoto = displayPhotos[safeSlideIdx] ?? displayPhotos[0];
    const thumbs = displayPhotos.slice(0, 3);
    const extraCount = Math.max(0, displayPhotos.length - 3);
    const thumbCols = thumbs.length === 2 ? "grid-cols-2" : "grid-cols-3";

    return (
      <div id={sectionId} className="flex flex-col gap-2.5 h-full">
        <div className="relative overflow-hidden rounded-2xl border border-[#E5E4DE] dark:border-white/12 bg-black/[0.04] h-[240px] sm:h-[285px] lg:h-[305px]">
          {activePhoto ? (
            <div className="block w-full h-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activePhoto.fullUrl}
                alt={projectName}
                className="w-full h-full object-cover"
              />
            </div>
          ) : (
            <ProjectCoverArtwork
              housingType={housingType}
              status={status}
              name={projectName}
              coverUrl={null}
              fill
            />
          )}
          {displayPhotos.length > 0 ? (
            <button
              type="button"
              onClick={() => onOpenLightbox(safeSlideIdx)}
              className="dp-pub-btn dp-pub-btn--sm dp-pub-btn--white !rounded-xl absolute bottom-3 right-3 z-10 shadow-md"
            >
              <LayoutGrid size={14} aria-hidden="true" />
              <span>Lihat Semua Foto ({displayPhotos.length})</span>
            </button>
          ) : null}
        </div>

        {thumbs.length > 1 ? (
          <div className={`grid ${thumbCols} gap-2.5`}>
            {thumbs.map((photo, idx) => {
              const selected = idx === safeSlideIdx;
              const showMoreOverlay = idx === 2 && extraCount > 0;
              return (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() =>
                    showMoreOverlay ? onOpenLightbox(idx) : setSlideIdx(idx)
                  }
                  className={`dp-pub-motion-btn relative h-[76px] overflow-hidden rounded-xl p-0 bg-transparent cursor-pointer border-2 ${
                    selected
                      ? "border-[#134E3A] opacity-100"
                      : "border-transparent opacity-80 hover:opacity-100"
                  }`}
                  aria-label={
                    showMoreOverlay
                      ? `Lihat ${displayPhotos.length} foto`
                      : `Pilih foto ${idx + 1}`
                  }
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.thumbnailUrl}
                    alt={`${projectName} #${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                  {showMoreOverlay ? (
                    <span className="absolute inset-0 bg-black/55 text-white text-[12px] font-semibold flex items-center justify-center">
                      +{extraCount} Foto
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
    );
  }

  if (variant === "filmstrip_f") {
    const safeSlideIdx =
      displayPhotos.length > 0
        ? Math.min(slideIdx, displayPhotos.length - 1)
        : 0;
    const activePhoto = displayPhotos[safeSlideIdx] ?? displayPhotos[0];
    const thumbRow = displayPhotos.slice(0, 4);

    return (
      <div id={sectionId} className="flex flex-col gap-3">
        <div className="relative overflow-hidden rounded-2xl border border-[#E6DEC8] dark:border-white/12 bg-black/[0.04]">
          {activePhoto ? (
            <div className="block w-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activePhoto.fullUrl}
                alt={projectName}
                className="w-full h-[250px] sm:h-[350px] lg:h-[410px] object-cover"
              />
            </div>
          ) : (
            <div className="h-[250px] sm:h-[330px]">
              <ProjectCoverArtwork
                housingType={housingType}
                status={status}
                name={projectName}
                coverUrl={null}
                fill
              />
            </div>
          )}

          {displayPhotos.length > 1 ? (
            <>
              <button
                type="button"
                onClick={() =>
                  setSlideIdx(
                    (safeSlideIdx - 1 + displayPhotos.length) %
                      displayPhotos.length
                  )
                }
                className="dp-pub-motion-btn dp-pub-icon-left absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/95 text-[#18342A] flex items-center justify-center shadow-md border border-black/10 cursor-pointer"
                aria-label="Foto sebelumnya"
              >
                <ChevronLeft size={18} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setSlideIdx((safeSlideIdx + 1) % displayPhotos.length)
                }
                className="dp-pub-motion-btn dp-pub-icon-right absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/95 text-[#18342A] flex items-center justify-center shadow-md border border-black/10 cursor-pointer"
                aria-label="Foto berikutnya"
              >
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </>
          ) : null}

          {displayPhotos.length > 0 ? (
            <button
              type="button"
              onClick={() => onOpenLightbox(safeSlideIdx)}
              className="dp-pub-motion-btn dp-pub-sheen absolute bottom-3 right-3 z-10 inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-full border text-[12.5px] font-semibold backdrop-blur-md cursor-pointer transition-all bg-[linear-gradient(180deg,#FFFDF9_0%,#F6EFE2_58%,#ECE2CF_100%)] border-[#C8A66A] text-[#18342A] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_6px_16px_rgba(24,52,42,0.22)] hover:bg-[linear-gradient(180deg,#FFFFFF_0%,#FAF4E8_58%,#F0E6D3_100%)] hover:border-[#B68D46] dark:bg-[linear-gradient(180deg,#234236_0%,#183026_55%,#11231B_100%)] dark:border-[#D9B16A]/65 dark:text-[#FAF5EA] dark:shadow-[inset_0_1px_0_rgba(245,222,179,0.24),0_8px_20px_rgba(0,0,0,0.45)] dark:hover:bg-[linear-gradient(180deg,#2B5142_0%,#1E3B2F_55%,#152C22_100%)] dark:hover:border-[#E5C27D]"
            >
              <Images size={14} aria-hidden="true" />
              <span>
                Lihat Semua Foto ({safeSlideIdx + 1}/{displayPhotos.length})
              </span>
            </button>
          ) : null}
        </div>

        {thumbRow.length > 1 ? (
          <div className="flex items-center justify-center gap-2.5 overflow-x-auto pb-1">
            {thumbRow.map((photo, idx) => {
              const selected = idx === safeSlideIdx;
              return (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => setSlideIdx(idx)}
                  className={`dp-pub-motion-btn shrink-0 w-[112px] h-[70px] overflow-hidden rounded-xl p-0 bg-transparent cursor-pointer border-2 ${
                    selected
                      ? "border-[#134E3A] opacity-100 shadow-sm"
                      : "border-transparent opacity-70 hover:opacity-100"
                  }`}
                  aria-label={`Tampilkan foto ${idx + 1}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.thumbnailUrl}
                    alt={`${projectName} #${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
    );
  }

  // Mosaic A (8px gutter, 1 button) dan Mosaic E (3px hairline gap, dual buttons)
  const isTightMosaic = variant === "mosaic_e";
  const mainPhoto = displayPhotos[0];
  const sidePhotos = displayPhotos.slice(1, 3);

  return (
    <div
      id={sectionId}
      className={`relative overflow-hidden rounded-2xl border border-[#E6E3DC] dark:border-white/12 ${
        isTightMosaic ? "bg-white dark:bg-[#1A1815]" : "bg-black/[0.04]"
      }`}
    >
      {displayPhotos.length <= 1 ? (
        mainPhoto ? (
          <div className="block w-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={mainPhoto.fullUrl}
              alt={projectName}
              className="w-full h-[250px] sm:h-[340px] lg:h-[380px] object-cover"
            />
          </div>
        ) : (
          <div className="h-[240px] sm:h-[300px]">
            <ProjectCoverArtwork
              housingType={housingType}
              status={status}
              name={projectName}
              coverUrl={null}
            />
          </div>
        )
      ) : sidePhotos.length === 1 ? (
        <div
          className={`grid grid-cols-1 md:grid-cols-12 md:grid-rows-1 h-auto md:h-[380px] overflow-hidden ${
            isTightMosaic ? "gap-[3px]" : "gap-2"
          }`}
        >
          <div className="md:col-span-8 block w-full h-[220px] md:h-full min-h-0 overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={mainPhoto.fullUrl}
              alt={projectName}
              className="block w-full h-full object-cover"
            />
          </div>
          <div className="md:col-span-4 block w-full h-[180px] md:h-full min-h-0 overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={sidePhotos[0].fullUrl}
              alt={`${projectName} 2`}
              className="block w-full h-full object-cover"
            />
          </div>
        </div>
      ) : (
        <div
          className={`grid grid-cols-1 md:grid-cols-12 md:grid-rows-1 h-auto md:h-[380px] overflow-hidden ${
            isTightMosaic ? "gap-[3px]" : "gap-2"
          }`}
        >
          <div className="md:col-span-8 block w-full h-[220px] md:h-full min-h-0 overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={mainPhoto.fullUrl}
              alt={projectName}
              className="block w-full h-full object-cover"
            />
          </div>
          <div
            className={`md:col-span-4 grid grid-cols-2 grid-rows-1 md:grid-cols-1 md:grid-rows-2 h-[120px] md:h-full min-h-0 overflow-hidden ${
              isTightMosaic ? "gap-[3px]" : "gap-2"
            }`}
          >
            {sidePhotos.map((photo, idx) => (
              <div
                key={photo.id}
                className="block w-full h-full min-h-0 overflow-hidden"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.thumbnailUrl}
                  alt={`${projectName} #${idx + 2}`}
                  className="block w-full h-full object-cover"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="absolute bottom-3 right-3 z-10 flex flex-wrap items-center gap-1.5">
        {displayPhotos.length > 0 ? (
          <button
            type="button"
            onClick={() => onOpenLightbox(0)}
            className={`dp-pub-btn dp-pub-btn--sm dp-pub-btn--white shadow-md ${
              isTightMosaic ? "!rounded-full" : "!rounded-xl"
            }`}
          >
            {isTightMosaic ? (
              <LayoutGrid size={14} aria-hidden="true" />
            ) : (
              <Images size={14} aria-hidden="true" />
            )}
            <span>Lihat Semua Foto ({displayPhotos.length})</span>
          </button>
        ) : null}

        {isTightMosaic && brochureId ? (
          <Link
            href={
              brochureCatalogId
                ? `/brosur/${brochureId}?fromCatalog=${brochureCatalogId}&fromDetail=1`
                : brochureShareId
                  ? `/brosur/${brochureId}?fromShare=${brochureShareId}`
                  : `/brosur/${brochureId}`
            }
            className="dp-pub-btn dp-pub-btn--sm dp-pub-btn--white !rounded-full shadow-md"
          >
            <FileText size={14} aria-hidden="true" />
            <span>Cek Brosur</span>
          </Link>
        ) : null}
      </div>
    </div>
  );
}
