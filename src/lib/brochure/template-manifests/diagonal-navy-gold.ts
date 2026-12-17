import type { TemplateManifest } from "@/lib/brochure/manifests";

export const manifest: TemplateManifest = {
  "id": "diagonal_navy_gold",
  "name": "Klasik Diagonal Navy Emas",
  "subtitle": "Belahan diagonal tegas, 5 foto jajaran genjang & footer pita emas",
  "formatLabel": "A4 Portrait",
  "aspectRatio": "210 / 297",
  "gallerySlotCount": 5,
  "galleryLabelsSupported": false,
  "defaultGalleryLabels": [
    "Ruang Tamu",
    "Kamar Utama",
    "Dapur",
    "Teras",
    "Area Taman"
  ],
  "gallerySlotLabels": [
    "Baris Tengah 1 (Kiri)",
    "Baris Tengah 2 (Tengah)",
    "Baris Tengah 3 (Kanan)",
    "Baris Bawah 1 (Kiri)",
    "Baris Bawah 2 (Kanan)"
  ],
  "heroSlotLabel": "Foto Utama Fasad (Kiri Atas Diagonal)",
  "gallerySlotDescription": "5 foto galeri jajaran genjang (3 foto di tengah kanan + 2 foto di kanan bawah).",
  "maxFeatures": 6,
  "defaultPalette": {
    "bg": "#FFFFFF",
    "surface": "#F5F6F8",
    "primary": "#232B3E",
    "secondary": "#1C99A0",
    "accent": "#F6CC4C",
    "onPrimary": "#FFFFFF",
    "onAccent": "#232B3E",
    "text": "#232B3E",
    "muted": "#4B5260",
    "border": "#DDE1E8"
  },
  "contentFields": {
    "hasBrandTagline": true,
    "hasTagline": true,
    "hasSubheadline": false,
    "hasPromoBadge": false,
    "hasPillTag": false,
    "hasCtaLabel": false,
    "hasPriceFallbackCta": true,
    "hasCalloutText": true,
    "hasSecondaryCopy": true,
    "hasBenefits": false,
    "hasSalesName": false,
    "hasSecondaryPhone": true,
    "hasEmail": true,
    "hasWebsite": true
  },
  "fieldLabels": {
    "tagline": "Baris 1 Headline Emas",
    "calloutText": "Teks Blok Teal Kiri Bawah",
    "secondaryHeading": "Judul Blok Kedua (Kiri Bawah)"
  }
};
