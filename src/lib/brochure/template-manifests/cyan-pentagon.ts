import type { TemplateManifest } from "@/lib/brochure/manifests";

export const manifest: TemplateManifest = {
  "id": "cyan_pentagon",
  "name": "Cyan Geometris",
  "subtitle": "Kartu atap pentagon cyan, galeri bento 2+1 berlabel & tombol Call Now",
  "formatLabel": "A4 Portrait",
  "aspectRatio": "210 / 297",
  "gallerySlotCount": 3,
  "galleryLabelsSupported": true,
  "defaultGalleryLabels": [
    "Kamar Tidur",
    "Dapur",
    "Ruang Tamu"
  ],
  "gallerySlotLabels": [
    "Bento Kiri Atas (cth: Kamar Tidur)",
    "Bento Kanan Atas (cth: Dapur)",
    "Bento Bawah Lebar (cth: Ruang Tamu)"
  ],
  "heroSlotLabel": "Foto Utama Fasad (Atas dengan Gelombang Cyan)",
  "gallerySlotDescription": "3 foto interior grid bento 2+1 dengan label segitiga.",
  "maxFeatures": 4,
  "defaultPalette": {
    "bg": "#FFFFFF",
    "surface": "#E7E8EA",
    "primary": "#0EA8CC",
    "secondary": "#0B89A8",
    "accent": "#0EA8CC",
    "onPrimary": "#FFFFFF",
    "onAccent": "#FFFFFF",
    "text": "#252A30",
    "muted": "#4E5660",
    "border": "#D5D9DF"
  },
  "contentFields": {
    "hasBrandTagline": false,
    "hasTagline": true,
    "hasSubheadline": false,
    "hasPromoBadge": false,
    "hasPillTag": false,
    "hasCtaLabel": true,
    "hasCalloutText": true,
    "hasSecondaryCopy": true,
    "hasBenefits": false,
    "hasSalesName": false,
    "hasSecondaryPhone": false,
    "hasEmail": true,
    "hasWebsite": true
  },
  "fieldLabels": {
    "tagline": "Baris 1 Judul Pentagon",
    "calloutText": "Kutipan di Atas Tombol CTA",
    "ctaLabel": "Judul Tombol CTA Bawah",
    "secondaryHeading": "Judul Blok Kiri (Keunggulan)"
  }
};
