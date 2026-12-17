import { CalendarClock, Check } from "lucide-react";
import {
  BrochureHeroSlot,
  BrochureImg,
  BrochureLogoImg,
  BrochurePhoneLink,
  BrochureQrBadge,
  hexToRgba,
  resolveBrochureData,
  type BrochureTemplateProps,
} from "@/components/brochure/templates/shared";

function splitDwicolorHeadline(text: string): {
  whitePart: string;
  amberPart: string;
} {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) {
    return { whitePart: text.trim(), amberPart: "" };
  }
  const splitIdx = words.length === 2 ? 1 : Math.ceil(words.length / 2);
  return {
    whitePart: words.slice(0, splitIdx).join(" "),
    amberPart: words.slice(splitIdx).join(" "),
  };
}

function ArchitecturalCrestSvg({ color }: { color: string }) {
  return (
    <svg
      viewBox="0 0 42 32"
      width={38}
      height={30}
      style={{ width: "38px", height: "30px", flexShrink: 0 }}
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M 4 15 L 15 5 L 25 14 L 30 9.5 L 38 15"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M 7 15 V 27 H 35 V 15"
        stroke={color}
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="14" y="18" width="5" height="9" stroke={color} strokeWidth="1.6" />
      <rect x="23" y="18" width="6" height="5" stroke={color} strokeWidth="1.6" />
    </svg>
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

  const { whitePart, amberPart } = splitDwicolorHeadline(data.displayTitle);
  const titleLen = data.displayTitle.trim().length;
  const titleFontPx =
    titleLen <= 14 ? 52 : titleLen <= 20 ? 45 : titleLen <= 28 ? 38 : 32;

  const priceLen = data.priceText.length;
  const priceFontPx =
    priceLen <= 10 ? 32 : priceLen <= 14 ? 27 : priceLen <= 18 ? 23 : 19;

  const heroSubtext = data.subheadline || data.tagline;
  const features = data.features.slice(0, 8);
  const contactChannels = [data.email, data.website].filter(Boolean).join(" | ");
  const hasQr = Boolean(config.visibility.showMapsQr && qrDataUrl && project.mapsUrl);

  return (
    <div
      className="relative overflow-hidden select-none"
      style={{
        height: "1123px",
        width: "794px",
        background: palette.surface,
        color: palette.text,
        fontFamily: 'var(--font-montserrat), "Montserrat", sans-serif',
      }}
    >
      {/* Top Hero Area (446px) */}
      <section
        className="relative w-full overflow-hidden"
        style={{ height: "446px", width: "794px" }}
      >
        <BrochureHeroSlot
          src={data.heroSrc}
          alt={`Foto utama ${data.displayTitle}`}
          objectPosition={data.heroObjPos}
          project={project}
          className="h-full w-full object-cover"
        />

        {/* Top-Left Flush Translucent Taupe Brand Pill */}
        <div
          className="absolute left-0 top-0 z-20 flex items-center"
          style={{
            height: "108px",
            minWidth: "240px",
            maxWidth: "286px",
            borderRadius: "0 54px 54px 0",
            paddingLeft: "44px",
            paddingRight: "28px",
            background: "rgba(148, 134, 102, 0.78)",
            gap: "10px",
          }}
        >
          {config.brand.logoUrl ? (
            <BrochureLogoImg
              src={config.brand.logoUrl}
              alt={`Logo ${data.brandName}`}
              baseHeight={40}
              maxWidth={116}
              maxHeight={64}
              scale={config.brand.logoScale ?? 1}
            />
          ) : (
            <ArchitecturalCrestSvg color={palette.primary} />
          )}

          <div className="min-w-0">
            <div
              className="truncate uppercase"
              style={{
                fontSize: "14px",
                fontWeight: 800,
                letterSpacing: "0.04em",
                lineHeight: 1.15,
                color: palette.primary,
              }}
            >
              {data.brandName}
            </div>
            {data.brandTagline ? (
              <div
                className="truncate"
                style={{
                  fontSize: "10.5px",
                  fontWeight: 500,
                  letterSpacing: "0.06em",
                  marginTop: "3px",
                  lineHeight: 1.2,
                  color: "#FFFFFF",
                }}
              >
                {data.brandTagline}
              </div>
            ) : null}
          </div>
        </div>

        {/* Bottom-Left Quarter-Circle Deep Navy Overlay */}
        <div
          className="absolute bottom-0 left-0 z-10 flex flex-col justify-end"
          style={{
            width: "500px",
            height: "276px",
            borderTopRightRadius: "276px",
            background: hexToRgba(palette.primary, 0.85),
            padding: "36px 110px 22px 50px",
            color: palette.onPrimary,
          }}
        >
          <h1
            className="uppercase break-words"
            style={{
              fontSize: `${titleFontPx}px`,
              fontWeight: 800,
              lineHeight: 1.02,
              letterSpacing: "0.01em",
              maxWidth: "338px",
            }}
          >
            <span style={{ color: palette.onPrimary }}>{whitePart}</span>
            {amberPart ? (
              <>
                {" "}
                <span style={{ color: palette.accent }}>{amberPart}</span>
              </>
            ) : null}
          </h1>

          {heroSubtext ? (
            <p
              className="line-clamp-2"
              style={{
                marginTop: "14px",
                fontSize: "14px",
                fontWeight: 300,
                lineHeight: 1.42,
                color: "rgba(255, 255, 255, 0.92)",
                maxWidth: "330px",
              }}
            >
              {heroSubtext}
            </p>
          ) : null}
        </div>
      </section>

      {/* Right-Flush Deep Navy Price Pill Tab */}
      {config.visibility.showPrice ? (
        <div
          className="absolute right-0 z-20 flex flex-col items-end justify-center text-right"
          style={{
            top: "451px",
            height: "92px",
            minWidth: "276px",
            maxWidth: "384px",
            borderRadius: "9999px 0 0 9999px",
            paddingLeft: "46px",
            paddingRight: "46px",
            background: palette.primary,
            color: palette.onPrimary,
          }}
        >
          <span
            style={{
              fontSize: "14.5px",
              fontWeight: 400,
              color: "rgba(255, 255, 255, 0.92)",
              lineHeight: 1.2,
            }}
          >
            {data.priceLabel}
          </span>
          <span
            className="whitespace-nowrap tabular-nums"
            style={{
              marginTop: "4px",
              fontSize: `${priceFontPx}px`,
              fontWeight: 800,
              letterSpacing: "0.04em",
              lineHeight: 1.05,
              color: palette.onPrimary,
            }}
          >
            {data.priceText}
          </span>
        </div>
      ) : null}

      {/* Middle Body (536px) */}
      <div
        className="relative w-full"
        style={{
          height: "536px",
          width: "794px",
          background: palette.surface,
        }}
      >
        {/* Left Column: 2 Clean Stacked Stadium Interior Photos */}
        <div
          className="absolute flex flex-col"
          style={{
            left: "18px",
            top: "60px",
            width: "304px",
            gap: "22px",
          }}
        >
          {[0, 1].map((idx) => {
            const item = data.galleryItems[idx];
            return (
              <div
                key={idx}
                style={{
                  height: "204px",
                  width: "304px",
                  borderRadius: "64px",
                  border: `2.5px solid ${palette.secondary}`,
                  padding: "6px",
                  background: palette.surface,
                }}
              >
                <div
                  className="relative h-full w-full overflow-hidden"
                  style={{
                    borderRadius: "56px",
                    background: palette.bg,
                  }}
                >
                  {item?.url ? (
                    <BrochureImg
                      src={item.url}
                      alt={`Interior ${idx + 1} ${data.displayTitle}`}
                      className="h-full w-full object-cover"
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
              </div>
            );
          })}
        </div>

        {/* Center Thin Vertical Divider */}
        <div
          className="absolute"
          style={{
            left: "376px",
            top: "154px",
            height: "246px",
            width: "2px",
            background: palette.secondary,
          }}
          aria-hidden="true"
        />

        {/* Right Column: Right-Aligned Tentang Properti + Fitur Properti */}
        <div
          className="absolute flex flex-col items-end text-right"
          style={{
            left: "394px",
            right: "42px",
            top: "150px",
          }}
        >
          {config.visibility.showDescription ? (
            <div className="w-full">
              <h2
                style={{
                  fontSize: "19.5px",
                  fontWeight: 700,
                  lineHeight: 1.2,
                }}
              >
                <span style={{ color: palette.text }}>Tentang </span>
                <span style={{ color: palette.accent }}>Properti</span>
              </h2>
              <p
                className="line-clamp-5 whitespace-pre-wrap break-words"
                style={{
                  marginTop: "12px",
                  fontSize: "11.5px",
                  fontWeight: 400,
                  lineHeight: 1.66,
                  color: palette.muted,
                }}
              >
                {data.displayDescription}
              </p>
            </div>
          ) : null}

          <div
            className="w-full"
            style={{
              marginTop: config.visibility.showDescription ? "38px" : "0px",
            }}
          >
            <h2
              style={{
                fontSize: "19.5px",
                fontWeight: 700,
                lineHeight: 1.2,
              }}
            >
              <span style={{ color: palette.accent }}>Fitur </span>
              <span style={{ color: palette.text }}>Properti</span>
            </h2>

            <div
              className="grid w-full grid-cols-2"
              style={{
                marginTop: "16px",
                columnGap: "12px",
                rowGap: "13px",
              }}
            >
              {features.map((item, idx) => (
                <div
                  key={`${item}-${idx}`}
                  className="flex min-w-0 items-center justify-end"
                  style={{ gap: "7px" }}
                >
                  <span
                    className="truncate"
                    style={{
                      fontSize: "11px",
                      fontWeight: 500,
                      lineHeight: 1.3,
                      color: palette.text,
                    }}
                  >
                    {item}
                  </span>
                  <span
                    className="flex shrink-0 items-center justify-center rounded-full"
                    style={{
                      height: "14px",
                      width: "14px",
                      border: `1px solid ${palette.accent}`,
                      background: "transparent",
                      color: palette.accent,
                    }}
                  >
                    <Check size={8.5} strokeWidth={2.3} aria-hidden="true" />
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Dual Overlapping Curved Wave Footer (158px) */}
      <footer
        className="absolute bottom-0 left-0 right-0"
        style={{ height: "158px", width: "794px" }}
      >
        <svg
          viewBox="0 0 794 158"
          width={794}
          height={158}
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <path
            d="M 0,122 Q 4,38 98,38 L 794,38 L 794,158 L 0,158 Z"
            fill={palette.primary}
          />
          <path
            d="M 442,158 C 446,66 508,14 592,14 L 794,14 L 794,158 Z"
            fill={palette.secondary}
          />
        </svg>

        {/* Left CTA Phone + Callout */}
        <div
          className="absolute z-10 flex items-center"
          style={{
            bottom: "30px",
            left: "52px",
            maxWidth: "375px",
            gap: "12px",
          }}
        >
          <CalendarClock
            size={35}
            strokeWidth={1.65}
            className="shrink-0"
            style={{ color: palette.onPrimary }}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <span
              style={{
                fontSize: "21px",
                fontWeight: 700,
                lineHeight: 1.15,
                letterSpacing: "0.01em",
              }}
            >
              <BrochurePhoneLink
                phone={data.phonePrimary}
                waHref={data.waHref}
                color={palette.onPrimary}
                className="block leading-tight tabular-nums"
              />
            </span>
            {data.calloutText ? (
              <p
                style={{
                  marginTop: "2px",
                  fontSize: "13.5px",
                  fontWeight: 300,
                  fontStyle: "italic",
                  lineHeight: 1.3,
                  color: hexToRgba(palette.onPrimary, 0.9),
                }}
              >
                {data.calloutText}
              </p>
            ) : null}
          </div>
        </div>

        {/* Right Address + Contact Channels + Optional QR */}
        <div
          className="absolute z-10 flex items-end gap-3 text-right"
          style={{
            bottom: "26px",
            right: "46px",
            maxWidth: hasQr ? "330px" : "285px",
          }}
        >
          <div className="min-w-0 flex-1">
            {config.visibility.showAddress ? (
              <>
                <div
                  style={{
                    fontSize: "19px",
                    fontWeight: 700,
                    lineHeight: 1.2,
                    color: palette.onPrimary,
                  }}
                >
                  Alamat:
                </div>
                <p
                  className="line-clamp-2"
                  style={{
                    marginTop: "4px",
                    fontSize: "12.5px",
                    fontWeight: 400,
                    lineHeight: 1.42,
                    color: hexToRgba(palette.onPrimary, 0.92),
                  }}
                >
                  {data.addressText}
                </p>
              </>
            ) : null}

            {contactChannels ? (
              <div
                className="truncate"
                style={{
                  marginTop: "4px",
                  fontSize: "10px",
                  lineHeight: 1.2,
                  color: hexToRgba(palette.onPrimary, 0.8),
                }}
              >
                {contactChannels}
              </div>
            ) : null}
          </div>

          {hasQr ? (
            <BrochureQrBadge
              qrDataUrl={qrDataUrl}
              mapsUrl={project.mapsUrl}
              projectName={data.displayTitle}
              size={44}
            />
          ) : null}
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
      {/* Cool light-gray body */}
      <rect width="100" height="141" fill="#EAEBEB" />

      {/* Top hero */}
      <rect width="100" height="56" fill="#94A3B8" />

      {/* Top-left taupe brand pill with deep navy brand title */}
      <path d="M 0,0 H 27 A 6.5,6.5 0 0 1 27,13 H 0 Z" fill="#948666" opacity="0.82" />
      <rect x="4" y="4" width="16" height="2" rx="0.8" fill="#0B3E52" />
      <rect x="4" y="7.5" width="12" height="1.4" rx="0.6" fill="#FFFFFF" opacity="0.9" />

      {/* Bottom-left navy quarter-circle overlay */}
      <path d="M 0,21 H 27 A 35,35 0 0 1 62,56 H 0 Z" fill="#0B3E52" opacity="0.86" />
      <rect x="6" y="29.5" width="24" height="3.5" rx="0.8" fill="#FFFFFF" />
      <rect x="6" y="34.5" width="28" height="3.5" rx="0.8" fill="#F2A71B" />
      <rect x="6" y="39.5" width="18" height="3.5" rx="0.8" fill="#F2A71B" />
      <rect x="6" y="46" width="26" height="1.5" rx="0.5" fill="#FFFFFF" opacity="0.85" />
      <rect x="6" y="49" width="20" height="1.5" rx="0.5" fill="#FFFFFF" opacity="0.72" />

      {/* Right-flush navy price pill with pure white price */}
      <path d="M 62,57 H 100 V 68.5 H 62 A 5.75,5.75 0 0 1 62,57 Z" fill="#0B3E52" />
      <rect x="75" y="59.5" width="19" height="1.5" rx="0.5" fill="#FFFFFF" opacity="0.85" />
      <rect x="69" y="62.5" width="25" height="3" rx="0.8" fill="#FFFFFF" />

      {/* Left column: 2 clean stacked stadium photos */}
      <rect x="3" y="63" width="38" height="25" rx="10" fill="#EAEBEB" stroke="#195C74" strokeWidth="1.2" />
      <rect x="4.5" y="64.5" width="35" height="22" rx="8.5" fill="#CBD5E1" />
      <rect x="3" y="91" width="38" height="25" rx="10" fill="#EAEBEB" stroke="#195C74" strokeWidth="1.2" />
      <rect x="4.5" y="92.5" width="35" height="22" rx="8.5" fill="#CBD5E1" />

      {/* Thin vertical divider */}
      <line x1="48" y1="74" x2="48" y2="108" stroke="#195C74" strokeWidth="1" />

      {/* Right column: Tentang Properti & Fitur Properti */}
      <rect x="74" y="74" width="20" height="2.4" rx="0.6" fill="#252A30" />
      <rect x="56" y="79" width="38" height="1.5" rx="0.5" fill="#94A3B8" />
      <rect x="60" y="82" width="34" height="1.5" rx="0.5" fill="#94A3B8" />
      <rect x="58" y="85" width="36" height="1.5" rx="0.5" fill="#94A3B8" />

      <rect x="72" y="92" width="22" height="2.4" rx="0.6" fill="#F2A71B" />
      <rect x="55" y="97.5" width="15" height="1.5" rx="0.5" fill="#4B525A" />
      <circle cx="72" cy="98.2" r="1.1" fill="#F2A71B" />
      <rect x="77" y="97.5" width="14" height="1.5" rx="0.5" fill="#4B525A" />
      <circle cx="93" cy="98.2" r="1.1" fill="#F2A71B" />
      <rect x="55" y="102" width="15" height="1.5" rx="0.5" fill="#4B525A" />
      <circle cx="72" cy="102.7" r="1.1" fill="#F2A71B" />
      <rect x="77" y="102" width="14" height="1.5" rx="0.5" fill="#4B525A" />
      <circle cx="93" cy="102.7" r="1.1" fill="#F2A71B" />
      <rect x="55" y="106.5" width="15" height="1.5" rx="0.5" fill="#4B525A" />
      <circle cx="72" cy="107.2" r="1.1" fill="#F2A71B" />
      <rect x="77" y="106.5" width="14" height="1.5" rx="0.5" fill="#4B525A" />
      <circle cx="93" cy="107.2" r="1.1" fill="#F2A71B" />

      {/* Bottom dual overlapping wave domes (flat top right dome) */}
      <path d="M 0,136 Q 1,126 12,126 L 100,126 L 100,141 L 0,141 Z" fill="#0B3E52" />
      <path d="M 56,141 C 57,129 64,123 75,123 L 100,123 L 100,141 Z" fill="#195C74" />
      <rect x="6" y="131.5" width="24" height="2.4" rx="0.6" fill="#FFFFFF" />
      <rect x="6" y="135.5" width="18" height="1.4" rx="0.5" fill="#FFFFFF" opacity="0.75" />
      <rect x="72" y="129.5" width="22" height="1.8" rx="0.5" fill="#FFFFFF" />
      <rect x="66" y="133" width="28" height="1.4" rx="0.5" fill="#FFFFFF" opacity="0.8" />
    </svg>
  );
}
