"use client";

import { useMemo } from "react";
import { UnitMediaLightbox } from "@/components/perumahan/UnitMediaLightbox";
import type { UnitMediaItem } from "@/lib/unit-assets";

export interface PublicLightboxPhoto {
  id?: string;
  fullUrl: string;
  thumbnailUrl?: string;
}

interface PublicPhotoLightboxModalProps {
  photos: PublicLightboxPhoto[];
  coverUrl?: string | null;
  activeIndex: number | null;
  projectName: string;
  onChangeIndex?: (nextIndex: number) => void;
  onClose: () => void;
}

export function PublicPhotoLightboxModal({
  photos,
  coverUrl,
  activeIndex,
  projectName,
  onClose,
}: PublicPhotoLightboxModalProps) {
  const mediaItems = useMemo<UnitMediaItem[]>(() => {
    if (photos.length > 0) {
      return photos.map((photo, idx) => {
        const id = photo.id ?? `photo-${idx}`;
        return {
          id,
          assetId: id,
          kind: "unit_photo",
          label: null,
          thumbnailUrl: photo.thumbnailUrl ?? photo.fullUrl,
          fullUrl: photo.fullUrl,
        };
      });
    }
    if (coverUrl) {
      return [
        {
          id: "cover",
          assetId: "cover",
          kind: "unit_photo",
          label: null,
          thumbnailUrl: coverUrl,
          fullUrl: coverUrl,
        },
      ];
    }
    return [];
  }, [photos, coverUrl]);

  const isOpen =
    activeIndex !== null &&
    mediaItems.length > 0 &&
    Boolean(mediaItems[activeIndex]);
  const safeIndex =
    activeIndex !== null && mediaItems.length > 0
      ? Math.min(Math.max(activeIndex, 0), mediaItems.length - 1)
      : 0;

  return (
    <UnitMediaLightbox
      open={isOpen}
      onClose={onClose}
      title={projectName}
      subtitle="Galeri Foto Perumahan"
      projectName={projectName}
      photoPrefix="Foto"
      unitPhotos={mediaItems}
      floorPlans={[]}
      initialTab="unit_photo"
      initialIndex={safeIndex}
    />
  );
}
