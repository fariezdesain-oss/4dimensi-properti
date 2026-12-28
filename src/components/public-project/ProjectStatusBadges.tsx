"use client";

import { Building2, MapPin } from "lucide-react";
import { formatHousingType, type HousingType } from "@/lib/format";
import {
  formatPropertyType,
  getActiveStatusLabel,
  getSoldOutLabel,
  normalizePropertyType,
  supportsHousingType,
  type PropertyType,
} from "@/lib/property-type";
import type { PublicProjectLayoutId } from "@/lib/public-project-layouts";

export interface ProjectStatusBadgesProps {
  layoutId: PublicProjectLayoutId;
  propertyType?: PropertyType;
  housingType: HousingType;
  status: "active" | "sold_out";
  developerName?: string | null;
  area?: string | null;
  className?: string;
}

export function ProjectStatusBadges({
  layoutId,
  propertyType,
  housingType,
  status,
  developerName,
  area,
  className = "",
}: ProjectStatusBadgesProps) {
  const propType = normalizePropertyType(propertyType);
  const showHousing = supportsHousingType(propType);
  const isSubsidi = showHousing && housingType === "subsidi";
  const isSoldOut = status === "sold_out";
  const housingLabel = showHousing
    ? formatHousingType(housingType)
    : formatPropertyType(propType);
  const statusLabel = isSoldOut
    ? getSoldOutLabel(propType)
    : getActiveStatusLabel(propType);

  switch (layoutId) {
    // Gaya B: Editorial Properti Mewah — Architectural Hairline Glass Tags
    case "editorial_luxury":
      return (
        <div className={`flex flex-wrap items-center gap-2 ${className}`}>
          <span
            className={`inline-flex items-center rounded-[4px] px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.12em] backdrop-blur-sm border ${
              isSubsidi
                ? "bg-[#0F1E36]/75 border-[#93C5FD]/60 text-[#DBEAFE]"
                : "bg-[#102018]/75 border-[#E4C796]/60 text-[#F7E7C6]"
            }`}
          >
            {housingLabel}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.1em] backdrop-blur-sm border ${
              isSoldOut
                ? "bg-[#7F1D1D]/85 border-red-300/50 text-red-100"
                : "bg-[#134E3A]/85 border-[#6EE7B7]/45 text-[#ECFDF5]"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isSoldOut ? "bg-red-300" : "bg-[#6EE7B7]"
              }`}
              aria-hidden="true"
            />
            <span>{statusLabel}</span>
          </span>
        </div>
      );

    // Gaya C: Katalog Ringkas — Unified Segmented Rail
    case "compact_split":
      return (
        <div className={`flex flex-wrap items-center ${className}`}>
          <div className="inline-flex items-center divide-x divide-[#DDD8CE] dark:divide-white/15 rounded-md border border-[#DDD8CE] dark:border-white/15 bg-[#F7F6F2] dark:bg-white/[0.04] overflow-hidden text-[11px] font-semibold leading-none">
            <span
              className={`px-2.5 py-1.5 ${
                isSubsidi
                  ? "text-[#1D4ED8] dark:text-[#93C5FD]"
                  : "text-[#171412] dark:text-[#F5F2EC]"
              }`}
            >
              {housingLabel}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 ${
                isSoldOut
                  ? "bg-[#FEECEC] text-[#991B1B] dark:bg-red-950/70 dark:text-red-200"
                  : "bg-[#E7F5EE] text-[#135D3E] dark:bg-emerald-950/70 dark:text-emerald-200"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isSoldOut ? "bg-[#DC2626]" : "bg-[#16A34A]"
                }`}
                aria-hidden="true"
              />
              <span>{statusLabel}</span>
            </span>
          </div>
        </div>
      );

    // Gaya D: Developer Showcase Bento — Architectural Geometric Micro-Blocks
    case "architectural_bento":
      return (
        <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
          <span
            className={`inline-flex items-center rounded-[5px] px-2.5 py-1 text-[11px] font-bold tracking-[0.04em] leading-none ${
              isSubsidi
                ? "bg-[#1E3A8A] text-white dark:bg-[#2563EB]"
                : "bg-[#171412] text-[#F5F2EC] dark:bg-[#F5F2EC] dark:text-[#171412]"
            }`}
          >
            {housingLabel}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-[5px] border px-2.5 py-1 text-[11px] font-semibold leading-none ${
              isSoldOut
                ? "border-[#FCA5A5] bg-[#FEF2F2] text-[#B91C1C] dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-200"
                : "border-[#134E3A]/30 bg-[#F2F7F4] text-[#134E3A] dark:border-emerald-700/50 dark:bg-emerald-950/50 dark:text-emerald-200"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-[1px] ${
                isSoldOut
                  ? "bg-[#B91C1C] dark:bg-red-400"
                  : "bg-[#134E3A] dark:bg-emerald-400"
              }`}
              aria-hidden="true"
            />
            <span>{statusLabel}</span>
          </span>
        </div>
      );

    // Gaya E: Galeri Lebar & Kartu Hijau — Bold Brand Ribbon
    case "zillow_premier":
      return (
        <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
          <span
            className={`inline-flex items-center rounded-md px-2.5 py-1 text-[11.5px] font-semibold leading-none ${
              isSoldOut
                ? "bg-[#B91C1C] text-white"
                : "bg-[#144A35] text-white dark:bg-[#1B6448]"
            }`}
          >
            {statusLabel}
          </span>
          <span
            className={`inline-flex items-center rounded-md border px-2.5 py-1 text-[11.5px] font-semibold leading-none ${
              isSubsidi
                ? "border-[#93C5FD] bg-[#DBEAFE] text-[#1E3A8A] dark:border-blue-800 dark:bg-blue-950/70 dark:text-blue-200"
                : "border-[#C3DFCE] bg-[#EAF4EE] text-[#144A35] dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-200"
            }`}
          >
            {housingLabel}
          </span>
        </div>
      );

    // Gaya F: Hunian Hangat (Warm Living) — Warm Editorial Eyebrow Strip
    case "warm_tropical":
      return (
        <div
          className={`inline-flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 border-y border-[#E2D8C4] dark:border-white/15 py-1.5 px-4 text-[11.5px] ${className}`}
        >
          <span
            className={`font-bold uppercase tracking-[0.08em] ${
              isSubsidi
                ? "text-[#1D4ED8] dark:text-[#93C5FD]"
                : "text-[#7A5424] dark:text-[#E7C68E]"
            }`}
          >
            {housingLabel}
          </span>
          <span
            className="text-[#C8BCA4] dark:text-white/25 select-none"
            aria-hidden="true"
          >
            /
          </span>
          <span
            className={`inline-flex items-center gap-1.5 font-semibold ${
              isSoldOut
                ? "text-[#B91C1C] dark:text-red-300"
                : "text-[#1A563F] dark:text-[#6EE7B7]"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isSoldOut ? "bg-[#B91C1C] dark:bg-red-400" : "bg-[#1A563F] dark:bg-[#6EE7B7]"
              }`}
              aria-hidden="true"
            />
            <span>{statusLabel}</span>
          </span>
          {area?.trim() ? (
            <>
              <span
                className="text-[#C8BCA4] dark:text-white/25 select-none"
                aria-hidden="true"
              >
                /
              </span>
              <span className="inline-flex items-center gap-1 font-medium text-[#63594D] dark:text-[#C4BCB0]">
                <MapPin size={11} className="shrink-0" aria-hidden="true" />
                <span>{area.trim()}</span>
              </span>
            </>
          ) : null}
        </div>
      );

    // Gaya A: Portal Properti Modern — Crisp Outlined Portal Chips
    case "portal_modern":
    default:
      return (
        <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
          <span
            className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-[11.5px] font-semibold leading-none ${
              isSubsidi
                ? "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-blue-200"
                : "border-[#D6D2C8] bg-white text-[#171412] dark:border-white/15 dark:bg-white/[0.06] dark:text-[#F5F2EC]"
            }`}
          >
            {housingLabel}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11.5px] font-semibold leading-none ${
              isSoldOut
                ? "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-200"
                : "border-[#B7DFC9] bg-[#ECF7F1] text-[#0F4231] dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-200"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isSoldOut ? "bg-[#DC2626]" : "bg-[#16A34A]"
              }`}
              aria-hidden="true"
            />
            <span>{statusLabel}</span>
          </span>
          {developerName?.trim() ? (
            <span className="inline-flex items-center gap-1 rounded-lg border border-[#DFDCD3] dark:border-white/15 bg-[#F3F1EC] dark:bg-white/[0.05] px-2.5 py-1 text-[11.5px] font-medium leading-none text-[#4B453E] dark:text-[#C4BCB0]">
              <Building2 size={12} aria-hidden="true" />
              <span>{developerName.trim()}</span>
            </span>
          ) : null}
        </div>
      );
  }
}
