import type { BrochureTemplateId, BrochureThemeId } from "@/lib/brochure/schema";
import { manifest as botanicalCoral } from "@/lib/brochure/template-manifests/botanical-coral";
import { manifest as capsuleNavyGold } from "@/lib/brochure/template-manifests/capsule-navy-gold";
import { manifest as cyanPentagon } from "@/lib/brochure/template-manifests/cyan-pentagon";
import { manifest as diagonalNavyGold } from "@/lib/brochure/template-manifests/diagonal-navy-gold";
import { manifest as emeraldMinimal } from "@/lib/brochure/template-manifests/emerald-minimal";
import { manifest as limeIsometric } from "@/lib/brochure/template-manifests/lime-isometric";
import { manifest as mustardSlate } from "@/lib/brochure/template-manifests/mustard-slate";
import { manifest as navyChevron } from "@/lib/brochure/template-manifests/navy-chevron";
import { manifest as navyCurveAmber } from "@/lib/brochure/template-manifests/navy-curve-amber";
import { manifest as tealGlass } from "@/lib/brochure/template-manifests/teal-glass";

export interface BrochurePalette {
  bg: string;
  surface: string;
  primary: string;
  secondary: string;
  accent: string;
  onPrimary: string;
  onAccent: string;
  text: string;
  muted: string;
  border: string;
}

export interface TemplateContentFlags {
  hasBrandTagline: boolean;
  hasTagline: boolean;
  hasSubheadline: boolean;
  hasPromoBadge: boolean;
  hasPillTag: boolean;
  hasCtaLabel: boolean;
  hasPriceFallbackCta?: boolean;
  hasCalloutText: boolean;
  hasSecondaryCopy: boolean;
  hasBenefits: boolean;
  hasSalesName: boolean;
  hasSecondaryPhone: boolean;
  hasEmail: boolean;
  hasWebsite: boolean;
}

export interface TemplateFieldLabels {
  tagline?: string;
  subheadline?: string;
  promoBadge?: string;
  pillTag?: string;
  ctaLabel?: string;
  calloutText?: string;
  secondaryHeading?: string;
  secondaryDescription?: string;
  features?: string;
}

export interface TemplateManifest {
  id: BrochureTemplateId;
  name: string;
  subtitle: string;
  formatLabel: string;
  aspectRatio: string;
  gallerySlotCount: number;
  galleryLabelsSupported: boolean;
  defaultGalleryLabels: string[];
  gallerySlotLabels: string[];
  heroSlotLabel: string;
  gallerySlotDescription: string;
  maxFeatures: number;
  defaultPalette: BrochurePalette;
  contentFields: TemplateContentFlags;
  fieldLabels?: TemplateFieldLabels;
}

export const BROCHURE_MANIFESTS: Record<BrochureTemplateId, TemplateManifest> = {
  teal_glass: tealGlass,
  navy_chevron: navyChevron,
  botanical_coral: botanicalCoral,
  diagonal_navy_gold: diagonalNavyGold,
  capsule_navy_gold: capsuleNavyGold,
  emerald_minimal: emeraldMinimal,
  navy_curve_amber: navyCurveAmber,
  mustard_slate: mustardSlate,
  cyan_pentagon: cyanPentagon,
  lime_isometric: limeIsometric,
};

export const BROCHURE_MANIFEST_LIST: TemplateManifest[] = Object.values(
  BROCHURE_MANIFESTS
);

export interface BrochurePresetTheme {
  id: BrochureThemeId;
  name: string;
  palette: Partial<BrochurePalette> | null;
}

export const BROCHURE_PRESET_THEMES: BrochurePresetTheme[] = [
  { id: "template_default", name: "Warna Asli Template", palette: null },
  {
    id: "forest_gold",
    name: "Hijau Hutan & Emas",
    palette: {
      bg: "#FAF8F4",
      surface: "#F2EFE8",
      primary: "#182720",
      secondary: "#24382F",
      accent: "#C89B54",
      onPrimary: "#FAF8F5",
      onAccent: "#182720",
      text: "#182720",
      muted: "#45544B",
      border: "#DED8CC",
    },
  },
  {
    id: "warm_ivory",
    name: "Gading & Terakota",
    palette: {
      bg: "#FCF9F4",
      surface: "#F4EDE2",
      primary: "#2F241D",
      secondary: "#44342A",
      accent: "#B85632",
      onPrimary: "#FAF6F0",
      onAccent: "#FFFFFF",
      text: "#241B15",
      muted: "#5A4E44",
      border: "#E2D7C8",
    },
  },
  {
    id: "charcoal_slate",
    name: "Charcoal Modern",
    palette: {
      bg: "#FFFFFF",
      surface: "#F4F5F6",
      primary: "#1B2124",
      secondary: "#2C353A",
      accent: "#0F5132",
      onPrimary: "#F8FAFB",
      onAccent: "#FFFFFF",
      text: "#14181A",
      muted: "#4B5257",
      border: "#DCE0E3",
    },
  },
  {
    id: "navy_classic",
    name: "Navy Profesional",
    palette: {
      bg: "#FAFBFD",
      surface: "#EFF3F8",
      primary: "#13243D",
      secondary: "#1D3559",
      accent: "#C5963E",
      onPrimary: "#F6F9FC",
      onAccent: "#13243D",
      text: "#101E33",
      muted: "#43536B",
      border: "#D4DDE9",
    },
  },
];

function hexLuminance(hex: string): number {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function readableTextOn(bgHex: string): string {
  return hexLuminance(bgHex) > 0.36 ? "#182026" : "#FFFFFF";
}

export function resolveBrochurePalette(
  templateId: BrochureTemplateId,
  themeId: BrochureThemeId,
  customColors?: { primary?: string | null; accent?: string | null } | null
): BrochurePalette {
  const manifest = BROCHURE_MANIFESTS[templateId] ?? BROCHURE_MANIFESTS.teal_glass;
  const preset = BROCHURE_PRESET_THEMES.find((t) => t.id === themeId);
  const base: BrochurePalette = {
    ...manifest.defaultPalette,
    ...(preset?.palette ?? {}),
  };

  if (customColors?.primary) {
    base.primary = customColors.primary;
    base.onPrimary = readableTextOn(customColors.primary);
  }

  if (customColors?.accent) {
    base.accent = customColors.accent;
    base.onAccent = readableTextOn(customColors.accent);
  }

  return base;
}
