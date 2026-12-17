import type { ComponentType } from "react";
import type { BrochureTemplateProps } from "@/components/brochure/templates/shared";
import type { BrochureTemplateId } from "@/lib/brochure/schema";
import {
  MiniPreview as BotanicalCoralMini,
  Template as BotanicalCoral,
} from "@/components/brochure/templates/botanical-coral";
import {
  MiniPreview as CapsuleNavyGoldMini,
  Template as CapsuleNavyGold,
} from "@/components/brochure/templates/capsule-navy-gold";
import {
  MiniPreview as CyanPentagonMini,
  Template as CyanPentagon,
} from "@/components/brochure/templates/cyan-pentagon";
import {
  MiniPreview as DiagonalNavyGoldMini,
  Template as DiagonalNavyGold,
} from "@/components/brochure/templates/diagonal-navy-gold";
import {
  MiniPreview as EmeraldMinimalMini,
  Template as EmeraldMinimal,
} from "@/components/brochure/templates/emerald-minimal";
import {
  MiniPreview as LimeIsometricMini,
  Template as LimeIsometric,
} from "@/components/brochure/templates/lime-isometric";
import {
  MiniPreview as MustardSlateMini,
  Template as MustardSlate,
} from "@/components/brochure/templates/mustard-slate";
import {
  MiniPreview as NavyChevronMini,
  Template as NavyChevron,
} from "@/components/brochure/templates/navy-chevron";
import {
  MiniPreview as NavyCurveAmberMini,
  Template as NavyCurveAmber,
} from "@/components/brochure/templates/navy-curve-amber";
import {
  MiniPreview as TealGlassMini,
  Template as TealGlass,
} from "@/components/brochure/templates/teal-glass";

export interface TemplateRegistryEntry {
  Template: ComponentType<BrochureTemplateProps>;
  MiniPreview: ComponentType;
}

export const TEMPLATE_REGISTRY: Record<BrochureTemplateId, TemplateRegistryEntry> = {
  teal_glass: { Template: TealGlass, MiniPreview: TealGlassMini },
  navy_chevron: { Template: NavyChevron, MiniPreview: NavyChevronMini },
  botanical_coral: { Template: BotanicalCoral, MiniPreview: BotanicalCoralMini },
  diagonal_navy_gold: {
    Template: DiagonalNavyGold,
    MiniPreview: DiagonalNavyGoldMini,
  },
  capsule_navy_gold: {
    Template: CapsuleNavyGold,
    MiniPreview: CapsuleNavyGoldMini,
  },
  emerald_minimal: { Template: EmeraldMinimal, MiniPreview: EmeraldMinimalMini },
  navy_curve_amber: { Template: NavyCurveAmber, MiniPreview: NavyCurveAmberMini },
  mustard_slate: { Template: MustardSlate, MiniPreview: MustardSlateMini },
  cyan_pentagon: { Template: CyanPentagon, MiniPreview: CyanPentagonMini },
  lime_isometric: { Template: LimeIsometric, MiniPreview: LimeIsometricMini },
};
