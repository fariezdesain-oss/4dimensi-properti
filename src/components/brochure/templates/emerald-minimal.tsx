import { Home } from "lucide-react";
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

function DeskPhoneSvg({
  color,
  holeColor,
}: {
  color: string;
  holeColor: string;
}) {
  return (
    <svg
      viewBox="0 0 28 24"
      width={26}
      height={23}
      style={{ width: "26px", height: "23px", flexShrink: 0 }}
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M 2.5 8.5 C 5.5 3.5 22.5 3.5 25.5 8.5 C 26 9.4 25.4 10.6 24.2 10.6 H 20.4 C 19.5 10.6 18.8 10 18.6 9.1 C 18.4 8.2 17.7 7.8 14 7.8 C 10.3 7.8 9.6 8.2 9.4 9.1 C 9.2 10 8.5 10.6 7.6 10.6 H 3.8 C 2.6 10.6 2 9.4 2.5 8.5 Z"
        fill={color}
      />
      <rect x="9.6" y="10.2" width="2" height="2" fill={color} />
      <rect x="16.4" y="10.2" width="2" height="2" fill={color} />
      <path
        d="M 7.8 11.8 H 20.2 L 23.6 19.2 C 24 20.1 23.3 21.1 22.3 21.1 H 5.7 C 4.7 21.1 4 20.1 4.4 19.2 Z"
        fill={color}
      />
      <circle cx="14" cy="16.4" r="2.3" fill={holeColor} />
    </svg>
  );
}

function SolidEnvelopeSvg({ color }: { color: string }) {
  return (
    <svg
      viewBox="0 0 24 18"
      width={20}
      height={15}
      style={{ width: "20px", height: "15px", flexShrink: 0 }}
      fill="none"
      aria-hidden="true"
    >
      <rect x="1.5" y="1.5" width="21" height="15" rx="1.2" fill={color} />
      <path
        d="M 2.8 2.8 L 12 10.2 L 21.2 2.8"
        stroke="#FFFFFF"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M 2.8 15.2 L 8.8 9.2 M 21.2 15.2 L 15.2 9.2"
        stroke="#FFFFFF"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function SolidGlobeSvg({ color }: { color: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={20}
      height={20}
      style={{ width: "20px", height: "20px", flexShrink: 0 }}
      fill="none"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9.5" fill={color} />
      <ellipse cx="12" cy="12" rx="4.2" ry="9.2" stroke="#FFFFFF" strokeWidth="1.4" />
      <path d="M 2.8 12 H 21.2" stroke="#FFFFFF" strokeWidth="1.4" />
      <path d="M 4.4 7.8 H 19.6" stroke="#FFFFFF" strokeWidth="1.25" />
      <path d="M 4.4 16.2 H 19.6" stroke="#FFFFFF" strokeWidth="1.25" />
    </svg>
  );
}

function SolidAddressHouseSvg({ color }: { color: string }) {
  return (
    <svg
      viewBox="1.5 2.5 21 18"
      width={19}
      height={16.5}
      style={{
        width: "19px",
        height: "16.5px",
        flexShrink: 0,
        transform: "translateY(-1px)",
      }}
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M 1.5 11 L 12 2.5 L 22.5 11 L 20.2 13.4 L 12 6.8 L 3.8 13.4 Z"
        fill={color}
      />
      <rect x="16.5" y="4.2" width="2.6" height="4.8" fill={color} />
      <path
        d="M 5 13.5 L 12 7.8 L 19 13.5 V 20.5 H 14.3 V 15.2 H 9.7 V 20.5 H 5 Z"
        fill={color}
      />
    </svg>
  );
}

function InteriorPhotoFrame({
  url,
  fallbackLabel,
  surfaceColor,
  mutedColor,
  borderColor,
}: {
  url: string | undefined;
  fallbackLabel: string;
  surfaceColor: string;
  mutedColor: string;
  borderColor: string;
}) {
  return (
    <div
      className="relative overflow-hidden"
      style={{
        height: "186px",
        width: "428px",
        background: surfaceColor,
        border: url ? undefined : `1px solid ${borderColor}`,
      }}
    >
      {url ? (
        <BrochureImg
          src={url}
          alt={fallbackLabel}
          className="h-full w-full object-cover"
        />
      ) : (
        <div
          className="flex h-full w-full flex-col items-center justify-center gap-1.5"
          style={{ color: mutedColor }}
        >
          <Home size={24} strokeWidth={1.75} aria-hidden="true" />
          <span className="text-[10.5px] font-semibold uppercase tracking-wider">
            {fallbackLabel}
          </span>
        </div>
      )}
    </div>
  );
}

function splitBrandLines(name: string): { line1: string; line2: string | null } {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 2) {
    return { line1: words[0], line2: words[1] };
  }
  return { line1: name.trim(), line2: null };
}

export function Template(props: BrochureTemplateProps) {
  const { project, brochure, palette, qrDataUrl } = props;
  const data = resolveBrochureData(project, brochure);
  const { config } = brochure;

  const features = data.features.slice(0, 5);
  const subheadlineText = data.subheadline || data.tagline;
  const hasQr = Boolean(config.visibility.showMapsQr && qrDataUrl && project.mapsUrl);
  const brandLines = splitBrandLines(data.brandName);

  const titleFontPx = fitBrochureTitleFontSize({
    text: data.displayTitle,
    maxWidthPx: 696,
    maxHeightPx: 82,
    maxFontPx: 64,
    minFontPx: 15,
    lineHeight: 1.02,
    charWidthRatio: 0.72,
    letterSpacingEm: 0.02,
  });

  const featureItemCount = Math.max(1, features.length);
  const featureGapPx = featureItemCount <= 3 ? 10 : 6;
  const featureMaxHeightPx = Math.floor(
    (150 - featureGapPx * (featureItemCount - 1)) / featureItemCount
  );
  const featureFontPx = features.reduce(
    (minPx, item) =>
      Math.min(
        minPx,
        fitBrochureTitleFontSize({
          text: item,
          maxWidthPx: 264,
          maxHeightPx: featureMaxHeightPx,
          maxFontPx: 14.5,
          minFontPx: 11.5,
          lineHeight: 1.2,
          charWidthRatio: 0.56,
        })
      ),
    14.5
  );

  const priceLen = data.priceText.length;
  const priceFontPx =
    priceLen <= 10 ? 40 : priceLen <= 14 ? 34 : priceLen <= 18 ? 30 : 25;

  return (
    <div
      className="relative overflow-hidden select-none"
      style={{
        height: "1123px",
        width: "794px",
        background: palette.bg,
        color: palette.text,
        fontFamily: 'var(--font-source-sans), "Source Sans 3", sans-serif',
      }}
    >
      {/* Top Hero Full-Bleed (554px) */}
      <div
        className="relative w-full overflow-hidden"
        style={{ height: "554px", width: "794px" }}
      >
        <BrochureHeroSlot
          src={data.heroSrc}
          alt={`Foto eksterior ${data.displayTitle}`}
          objectPosition={data.heroObjPos}
          project={project}
          className="h-full w-full object-cover"
        />

        {/* Frameless Top-Left Brand Lockup */}
        <div
          className="absolute flex items-center"
          style={{
            left: "50px",
            top: "48px",
            gap: "10px",
            maxWidth: "280px",
          }}
        >
          <BrochureLogoImg
            src={resolveBrochureLogoUrl(config.brand.logoUrl)}
            alt={`Logo ${data.brandName}`}
            baseHeight={46}
            maxWidth={130}
            maxHeight={78}
            scale={config.brand.logoScale ?? 1}
          />

          <div
            className="min-w-0 uppercase"
            style={{
              fontFamily: 'var(--font-montserrat), "Montserrat", sans-serif',
              fontSize: "19.5px",
              fontWeight: 700,
              lineHeight: 1.06,
              letterSpacing: "0.02em",
              color: palette.text,
              textShadow:
                "0 1px 12px rgba(255, 255, 255, 0.95), 0 0 4px rgba(255, 255, 255, 0.85)",
              maxWidth: "195px",
            }}
          >
            {brandLines.line2 ? (
              <>
                <span className="block truncate">{brandLines.line1}</span>
                <span className="block truncate">{brandLines.line2}</span>
              </>
            ) : (
              <span className="line-clamp-2 block">{brandLines.line1}</span>
            )}
          </div>
        </div>

        {/* Semi-Transparent Emerald Overlay Band (184px) */}
        <div
          className="absolute inset-x-0 bottom-0 flex flex-col items-center justify-center text-center"
          style={{
            height: "184px",
            padding: "18px 44px 22px",
            background: hexToRgba(palette.primary, 0.8),
            color: palette.onPrimary,
          }}
        >
          <h1
            className="break-words uppercase"
            style={{
              fontSize: `${titleFontPx}px`,
              fontWeight: 900,
              lineHeight: 1.02,
              letterSpacing: "0.02em",
              color: palette.onPrimary,
            }}
          >
            {data.displayTitle}
          </h1>

          <span
            className="inline-flex items-center justify-center uppercase"
            style={{
              marginTop: "10px",
              background: "#FFFFFF",
              color: "#33363C",
              borderRadius: "9999px",
              padding: "3px 18px 2px",
              fontSize: "17px",
              fontWeight: 600,
              letterSpacing: "0.015em",
              lineHeight: 1.08,
            }}
          >
            {data.ctaLabel || "HUBUNGI KAMI"}
          </span>

          <div
            className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1"
            style={{ marginTop: "8px" }}
          >
            <div className="flex items-center" style={{ gap: "10px" }}>
              <DeskPhoneSvg color={palette.onPrimary} holeColor={palette.primary} />
              <span
                style={{
                  fontSize: "27px",
                  fontWeight: 600,
                  letterSpacing: "0.02em",
                  lineHeight: 1,
                }}
              >
                <BrochurePhoneLink
                  phone={data.phonePrimary}
                  waHref={data.waHref}
                  color={palette.onPrimary}
                  className="leading-none tabular-nums"
                />
              </span>
            </div>
            {data.phoneSecondary ? (
              <span
                className="font-semibold tabular-nums"
                style={{
                  fontSize: "15px",
                  letterSpacing: "0.02em",
                  color: hexToRgba(palette.onPrimary, 0.92),
                }}
              >
                / {data.phoneSecondary}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {/* Bottom Asymmetric Split (569px: 366px Left / 428px Right) */}
      <div
        className="flex w-full"
        style={{ height: "569px", width: "794px" }}
      >
        {/* Left White Column (366px) locked into 3 alignment bands */}
        <div
          className="flex h-full shrink-0 flex-col"
          style={{
            width: "366px",
            height: "569px",
            paddingLeft: "50px",
            paddingRight: "24px",
            background: palette.bg,
          }}
        >
          {/* Band 1 (214px): Price + Teaser aligned beside Photo 1 */}
          <div
            style={{
              height: "214px",
              paddingTop: "46px",
            }}
          >
            {config.visibility.showPrice ? (
              <div>
                <span
                  className="inline-block uppercase"
                  style={{
                    background: palette.primary,
                    color: palette.onPrimary,
                    padding: "6px 16px",
                    fontSize: "16.5px",
                    fontWeight: 400,
                    letterSpacing: "0.04em",
                    lineHeight: 1.12,
                  }}
                >
                  {data.priceLabel}
                </span>
                <div
                  className="tabular-nums"
                  style={{
                    marginTop: "8px",
                    color: palette.primary,
                    fontSize: `${priceFontPx}px`,
                    fontWeight: 900,
                    lineHeight: 1.02,
                    letterSpacing: "-0.01em",
                  }}
                >
                  {data.priceText}
                </div>
              </div>
            ) : null}

            {subheadlineText ? (
              <p
                className="line-clamp-3"
                style={{
                  marginTop: config.visibility.showPrice ? "8px" : "0px",
                  fontSize: "11px",
                  lineHeight: 1.42,
                  color: palette.muted,
                  maxWidth: "235px",
                }}
              >
                {subheadlineText}
              </p>
            ) : null}
          </div>

          {/* Band 2 (200px): Special Features aligned beside Photo 2 */}
          <div
            style={{
              height: "200px",
              paddingTop: "14px",
            }}
          >
            <h2
              className="uppercase"
              style={{
                fontSize: "24px",
                fontWeight: 600,
                letterSpacing: "0.015em",
                lineHeight: 1.12,
                color: palette.primary,
              }}
            >
              FITUR UNGGULAN
            </h2>
            <ul
              style={{
                marginTop: "10px",
                display: "flex",
                flexDirection: "column",
                gap: `${featureGapPx}px`,
              }}
            >
              {features.map((item, idx) => (
                <li
                  key={`${item}-${idx}`}
                  className="flex min-w-0 items-start"
                  style={{
                    gap: "14px",
                    fontSize: `${featureFontPx}px`,
                    fontWeight: 400,
                    lineHeight: 1.2,
                    color: palette.text,
                  }}
                >
                  <span
                    className="mt-[4px] shrink-0 rounded-full"
                    style={{
                      height: "10px",
                      width: "10px",
                      background: palette.primary,
                    }}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1 break-words">{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Band 3 (155px): Contacts aligned beside Dark Charcoal Box */}
          <div
            className="flex items-center justify-between gap-2.5"
            style={{
              height: "155px",
              paddingTop: "18px",
              paddingBottom: "20px",
            }}
          >
            <div
              className="flex min-w-0 flex-1 flex-col"
              style={{
                gap: "11px",
                fontSize: "14.5px",
                fontWeight: 400,
                lineHeight: 1.2,
                color: palette.text,
              }}
            >
              {data.email ? (
                <div className="flex items-center" style={{ gap: "14px" }}>
                  <SolidEnvelopeSvg color={palette.primary} />
                  <span className="truncate">{data.email}</span>
                </div>
              ) : null}
              {data.website ? (
                <div className="flex items-center" style={{ gap: "14px" }}>
                  <SolidGlobeSvg color={palette.primary} />
                  <span className="truncate">{data.website}</span>
                </div>
              ) : null}
              {config.visibility.showAddress ? (
                <div className="flex items-center" style={{ gap: "14px" }}>
                  <SolidAddressHouseSvg color={palette.primary} />
                  <span className="line-clamp-2 leading-[1.2]">{data.addressText}</span>
                </div>
              ) : null}
            </div>

            {hasQr ? (
              <div
                className="shrink-0 rounded-lg"
                style={{ border: `1px solid ${palette.border}` }}
              >
                <BrochureQrBadge
                  qrDataUrl={qrDataUrl}
                  mapsUrl={project.mapsUrl}
                  projectName={data.displayTitle}
                  size={44}
                />
              </div>
            ) : null}
          </div>
        </div>

        {/* Right Photo Stack + Flush Charcoal Box (428px) */}
        <div
          className="flex h-full shrink-0 flex-col justify-between"
          style={{
            width: "428px",
            height: "569px",
            paddingTop: "14px",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "14px",
            }}
          >
            {[0, 1].map((idx) => (
              <InteriorPhotoFrame
                key={idx}
                url={data.galleryItems[idx]?.url}
                fallbackLabel={idx === 0 ? "Ruang Tamu" : "Kamar Tidur"}
                surfaceColor={palette.surface}
                mutedColor={palette.muted}
                borderColor={palette.border}
              />
            ))}
          </div>

          <div
            style={{
              height: "155px",
              width: "428px",
              background: palette.secondary,
              color: "#FFFFFF",
              padding: "28px 34px 20px 36px",
            }}
          >
            {config.visibility.showDescription ? (
              <>
                <h3
                  className="uppercase"
                  style={{
                    fontSize: "23px",
                    fontWeight: 600,
                    lineHeight: 1.12,
                    letterSpacing: "0.02em",
                    color: "#FFFFFF",
                  }}
                >
                  TENTANG PROPERTI:
                </h3>
                <p
                  className="line-clamp-4 whitespace-pre-wrap"
                  style={{
                    marginTop: "8px",
                    fontSize: "12px",
                    fontWeight: 400,
                    lineHeight: 1.46,
                    color: "rgba(255, 255, 255, 0.88)",
                  }}
                >
                  {data.displayDescription}
                </p>
              </>
            ) : null}
          </div>
        </div>
      </div>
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

      {/* Top 49% Hero Photo Area */}
      <rect x="0" y="0" width="100" height="69" fill="#DCE4E1" />
      <polygon points="14,50 48,14 86,28 86,56 14,56" fill="#9AA8A3" />
      <polygon points="48,14 86,28 86,56 48,56" fill="#6F7E78" />

      {/* Frameless Top-Left Brand Mark */}
      <path d="M 6 9 L 9.5 6 L 13 9 V 12.5 H 6 Z" fill="#0B6B52" />
      <rect x="15" y="7" width="14" height="2" rx="0.6" fill="#2B2E34" />
      <rect x="15" y="10.2" width="11" height="2" rx="0.6" fill="#2B2E34" />

      {/* Emerald Overlay Banner */}
      <rect x="0" y="47" width="100" height="22" fill="#0B6B52" fillOpacity="0.82" />
      <rect x="18" y="51" width="64" height="4" rx="1" fill="#FFFFFF" />
      <rect x="35" y="57.5" width="30" height="3.5" rx="1.75" fill="#FFFFFF" />
      <rect
        x="31"
        y="63"
        width="38"
        height="2.2"
        rx="0.9"
        fill="#FFFFFF"
        fillOpacity="0.92"
      />

      {/* Left White Specs Column (46%) */}
      <rect x="6" y="75" width="22" height="4" fill="#0B6B52" />
      <rect x="6" y="81" width="29" height="4.5" rx="1" fill="#0B6B52" />
      <rect
        x="6"
        y="88"
        width="33"
        height="1.6"
        rx="0.7"
        fill="#4B525A"
        fillOpacity="0.55"
      />
      <rect
        x="6"
        y="91"
        width="26"
        height="1.6"
        rx="0.7"
        fill="#4B525A"
        fillOpacity="0.55"
      />

      <rect x="6" y="97" width="24" height="2.6" rx="0.8" fill="#0B6B52" />
      <circle cx="7.5" cy="103.5" r="1.2" fill="#0B6B52" />
      <rect x="12" y="102.5" width="23" height="1.8" rx="0.8" fill="#2B2E34" fillOpacity="0.75" />
      <circle cx="7.5" cy="108" r="1.2" fill="#0B6B52" />
      <rect x="12" y="107" width="20" height="1.8" rx="0.8" fill="#2B2E34" fillOpacity="0.75" />
      <circle cx="7.5" cy="112.5" r="1.2" fill="#0B6B52" />
      <rect x="12" y="111.5" width="24" height="1.8" rx="0.8" fill="#2B2E34" fillOpacity="0.75" />
      <circle cx="7.5" cy="117" r="1.2" fill="#0B6B52" />
      <rect x="12" y="116" width="18" height="1.8" rx="0.8" fill="#2B2E34" fillOpacity="0.75" />

      {/* Bottom-Left Emerald Contact Rows */}
      <rect x="6" y="124" width="2.4" height="2.4" rx="0.5" fill="#0B6B52" />
      <rect x="10.5" y="124.4" width="26" height="1.6" rx="0.7" fill="#2B2E34" fillOpacity="0.7" />
      <rect x="6" y="128.5" width="2.4" height="2.4" rx="0.5" fill="#0B6B52" />
      <rect x="10.5" y="128.9" width="22" height="1.6" rx="0.7" fill="#2B2E34" fillOpacity="0.7" />
      <rect x="6" y="133" width="2.4" height="2.4" rx="0.5" fill="#0B6B52" />
      <rect x="10.5" y="133.4" width="28" height="1.6" rx="0.7" fill="#2B2E34" fillOpacity="0.7" />

      {/* Right Column (54%): 2 Stacked Photos + Flush Charcoal Box */}
      <rect x="46" y="71.5" width="54" height="21.5" fill="#D5E2DD" />
      <rect x="52" y="76.5" width="16" height="11" rx="1" fill="#B5C7C0" />
      <rect x="72" y="78.5" width="22" height="9" rx="1" fill="#A0B5AE" />

      <rect x="46" y="95" width="54" height="21.5" fill="#C9D8D2" />
      <rect x="54" y="101.5" width="26" height="10" rx="1" fill="#9BB1A9" />
      <rect x="83" y="98.5" width="12" height="13" rx="1" fill="#B0C3BC" />

      <rect x="46" y="118.5" width="54" height="22.5" fill="#2E3036" />
      <rect x="51" y="123" width="30" height="2.6" rx="0.8" fill="#FFFFFF" />
      <rect
        x="51"
        y="128"
        width="42"
        height="1.5"
        rx="0.7"
        fill="#FFFFFF"
        fillOpacity="0.72"
      />
      <rect
        x="51"
        y="131.3"
        width="39"
        height="1.5"
        rx="0.7"
        fill="#FFFFFF"
        fillOpacity="0.72"
      />
      <rect
        x="51"
        y="134.6"
        width="30"
        height="1.5"
        rx="0.7"
        fill="#FFFFFF"
        fillOpacity="0.72"
      />
    </svg>
  );
}
