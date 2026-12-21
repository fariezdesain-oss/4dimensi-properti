export const PUBLIC_PROJECT_LAYOUT_IDS = [
  "portal_modern",
  "editorial_luxury",
  "compact_split",
  "architectural_bento",
  "zillow_premier",
  "warm_tropical",
] as const;

export type PublicProjectLayoutId = (typeof PUBLIC_PROJECT_LAYOUT_IDS)[number];

export const DEFAULT_PUBLIC_LAYOUT_ID: PublicProjectLayoutId = "portal_modern";

export interface PublicProjectLayoutMeta {
  id: PublicProjectLayoutId;
  code: "A" | "B" | "C" | "D" | "E" | "F";
  name: string;
  tagline: string;
  highlight: string;
}

export const PUBLIC_PROJECT_LAYOUTS: PublicProjectLayoutMeta[] = [
  {
    id: "portal_modern",
    code: "A",
    name: "Portal Properti Modern",
    tagline: "Galeri mosaic lebar + sticky card putih & unit adaptif",
    highlight: "Standar Portal Properti",
  },
  {
    id: "editorial_luxury",
    code: "B",
    name: "Editorial Properti Mewah",
    tagline: "Hero banner lebar + navigasi cepat & kartu sales minimalis",
    highlight: "Tampilan Premium",
  },
  {
    id: "compact_split",
    code: "C",
    name: "Katalog Ringkas",
    tagline: "Foto & ringkasan sejajar di atas, deskripsi & unit penuh di bawah",
    highlight: "Info Kunci Sekilas",
  },
  {
    id: "architectural_bento",
    code: "D",
    name: "Developer Showcase Bento",
    tagline: "3 lapis kartu geometris sejajar: Hero, Info Strip, & Katalog",
    highlight: "Paling Seimbang",
  },
  {
    id: "zillow_premier",
    code: "E",
    name: "Galeri Lebar & Kartu Hijau",
    tagline: "Galeri 3 panel + kartu sales hijau gelap ringkas anti-kosong",
    highlight: "Kontras Brand Khas",
  },
  {
    id: "warm_tropical",
    code: "F",
    name: "Hunian Hangat (Warm Living)",
    tagline: "Nuansa krem hangat + galeri filmstrip interaktif ramah mata",
    highlight: "Nyaman Dibaca Lama",
  },
];

export function normalizePublicLayoutId(raw: unknown): PublicProjectLayoutId {
  if (
    typeof raw === "string" &&
    (PUBLIC_PROJECT_LAYOUT_IDS as readonly string[]).includes(raw)
  ) {
    return raw as PublicProjectLayoutId;
  }
  return DEFAULT_PUBLIC_LAYOUT_ID;
}

export function getPublicDetailShareUrl(shareId: string): string {
  if (typeof window !== "undefined" && window.location?.origin) {
    return `${window.location.origin}/publik/${shareId}`;
  }
  return `/publik/${shareId}`;
}

export function getPublicCanvasBgClass(
  layoutId: PublicProjectLayoutId
): string {
  switch (layoutId) {
    case "editorial_luxury":
      return "bg-[#FAF9F5] dark:bg-[#11100E]";
    case "compact_split":
      return "bg-[#F4F3EE] dark:bg-[#11100E]";
    case "architectural_bento":
      return "bg-[#F6F5F0] dark:bg-[#11100E]";
    case "zillow_premier":
      return "bg-[#F8F9F8] dark:bg-[#11100E]";
    case "warm_tropical":
      return "bg-[#F6F3EC] dark:bg-[#11100E]";
    case "portal_modern":
    default:
      return "bg-[#F8F7F4] dark:bg-[#11100E]";
  }
}
