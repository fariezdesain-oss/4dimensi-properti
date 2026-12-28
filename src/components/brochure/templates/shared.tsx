"use client";

import {
  createContext,
  useContext,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { ProjectCoverArtwork } from "@/components/perumahan/ProjectCoverArtwork";
import type { BrochurePalette } from "@/lib/brochure/manifests";
import {
  buildWhatsappHref,
  DEFAULT_LOGO_BADGE_COLOR,
  type BrochureState,
  type HeroFocus,
} from "@/lib/brochure/schema";
import {
  formatHousingType,
  formatPaymentMethod,
  formatPriceOverrideOutput,
} from "@/lib/format";
import {
  formatPropertyType,
  formatUnitPrice,
  getSoldVerb,
  getUnitConditionBadgeLabel,
  normalizePropertyType,
  supportsHousingType,
} from "@/lib/property-type";
import type { PublicBrochureProject } from "@/lib/public-brochure";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";

export interface BrochureTemplateProps {
  project: PublicBrochureProject;
  brochure: BrochureState;
  palette: BrochurePalette;
  qrDataUrl: string | null;
}

export interface ResolvedBrochureData {
  displayTitle: string;
  brandName: string;
  brandTagline: string;
  tagline: string;
  subheadline: string;
  promoBadge: string;
  pillTag: string;
  priceLabel: string;
  priceText: string;
  ctaLabel: string;
  calloutText: string;
  displayDescription: string;
  secondaryHeading: string;
  secondaryDescription: string;
  features: string[];
  benefits: Array<{ title: string; text: string }>;
  heroSrc: string | null;
  heroObjPos: string;
  galleryItems: Array<{ url: string; label: string | null }>;
  phonePrimary: string;
  phoneSecondary: string | null;
  waHref: string | null;
  email: string | null;
  website: string | null;
  addressText: string;
  visibleUnits: PublicBrochureProject["units"];
  uniqueMethods: Array<"kpr" | "cash" | "tempo">;
}

function focusObjectPosition(focus: HeroFocus): string {
  if (focus === "top") return "center top";
  if (focus === "bottom") return "center bottom";
  return "center center";
}

export interface FitBrochureTextOptions {
  text: string;
  maxWidthPx: number;
  maxHeightPx: number;
  maxFontPx: number;
  minFontPx?: number;
  lineHeight?: number;
  charWidthRatio?: number;
  letterSpacingEm?: number;
  maxLines?: number;
}

export function fitBrochureTitleFontSize({
  text,
  maxWidthPx,
  maxHeightPx,
  maxFontPx,
  minFontPx = 12,
  lineHeight = 1.08,
  charWidthRatio = 0.68,
  letterSpacingEm = 0,
  maxLines,
}: FitBrochureTextOptions): number {
  const normalized = text.trim().replace(/\s+/g, " ");
  if (!normalized) return maxFontPx;
  const words = normalized.split(" ");
  const safeMin = Math.max(8, Math.min(minFontPx, maxFontPx));
  const safeMax = Math.max(safeMin, Math.floor(maxFontPx));
  const effectiveCharWidth = Math.max(
    0.35,
    charWidthRatio + Math.max(0, letterSpacingEm)
  );

  for (let size = safeMax; size >= safeMin; size -= 1) {
    const charsPerLine = Math.max(
      1,
      Math.floor(maxWidthPx / (size * effectiveCharWidth))
    );
    let lines = 0;
    let currentLineLen = 0;

    for (const word of words) {
      const wLen = word.length;
      if (currentLineLen === 0) {
        if (wLen <= charsPerLine) {
          lines += 1;
          currentLineLen = wLen;
        } else {
          const wrapped = Math.ceil(wLen / charsPerLine);
          lines += wrapped;
          currentLineLen = wLen % charsPerLine || charsPerLine;
        }
      } else if (currentLineLen + 1 + wLen <= charsPerLine) {
        currentLineLen += 1 + wLen;
      } else if (wLen <= charsPerLine) {
        lines += 1;
        currentLineLen = wLen;
      } else {
        const wrapped = Math.ceil(wLen / charsPerLine);
        lines += wrapped;
        currentLineLen = wLen % charsPerLine || charsPerLine;
      }
    }

    if (maxLines !== undefined && lines > maxLines) continue;
    if (lines * size * lineHeight <= maxHeightPx) {
      return size;
    }
  }

  return safeMin;
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.trim().replace("#", "");
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return `rgba(0, 0, 0, ${alpha})`;
}

export function resolveBrochureData(
  project: PublicBrochureProject,
  brochure: BrochureState
): ResolvedBrochureData {
  const { config } = brochure;
  const visibleUnits =
    config.selectedUnitIds && config.selectedUnitIds.length > 0
      ? project.units.filter((u) => config.selectedUnitIds?.includes(u.id))
      : project.units;

  const startingPrice =
    visibleUnits
      .map((u) => u.price)
      .filter((p): p is number => typeof p === "number" && p > 0)
      .sort((a, b) => a - b)[0] ?? null;

  const propType = normalizePropertyType(project.propertyType);
  const categoryLabel = supportsHousingType(propType)
    ? formatHousingType(project.housingType)
    : formatPropertyType(propType);
  const startingUnit =
    visibleUnits
      .filter((u) => typeof u.price === "number" && u.price > 0)
      .sort((a, b) => (a.price ?? 0) - (b.price ?? 0))[0] ?? null;

  const displayTitle = config.titleOverride || project.name;
  const brandName =
    config.brand.brandName ||
    (config.visibility.showDeveloper && project.developerName
      ? project.developerName
      : "4Dimensi Properti");
  const brandTagline = config.brand.brandTagline || categoryLabel;

  const displayDescription =
    config.descriptionOverride !== null
      ? config.descriptionOverride
      : (project.description ??
        (propType === "kavling"
          ? `Tanah kavling pilihan di kawasan ${project.area} dengan akses mudah dan prospek investasi menarik.`
          : propType === "kontrakan"
            ? `Kontrakan nyaman di kawasan ${project.area} dengan akses mudah dan lingkungan tenang.`
            : `Hunian ${categoryLabel.toLowerCase()} di kawasan ${project.area} dengan akses mudah dan lingkungan nyaman.`));

  const defaultFeatures =
    visibleUnits.length > 0
      ? visibleUnits.slice(0, 6).map((u) => {
          const prefix = u.blockName ? `${u.blockName} ` : "";
          const cond = getUnitConditionBadgeLabel(propType, u.buildingStatus);
          return propType === "kavling" && u.landArea
            ? `${prefix}${u.typeName} (LT ${u.landArea} m²)`
            : `${prefix}Tipe ${u.typeName} (${cond})`;
        })
      : [
          `Kategori ${categoryLabel}`,
          `Lokasi ${project.area}`,
          "Legalitas Jelas & Aman",
          "Lingkungan Nyaman & Asri",
        ];

  const features =
    config.highlights.length > 0 ? config.highlights : defaultFeatures;

  const defaultBenefits = [
    {
      title: "Lokasi Strategis",
      text: `Terletak di kawasan berkembang ${project.area}.`,
    },
    {
      title: "Skema Fleksibel",
      text: "Tersedia dukungan pembayaran KPR, Cash, maupun Tempo.",
    },
    {
      title: "Siap Survey",
      text: "Jadwalkan kunjungan lokasi bersama tim sales resmi.",
    },
  ];

  const benefits = [0, 1, 2].map((idx) => ({
    title: config.benefits[idx]?.title || defaultBenefits[idx].title,
    text: config.benefits[idx]?.text || defaultBenefits[idx].text,
  }));

  const phonePrimary =
    config.contact.whatsappNumber || "Hubungi Tim Sales";
  const waHref = buildWhatsappHref(config.contact.whatsappNumber, displayTitle);

  const addressText = project.address
    ? `${project.address}, ${project.area}`
    : project.area;

  return {
    displayTitle,
    brandName,
    brandTagline,
    tagline: config.tagline || categoryLabel,
    subheadline:
      config.subheadline ||
      `${project.area}${config.visibility.showDeveloper && project.developerName ? ` · ${project.developerName}` : ""}`,
    promoBadge: config.promoBadge || "HARGA TERBAIK",
    pillTag: config.pillTag || categoryLabel,
    priceLabel: config.priceLabel || "Harga Mulai",
    priceText: config.visibility.showPrice
      ? config.priceOverride
        ? formatPriceOverrideOutput(config.priceOverride)
        : startingPrice !== null
          ? formatUnitPrice(
              startingPrice,
              propType,
              startingUnit?.rentPeriod,
              true
            )
          : "Hubungi Sales"
      : "Hubungi Sales",
    ctaLabel: config.ctaLabel || "HUBUNGI KAMI",
    calloutText:
      config.calloutText || "Hunian Ideal Untuk Keluarga Masa Kini",
    displayDescription,
    secondaryHeading: config.secondaryHeading || "Keunggulan Kawasan",
    secondaryDescription:
      config.secondaryDescription ||
      `Lingkungan tertata di ${project.area} dengan akses mudah ke fasilitas umum dan transportasi.`,
    features,
    benefits,
    heroSrc: config.assets.heroPhotoUrl ?? project.coverPhotoUrl,
    heroObjPos: focusObjectPosition(config.assets.heroFocus),
    galleryItems: config.assets.galleryItems,
    phonePrimary,
    phoneSecondary: config.contact.secondaryPhone,
    waHref,
    email: config.contact.email?.trim() || null,
    website: config.contact.website?.trim() || null,
    addressText,
    visibleUnits,
    uniqueMethods: Array.from(new Set(project.payments.map((p) => p.method))),
  };
}

export const DEFAULT_BROCHURE_LOGO_URL = "/icons/logo-mark.png";

export function resolveBrochureLogoUrl(
  logoUrl: string | null | undefined
): string {
  return logoUrl?.trim() || DEFAULT_BROCHURE_LOGO_URL;
}

export function withCorsCacheKey(src: string): string {
  if (!/^https?:\/\//i.test(src)) return src;
  try {
    const url = new URL(src);
    url.searchParams.set("cors", "1");
    return url.toString();
  } catch {
    return src;
  }
}

export function BrochureImg({
  src,
  alt,
  className = "h-full w-full object-cover",
  objectPosition = "center center",
}: {
  src: string;
  alt: string;
  className?: string;
  objectPosition?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const useNoCors = failedSrc === src;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={useNoCors ? src : withCorsCacheKey(src)}
      alt={alt}
      crossOrigin={useNoCors ? undefined : "anonymous"}
      onError={() => {
        if (!useNoCors) setFailedSrc(src);
      }}
      className={className}
      style={{ objectPosition }}
    />
  );
}

export function BrochureHeroSlot({
  src,
  alt,
  objectPosition,
  project,
  className = "h-full w-full object-cover",
}: {
  src: string | null;
  alt: string;
  objectPosition: string;
  project: PublicBrochureProject;
  className?: string;
}) {
  if (src) {
    return (
      <BrochureImg
        src={src}
        alt={alt}
        className={className}
        objectPosition={objectPosition}
      />
    );
  }
  return (
    <ProjectCoverArtwork
      name={project.name}
      housingType={project.housingType}
      status={project.status}
      fill
      forceLight
    />
  );
}

interface BrochureLogoBadgeContextValue {
  enabled: boolean;
  color: string;
}

const BrochureLogoBadgeContext = createContext<BrochureLogoBadgeContextValue>({
  enabled: true,
  color: DEFAULT_LOGO_BADGE_COLOR,
});

export function BrochureLogoBadgeProvider({
  enabled,
  color,
  children,
}: {
  enabled: boolean;
  color?: string | null;
  children: ReactNode;
}) {
  return (
    <BrochureLogoBadgeContext.Provider
      value={{
        enabled,
        color: color?.trim() || DEFAULT_LOGO_BADGE_COLOR,
      }}
    >
      {children}
    </BrochureLogoBadgeContext.Provider>
  );
}

export function BrochureLogoImg({
  src,
  alt,
  baseHeight,
  maxWidth,
  maxHeight,
  scale = 1,
  badgeEnabled,
  badgeColor,
  style,
}: {
  src: string;
  alt: string;
  baseHeight: number;
  maxWidth: number;
  maxHeight?: number;
  scale?: number;
  badgeEnabled?: boolean;
  badgeColor?: string | null;
  style?: CSSProperties;
}) {
  const badgeCtx = useContext(BrochureLogoBadgeContext);
  const useBadge = badgeEnabled ?? badgeCtx.enabled;
  const resolvedBadgeColor =
    badgeColor?.trim() || badgeCtx.color || DEFAULT_LOGO_BADGE_COLOR;

  const safeScale = Math.min(2.0, Math.max(0.5, Number.isFinite(scale) ? scale : 1));
  const targetHeight = Math.round(baseHeight * safeScale);
  const cappedHeight = maxHeight ? Math.min(targetHeight, maxHeight) : targetHeight;
  const targetMaxWidth = Math.round(maxWidth * safeScale);

  const isDefaultGoldLogo = src === DEFAULT_BROCHURE_LOGO_URL;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const useNoCors = failedSrc === src;

  if (useBadge) {
    const pad = Math.max(4, Math.round(cappedHeight * 0.14));
    const radius = Math.max(6, Math.round(cappedHeight * 0.22));
    const innerHeight = Math.max(16, Math.round(cappedHeight * 0.78));
    const outerStyle: CSSProperties = {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: resolvedBadgeColor,
      borderRadius: `${radius}px`,
      padding: `${pad}px`,
      boxShadow: "0 2px 8px rgba(0, 0, 0, 0.22)",
      flexShrink: 0,
      ...(style?.margin !== undefined ? { margin: style.margin } : {}),
      ...(style?.marginTop !== undefined ? { marginTop: style.marginTop } : {}),
      ...(style?.marginBottom !== undefined
        ? { marginBottom: style.marginBottom }
        : {}),
      ...(style?.marginLeft !== undefined
        ? { marginLeft: style.marginLeft }
        : {}),
      ...(style?.marginRight !== undefined
        ? { marginRight: style.marginRight }
        : {}),
    };

    return (
      <span style={outerStyle}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={useNoCors ? src : withCorsCacheKey(src)}
          alt={alt}
          crossOrigin={useNoCors ? undefined : "anonymous"}
          onError={() => {
            if (!useNoCors) setFailedSrc(src);
          }}
          style={{
            height: `${innerHeight}px`,
            width: "auto",
            maxWidth: `${targetMaxWidth}px`,
            objectFit: "contain",
            background: "transparent",
            border: "none",
            borderRadius: 0,
            padding: 0,
            boxShadow: "none",
            display: "block",
          }}
        />
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={useNoCors ? src : withCorsCacheKey(src)}
      alt={alt}
      crossOrigin={useNoCors ? undefined : "anonymous"}
      onError={() => {
        if (!useNoCors) setFailedSrc(src);
      }}
      style={{
        height: `${cappedHeight}px`,
        width: "auto",
        maxWidth: `${targetMaxWidth}px`,
        objectFit: "contain",
        flexShrink: 0,
        background: "transparent",
        border: "none",
        borderRadius: 0,
        padding: 0,
        boxShadow: "none",
        display: "block",
        ...(isDefaultGoldLogo
          ? { filter: "drop-shadow(0 1px 2px rgba(0, 0, 0, 0.32))" }
          : {}),
        ...style,
      }}
    />
  );
}

export function BrochureBrandMark({
  logoUrl,
  logoScale = 1,
  brandName,
  brandTagline,
  textColor,
  mutedColor,
  compact = false,
}: {
  logoUrl: string | null;
  logoScale?: number;
  brandName: string;
  brandTagline?: string | null;
  textColor: string;
  mutedColor?: string;
  iconColor?: string;
  compact?: boolean;
}) {
  return (
    <div className="flex items-center gap-2 min-w-0">
      <BrochureLogoImg
        src={resolveBrochureLogoUrl(logoUrl)}
        alt={`Logo ${brandName}`}
        baseHeight={compact ? 28 : 36}
        maxWidth={compact ? 84 : 108}
        maxHeight={compact ? 48 : 64}
        scale={logoScale}
      />
      <div className="min-w-0">
        <div
          className={`${compact ? "text-xs" : "text-[13px]"} font-extrabold uppercase tracking-wide leading-tight truncate`}
          style={{ color: textColor }}
        >
          {brandName}
        </div>
        {brandTagline ? (
          <div
            className="text-[10px] leading-tight truncate"
            style={{ color: mutedColor ?? textColor }}
          >
            {brandTagline}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function BrochureQrBadge({
  qrDataUrl,
  mapsUrl,
  projectName,
  size = 52,
}: {
  qrDataUrl: string | null;
  mapsUrl: string | null;
  projectName: string;
  size?: number;
}) {
  const safeMapsUrl = sanitizeExternalHttpUrl(mapsUrl);
  if (!qrDataUrl || !safeMapsUrl) return null;
  return (
    <a
      href={safeMapsUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="flex flex-col items-center gap-0.5 rounded-lg bg-white p-1 shrink-0 no-underline shadow-sm"
      title="Buka lokasi di Google Maps"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={qrDataUrl}
        alt={`QR Google Maps ${projectName}`}
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className="block"
      />
      <span className="text-[8.5px] font-bold text-[#182720]">Scan Lokasi</span>
    </a>
  );
}

export function BrochurePhoneLink({
  phone,
  waHref,
  color,
  className = "",
}: {
  phone: string;
  waHref: string | null;
  color: string;
  className?: string;
}) {
  if (waHref) {
    return (
      <a
        href={waHref}
        target="_blank"
        rel="noopener noreferrer"
        className={`no-underline hover:underline ${className}`}
        style={{ color }}
      >
        {phone}
      </a>
    );
  }
  return (
    <span className={className} style={{ color }}>
      {phone}
    </span>
  );
}

export function OptionalUnitTableSection({
  project,
  brochure,
  palette,
}: {
  project: PublicBrochureProject;
  brochure: BrochureState;
  palette: BrochurePalette;
}) {
  const { config } = brochure;
  if (!config.visibility.showUnitTable) return null;

  const data = resolveBrochureData(project, brochure);

  return (
    <section
      aria-label="Daftar tipe unit dan skema pembayaran"
      className="p-5 sm:p-6"
      style={{
        background: palette.bg,
        borderTop: `1px solid ${palette.border}`,
        color: palette.text,
      }}
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <h3
          className="text-xs font-extrabold uppercase tracking-wider"
          style={{ color: palette.text }}
        >
          Daftar Tipe Unit &amp; Skema Pembayaran
        </h3>
        {config.visibility.showPayments && data.uniqueMethods.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {data.uniqueMethods.map((m) => (
              <span
                key={m}
                className="rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold"
                style={{
                  background: palette.primary,
                  color: palette.onPrimary,
                }}
              >
                {formatPaymentMethod(m)}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      {data.visibleUnits.length === 0 ? (
        <p className="text-xs" style={{ color: palette.muted }}>
          Belum ada tipe unit yang dipilih untuk ditampilkan.
        </p>
      ) : (
        <div
          className="overflow-hidden rounded-xl"
          style={{ border: `1px solid ${palette.border}` }}
        >
          <table className="w-full border-collapse text-left">
            <thead>
              <tr
                style={{
                  background: palette.surface,
                  borderBottom: `1px solid ${palette.border}`,
                }}
              >
                <th
                  className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: palette.muted }}
                >
                  Tipe / Blok
                </th>
                <th
                  className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: palette.muted }}
                >
                  Bangunan
                </th>
                {config.visibility.showStock ? (
                  <th
                    className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-right"
                    style={{ color: palette.muted }}
                  >
                    Stok
                  </th>
                ) : null}
                {config.visibility.showPrice ? (
                  <th
                    className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-right"
                    style={{ color: palette.muted }}
                  >
                    Harga
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {data.visibleUnits.map((unit, idx) => (
                <tr
                  key={unit.id}
                  style={{
                    background: idx % 2 === 0 ? palette.bg : palette.surface,
                    borderTop:
                      idx > 0 ? `1px solid ${palette.border}` : undefined,
                  }}
                >
                  <td
                    className="px-3 py-2 text-xs font-semibold"
                    style={{ color: palette.text }}
                  >
                    {unit.blockName ? `${unit.blockName} · ` : ""}
                    {unit.typeName}
                  </td>
                  <td
                    className="px-3 py-2 text-[11.5px]"
                    style={{ color: palette.muted }}
                  >
                    {getUnitConditionBadgeLabel(
                      project.propertyType ?? "perumahan",
                      unit.buildingStatus
                    )}
                  </td>
                  {config.visibility.showStock ? (
                    <td
                      className="px-3 py-2 text-right text-[11.5px] font-semibold"
                      style={{ color: palette.text }}
                    >
                      {unit.unitsAvailable > 0
                        ? `${unit.unitsAvailable} unit`
                        : getSoldVerb(project.propertyType ?? "perumahan")}
                    </td>
                  ) : null}
                  {config.visibility.showPrice ? (
                    <td
                      className="px-3 py-2 text-right font-mono text-xs font-bold tabular-nums"
                      style={{ color: palette.text }}
                    >
                      {formatUnitPrice(
                        unit.price,
                        project.propertyType ?? "perumahan",
                        unit.rentPeriod,
                        true
                      )}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {config.visibility.showPayments && project.paymentNotes ? (
        <p className="mt-2 text-[11px]" style={{ color: palette.muted }}>
          Catatan Pembayaran: {project.paymentNotes}
        </p>
      ) : null}
    </section>
  );
}
