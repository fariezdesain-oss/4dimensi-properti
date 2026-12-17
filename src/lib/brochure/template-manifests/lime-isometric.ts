import type { TemplateManifest } from "@/lib/brochure/manifests";

export const manifest: TemplateManifest = {
  "id": "lime_isometric",
  "name": "Limau Prisma",
  "subtitle": "Potongan diagonal mozaik segitiga limau, kartu harga heksagon & ruang lega",
  "formatLabel": "A4 Portrait",
  "aspectRatio": "210 / 297",
  "gallerySlotCount": 1,
  "galleryLabelsSupported": false,
  "defaultGalleryLabels": [
    "Detail Interior"
  ],
  "gallerySlotLabels": [
    "Foto Aksen Kanan Bawah (Di Balik Heksagon)"
  ],
  "heroSlotLabel": "Foto Utama Properti (Diagonal Kanan Atas)",
  "gallerySlotDescription": "1 foto aksen di kanan bawah di balik heksagon harga (bila kosong, otomatis memakai potongan detail foto utama).",
  "maxFeatures": 6,
  "defaultPalette": {
    "bg": "#FFFFFF",
    "surface": "#F3F8EC",
    "primary": "#111410",
    "secondary": "#6BB320",
    "accent": "#8ED42B",
    "onPrimary": "#FFFFFF",
    "onAccent": "#FFFFFF",
    "text": "#151914",
    "muted": "#3B4239",
    "border": "#E2EAD6"
  },
  "contentFields": {
    "hasBrandTagline": true,
    "hasTagline": true,
    "hasSubheadline": false,
    "hasPromoBadge": false,
    "hasPillTag": false,
    "hasCtaLabel": false,
    "hasPriceFallbackCta": true,
    "hasCalloutText": false,
    "hasSecondaryCopy": false,
    "hasBenefits": false,
    "hasSalesName": false,
    "hasSecondaryPhone": true,
    "hasEmail": true,
    "hasWebsite": true
  },
  "fieldLabels": {
    "tagline": "Eyebrow di Atas Judul (cth: HUNIAN MODERN)"
  }
};
