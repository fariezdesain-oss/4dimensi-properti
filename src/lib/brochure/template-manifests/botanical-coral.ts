import type { TemplateManifest } from "@/lib/brochure/manifests";

export const manifest: TemplateManifest = {
  "id": "botanical_coral",
  "name": "Asri Botanical Coral",
  "subtitle": "Editorial minimalis dengan sudut kuarter lingkaran & kartu harga koral",
  "formatLabel": "A4 Portrait",
  "aspectRatio": "210 / 297",
  "gallerySlotCount": 1,
  "galleryLabelsSupported": false,
  "defaultGalleryLabels": [
    "Sudut Interior / Taman"
  ],
  "gallerySlotLabels": [
    "Foto Interior Atas (Latar Dekoratif)"
  ],
  "heroSlotLabel": "Foto Utama Properti (Tengah Kiri)",
  "gallerySlotDescription": "1 foto lifestyle/interior di kanan atas berbingkai sudut melengkung.",
  "maxFeatures": 8,
  "defaultPalette": {
    "bg": "#FFFFFF",
    "surface": "#F0F1EF",
    "primary": "#3D5941",
    "secondary": "#2C4230",
    "accent": "#FF635B",
    "onPrimary": "#FFFFFF",
    "onAccent": "#FFFFFF",
    "text": "#3D5941",
    "muted": "#4D6051",
    "border": "#DCE2DC"
  },
  "contentFields": {
    "hasBrandTagline": false,
    "hasTagline": true,
    "hasSubheadline": false,
    "hasPromoBadge": false,
    "hasPillTag": false,
    "hasCtaLabel": false,
    "hasCalloutText": false,
    "hasSecondaryCopy": false,
    "hasBenefits": false,
    "hasSalesName": true,
    "hasSecondaryPhone": false,
    "hasEmail": true,
    "hasWebsite": true
  },
  "fieldLabels": {
    "tagline": "Tagline di Bawah Judul"
  }
};
