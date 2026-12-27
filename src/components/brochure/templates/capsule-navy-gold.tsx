import { Globe, Mail, MapPin, Phone } from "lucide-react";
import {
  BrochureHeroSlot,
  BrochureImg,
  BrochureLogoImg,
  BrochurePhoneLink,
  BrochureQrBadge,
  fitBrochureTitleFontSize,
  hexToRgba,
  resolveBrochureData,
  resolveBrochureLogoUrl,
  type BrochureTemplateProps,
} from "@/components/brochure/templates/shared";

function splitTwoToneTitle(text: string): { lead: string; tail: string } {
  const parts = text.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return { lead: text.trim(), tail: "" };
  }
  const tail = parts.pop() ?? "";
  return { lead: parts.join(" "), tail };
}

function splitHeroThreeLines(
  tagline: string,
  title: string,
  promoBadge: string
): { topLine: string; bigLine: string; bottomLine: string } {
  const cleanTitle = title.trim();
  const words = cleanTitle.split(/\s+/).filter(Boolean);
  const topLine = tagline.trim() || "HUNIAN MODERN";

  if (words.length >= 2) {
    return {
      topLine,
      bigLine: words[0],
      bottomLine: words.slice(1).join(" "),
    };
  }
  return {
    topLine,
    bigLine: cleanTitle,
    bottomLine: promoBadge.trim() || "SIAP HUNI",
  };
}

function SolidHouseMark({
  logoUrl,
  logoScale,
  brandName,
}: {
  logoUrl: string | null;
  logoScale: number;
  brandName: string;
}) {
  return (
    <BrochureLogoImg
      src={resolveBrochureLogoUrl(logoUrl)}
      alt={`Logo ${brandName}`}
      baseHeight={46}
      maxWidth={124}
      maxHeight={72}
      scale={logoScale}
    />
  );
}

export function Template({
  project,
  brochure,
  palette,
  qrDataUrl,
}: BrochureTemplateProps) {
  const data = resolveBrochureData(project, brochure);
  const { config } = brochure;

  const ctaParts = splitTwoToneTitle(data.ctaLabel);
  const brandParts = splitTwoToneTitle(data.brandName);
  const features = data.features.slice(0, 5);
  const heroLockup = splitHeroThreeLines(
    data.tagline,
    data.displayTitle,
    data.promoBadge
  );

  const topLinePx = fitBrochureTitleFontSize({
    text: heroLockup.topLine,
    maxWidthPx: 360,
    maxHeightPx: 32,
    maxFontPx: 27,
    minFontPx: 12,
    lineHeight: 1.08,
    charWidthRatio: 0.68,
    letterSpacingEm: 0.04,
    maxLines: 1,
  });
  const bigLinePx = fitBrochureTitleFontSize({
    text: heroLockup.bigLine,
    maxWidthPx: 360,
    maxHeightPx: 105,
    maxFontPx: 72,
    minFontPx: 15,
    lineHeight: 0.96,
    charWidthRatio: 0.72,
    letterSpacingEm: 0.01,
  });
  const bottomLinePx = fitBrochureTitleFontSize({
    text: heroLockup.bottomLine,
    maxWidthPx: 360,
    maxHeightPx: 92,
    maxFontPx: 29,
    minFontPx: 13,
    lineHeight: 1.12,
    charWidthRatio: 0.7,
    letterSpacingEm: 0.05,
  });
  const featureItemCount = Math.max(1, features.length);
  const featureGapPx = featureItemCount <= 3 ? 12 : 8;
  const featureMaxHeightPx = Math.floor(
    (164 - featureGapPx * (featureItemCount - 1)) / featureItemCount
  );
  const featureFontPx = features.reduce(
    (minPx, item) =>
      Math.min(
        minPx,
        fitBrochureTitleFontSize({
          text: item,
          maxWidthPx: 232,
          maxHeightPx: featureMaxHeightPx,
          maxFontPx: 14.5,
          minFontPx: 11.5,
          lineHeight: 1.22,
          charWidthRatio: 0.56,
        })
      ),
    14.5
  );
  const pricePx =
    data.priceText.length <= 10 ? 29 : data.priceText.length <= 15 ? 24 : 20;

  return (
    <div
      className="relative h-[1123px] w-[794px] overflow-hidden select-none"
      style={{
        background: palette.bg,
        color: palette.text,
        fontFamily: 'var(--font-montserrat), "Montserrat", sans-serif',
      }}
    >
      {/* Top Bar: 0..168px */}
      <header
        className="relative flex w-full"
        style={{ height: "168px" }}
      >
        {/* Top Left Brand Area: 492px */}
        <div
          className="flex h-full shrink-0 items-center gap-4"
          style={{
            width: "492px",
            paddingLeft: "44px",
            paddingRight: "28px",
            background: palette.bg,
          }}
        >
          <SolidHouseMark
            logoUrl={config.brand.logoUrl}
            logoScale={config.brand.logoScale ?? 1}
            brandName={data.brandName}
          />
          <div className="min-w-0">
            <div
              className="truncate text-[25px] uppercase leading-none tracking-[0.16em]"
              style={{ color: palette.text }}
            >
              <span className="font-bold">
                {brandParts.lead}
                {brandParts.tail ? " " : ""}
              </span>
              {brandParts.tail ? (
                <span className="font-light">{brandParts.tail}</span>
              ) : null}
            </div>
            {data.brandTagline ? (
              <div
                className="mt-2 truncate text-[11px] font-normal uppercase leading-none tracking-[0.18em]"
                style={{ color: palette.muted }}
              >
                {data.brandTagline}
              </div>
            ) : null}
          </div>
        </div>

        {/* Top Right Contact Box: 302px */}
        <div
          className="relative flex h-full shrink-0 flex-col justify-center py-5"
          style={{
            width: "302px",
            paddingLeft: "26px",
            paddingRight: "18px",
            background: palette.primary,
            color: palette.onPrimary,
          }}
        >
          <div className="text-[20px] font-semibold uppercase leading-none tracking-[0.06em]">
            <span style={{ color: palette.accent }}>{ctaParts.lead}</span>
            {ctaParts.tail ? (
              <span style={{ color: palette.onPrimary }}>
                {" "}
                {ctaParts.tail}
              </span>
            ) : null}
          </div>
          <div
            className="mt-2.5 mb-3.5"
            style={{
              height: "2px",
              width: "104px",
              background: palette.accent,
            }}
          />

          <div className="flex flex-col gap-1.5 text-[11.5px] font-normal">
            {data.email ? (
              <div className="flex min-w-0 items-center gap-2">
                <Mail
                  size={12.5}
                  className="shrink-0"
                  style={{ color: palette.onPrimary }}
                  aria-hidden="true"
                />
                <span
                  className="truncate"
                  style={{ color: hexToRgba(palette.onPrimary, 0.94) }}
                >
                  {data.email}
                </span>
              </div>
            ) : null}

            {data.website ? (
              <div className="flex min-w-0 items-center gap-2">
                <Globe
                  size={12.5}
                  className="shrink-0"
                  style={{ color: palette.onPrimary }}
                  aria-hidden="true"
                />
                <span
                  className="truncate"
                  style={{ color: hexToRgba(palette.onPrimary, 0.94) }}
                >
                  {data.website}
                </span>
              </div>
            ) : null}

            <div className="flex min-w-0 items-center gap-2">
              <Phone
                size={12.5}
                className="shrink-0"
                style={{ color: palette.accent }}
                aria-hidden="true"
              />
              <BrochurePhoneLink
                phone={data.phonePrimary}
                waHref={data.waHref}
                color={palette.onPrimary}
                className="truncate font-semibold"
              />
            </div>
          </div>
        </div>
      </header>

      {/* Garis pemisah putih 7px di atas hero & kapsul */}
      <section
        className="relative w-full overflow-hidden"
        style={{ height: "654px" }}
      >
        {/* Hero Fasad melebar ke x=628px sehingga tampak di balik lengkungan pemisah */}
        <div
          className="relative h-full overflow-hidden"
          style={{ width: "628px" }}
        >
          <BrochureHeroSlot
            src={data.heroSrc}
            alt={`Foto eksterior ${data.displayTitle}`}
            objectPosition={data.heroObjPos}
            project={project}
            className="h-full w-full object-cover"
          />

          {/* Top Dark Navy Gradient Scrim */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0"
            style={{
              height: "270px",
              background: `linear-gradient(180deg, ${hexToRgba(
                palette.primary,
                0.8
              )} 0%, ${hexToRgba(palette.primary, 0.46)} 56%, ${hexToRgba(
                palette.primary,
                0
              )} 100%)`,
            }}
          />

          {/* Bottom Dark Navy Gradient Scrim */}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0"
            style={{
              height: "126px",
              background: `linear-gradient(0deg, ${hexToRgba(
                palette.secondary,
                0.78
              )} 0%, ${hexToRgba(palette.secondary, 0.34)} 52%, ${hexToRgba(
                palette.secondary,
                0
              )} 100%)`,
            }}
          />

          {/* Top-Left 3-Line White Display Lockup */}
          <div
            className="absolute text-white"
            style={{ left: "44px", top: "24px", width: "366px" }}
          >
            <div
              className="break-words font-bold uppercase leading-[1.08] tracking-[0.04em]"
              style={{
                fontSize: `${topLinePx}px`,
                textShadow: "0 2px 10px rgba(10, 16, 38, 0.38)",
              }}
            >
              {heroLockup.topLine}
            </div>
            <h1
              className="mt-0.5 break-words font-black uppercase leading-[0.96] tracking-[0.01em]"
              style={{
                fontSize: `${bigLinePx}px`,
                textShadow: "0 3px 14px rgba(10, 16, 38, 0.42)",
              }}
            >
              {heroLockup.bigLine}
            </h1>
            <div
              className="mt-1 break-words font-bold uppercase leading-[1.12] tracking-[0.05em]"
              style={{
                fontSize: `${bottomLinePx}px`,
                textShadow: "0 2px 10px rgba(10, 16, 38, 0.38)",
              }}
            >
              {heroLockup.bottomLine}
            </div>
          </div>

          {/* Bottom-Left Single-Line Pure White Price Strip */}
          {config.visibility.showPrice ? (
            <div
              className="absolute bottom-[14px] left-[44px] flex max-w-[392px] items-baseline gap-2.5 whitespace-nowrap text-white"
              style={{ textShadow: "0 2px 10px rgba(10, 16, 38, 0.65)" }}
            >
              <span className="text-[18px] font-bold uppercase tracking-[0.04em]">
                {data.priceLabel}
              </span>
              <span
                className="font-black leading-none tracking-tight tabular-nums"
                style={{ fontSize: `${pricePx}px` }}
              >
                {data.priceText}
              </span>
            </div>
          ) : null}
        </div>

        {/* Kolom Navy Melengkung Kontinu & Pemisah Putih 8px */}
        <svg
          viewBox="0 0 794 654"
          width={794}
          height={654}
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <path
            d="M 484 -2 A 481.7 481.7 0 0 1 484 656 L 794 656 L 794 -2 Z"
            fill="#FFFFFF"
          />
          <path
            d="M 492 -2 A 481.7 481.7 0 0 1 492 656 L 794 656 L 794 -2 Z"
            fill={palette.primary}
          />
        </svg>

        {/* 3 Kapsul Foto Interior Melengkung Kiri Bertumpuk Vertikal */}
        <div
          className="absolute right-0 flex flex-col justify-between"
          style={{ top: "10px", height: "634px", width: "372px" }}
        >
          {[0, 1, 2].map((idx) => {
            const item = data.galleryItems[idx];
            return (
              <div
                key={idx}
                className="relative w-full overflow-hidden"
                style={{
                  height: "198px",
                  borderRadius: "9999px 0 0 9999px",
                  borderWidth: "8px",
                  borderStyle: "solid",
                  borderColor: "#FFFFFF",
                  borderRightWidth: 0,
                  background: palette.surface,
                }}
              >
                {item?.url ? (
                  <BrochureImg
                    src={item.url}
                    alt={`Interior ${idx + 1} ${data.displayTitle}`}
                  />
                ) : (
                  <div
                    className="flex h-full w-full items-center justify-center text-xs font-semibold"
                    style={{ color: palette.muted }}
                  >
                    Slot Foto {idx + 1}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Bottom Split: 822..1123px (301px) */}
      <footer
        className="relative flex w-full"
        style={{ height: "301px" }}
      >
        {/* Bottom Left White Area: 492px */}
        <div
          className="flex h-full shrink-0 flex-col justify-between pt-8 pb-6"
          style={{
            width: "492px",
            paddingLeft: "44px",
            paddingRight: "36px",
            background: palette.bg,
          }}
        >
          <div>
            <h2
              className="font-extrabold uppercase leading-none tracking-[0.04em]"
              style={{ fontSize: "28px" }}
            >
              <span style={{ color: palette.accent }}>TENTANG </span>
              <span style={{ color: palette.text }}>PROPERTI</span>
            </h2>
            <div
              className="mt-2.5 mb-4"
              style={{
                height: "3px",
                width: "132px",
                background: palette.accent,
              }}
            />
            {config.visibility.showDescription ? (
              <p
                className="line-clamp-7 whitespace-pre-wrap break-words text-justify text-[11.5px] font-normal leading-[1.72]"
                style={{ color: palette.muted }}
              >
                {data.displayDescription}
              </p>
            ) : null}
          </div>

          <div className="flex items-end justify-between gap-4 pt-2">
            {config.visibility.showAddress ? (
              <div
                className="flex items-center gap-2 text-[10.5px] font-medium leading-[1.3]"
                style={{ color: palette.muted }}
              >
                <MapPin
                  size={13}
                  className="shrink-0"
                  style={{ color: palette.accent }}
                  aria-hidden="true"
                />
                <span className="leading-[1.3]">{data.addressText}</span>
              </div>
            ) : (
              <span />
            )}

            {config.visibility.showMapsQr && qrDataUrl && project.mapsUrl ? (
              <BrochureQrBadge
                qrDataUrl={qrDataUrl}
                mapsUrl={project.mapsUrl}
                projectName={data.displayTitle}
                size={44}
              />
            ) : null}
          </div>
        </div>

        {/* Bottom Right Navy Features Panel: 302px */}
        <div
          className="flex h-full shrink-0 flex-col justify-between pt-6 pb-5"
          style={{
            width: "302px",
            paddingLeft: "26px",
            paddingRight: "16px",
            background: palette.primary,
            color: palette.onPrimary,
          }}
        >
          <div>
            <h2 className="uppercase leading-[1.06] tracking-[0.06em]">
              <span
                className="block font-normal"
                style={{ fontSize: "28px", color: palette.onPrimary }}
              >
                FITUR
              </span>
              <span
                className="block font-medium"
                style={{ fontSize: "29px", color: palette.accent }}
              >
                PROPERTI
              </span>
            </h2>
            <div
              className="mt-2.5 mb-5"
              style={{
                height: "2.5px",
                width: "104px",
                background: palette.accent,
              }}
            />

            <ul className="flex flex-col" style={{ gap: `${featureGapPx}px` }}>
              {features.map((item, idx) => (
                <li
                  key={`${item}-${idx}`}
                  className="flex min-w-0 items-start gap-2.5 font-light"
                  style={{ fontSize: `${featureFontPx}px`, lineHeight: 1.22 }}
                >
                  <span
                    className="mt-[4px] shrink-0 rounded-full"
                    style={{
                      height: "10px",
                      width: "10px",
                      background: palette.onPrimary,
                    }}
                  />
                  <span className="min-w-0 flex-1 break-words" style={{ color: palette.onPrimary }}>
                    {item}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </footer>
    </div>
  );
}

export function MiniPreview() {
  return (
    <svg
      viewBox="0 0 100 141"
      className="h-[88px] w-[62px] shrink-0 rounded-md border border-black/10 bg-white shadow-xs"
      aria-hidden="true"
    >
      <rect width="100" height="141" fill="#FFFFFF" />
      {/* Top left brand (tanpa garis bawah ekstra) */}
      <path d="M 6 12 L 11 7 L 16 12 V 17 H 6 Z" fill="#C5A472" />
      <rect x="19" y="9" width="26" height="3" rx="1" fill="#3E424D" />
      <rect x="19" y="14" width="19" height="1.8" rx="0.8" fill="#9CA3AF" />

      {/* Top right navy box (38%) */}
      <rect x="62" y="0" width="38" height="21.5" fill="#1E2A54" />
      <rect x="66" y="6" width="18" height="2.4" fill="#C5A472" />
      <rect x="66" y="10.5" width="10" height="1" fill="#C5A472" />
      <rect x="66" y="13.5" width="24" height="1.4" fill="#FFFFFF" opacity="0.85" />
      <rect x="66" y="16.5" width="20" height="1.4" fill="#FFFFFF" opacity="0.7" />

      {/* Middle hero melebar + scrim atas & bawah berharga putih */}
      <rect x="0" y="21.5" width="79" height="82" fill="#94A3B8" />
      <rect x="0" y="21.5" width="79" height="30" fill="#1E2A54" opacity="0.75" />
      <rect x="6" y="26" width="26" height="2.5" fill="#FFFFFF" />
      <rect x="6" y="30" width="36" height="7" fill="#FFFFFF" />
      <rect x="6" y="39" width="24" height="3" fill="#FFFFFF" />
      <rect x="0" y="88" width="79" height="15.5" fill="#141D3D" opacity="0.78" />
      <rect x="6" y="94" width="38" height="3.5" fill="#FFFFFF" />

      {/* Lengkung pemisah putih + kolom navy melengkung kontinu */}
      <path d="M 61 21.5 A 62 62 0 0 1 61 103.5 L 100 103.5 L 100 21.5 Z" fill="#FFFFFF" />
      <path d="M 62 21.5 A 62 62 0 0 1 62 103.5 L 100 103.5 L 100 21.5 Z" fill="#1E2A54" />

      {/* 3 stacked left-rounded capsule photos bersih */}
      <path
        d="M 64.5,24.5 H 100 V 46.5 H 64.5 A 11,11 0 0 1 64.5,24.5 Z"
        fill="#CBD5E1"
        stroke="#FFFFFF"
        strokeWidth="2"
      />
      <path
        d="M 64.5,51.5 H 100 V 73.5 H 64.5 A 11,11 0 0 1 64.5,51.5 Z"
        fill="#CBD5E1"
        stroke="#FFFFFF"
        strokeWidth="2"
      />
      <path
        d="M 64.5,78.5 H 100 V 100.5 H 64.5 A 11,11 0 0 1 64.5,78.5 Z"
        fill="#CBD5E1"
        stroke="#FFFFFF"
        strokeWidth="2"
      />

      {/* Bottom left white area (62%) */}
      <rect x="0" y="103.5" width="62" height="37.5" fill="#FFFFFF" />
      <rect x="6" y="110" width="28" height="3" fill="#C5A472" />
      <rect x="6" y="115" width="14" height="1.5" fill="#C5A472" />
      <rect x="6" y="120" width="46" height="2" fill="#CBD5E1" />
      <rect x="6" y="124" width="42" height="2" fill="#CBD5E1" />
      <rect x="6" y="128" width="34" height="2" fill="#CBD5E1" />

      {/* Bottom right navy features (38%) */}
      <rect x="62" y="103.5" width="38" height="37.5" fill="#1E2A54" />
      <rect x="66" y="109" width="16" height="2.8" fill="#FFFFFF" />
      <rect x="66" y="113" width="20" height="2.8" fill="#C5A472" />
      <rect x="66" y="117.5" width="12" height="1.3" fill="#C5A472" />
      <circle cx="67.5" cy="123" r="1.4" fill="#FFFFFF" />
      <rect x="71" y="122" width="22" height="2" fill="#FFFFFF" opacity="0.85" />
      <circle cx="67.5" cy="128" r="1.4" fill="#FFFFFF" />
      <rect x="71" y="127" width="20" height="2" fill="#FFFFFF" opacity="0.85" />
      <circle cx="67.5" cy="133" r="1.4" fill="#FFFFFF" />
      <rect x="71" y="132" width="23" height="2" fill="#FFFFFF" opacity="0.85" />
    </svg>
  );
}
