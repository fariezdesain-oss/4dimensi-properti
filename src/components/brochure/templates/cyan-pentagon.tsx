import { Home, Mail, Phone } from "lucide-react";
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

const DEFAULT_ROOM_LABELS = ["Kamar Tidur", "Dapur", "Ruang Tamu"] as const;
const MONTSERRAT = 'var(--font-montserrat), "Montserrat", sans-serif';
const PT_SERIF = 'var(--font-pt-serif), "PT Serif", Georgia, serif';

function splitTwoLineHeading(text: string): {
  lead: string;
  rest: string | null;
} {
  const trimmed = text.trim();
  if (!trimmed) return { lead: "", rest: null };
  const spaceIdx = trimmed.indexOf(" ");
  if (spaceIdx === -1) return { lead: trimmed, rest: null };
  return {
    lead: trimmed.slice(0, spaceIdx),
    rest: trimmed.slice(spaceIdx + 1).trim() || null,
  };
}

function splitHeroThreeLines(
  tagline: string,
  title: string
): { topLine: string; bigLine: string; bottomLine: string | null } {
  const cleanTitle = title.trim();
  const words = cleanTitle.split(/\s+/).filter(Boolean);
  const cleanTagline = tagline.trim();

  if (words.length >= 3) {
    return {
      topLine: cleanTagline || words[0],
      bigLine: words[1],
      bottomLine: words.slice(2).join(" "),
    };
  }
  if (words.length === 2) {
    return {
      topLine: cleanTagline || "HUNIAN",
      bigLine: words[0],
      bottomLine: words[1],
    };
  }
  return {
    topLine: cleanTagline || "HUNIAN",
    bigLine: cleanTitle,
    bottomLine: null,
  };
}

function HexHouseCrestSvg({ color }: { color: string }) {
  return (
    <svg
      viewBox="0 0 42 44"
      width={38}
      height={42}
      style={{ width: "38px", height: "42px", flexShrink: 0 }}
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M 21 3 L 37 12.2 V 31.8 L 21 41 L 5 31.8 V 12.2 Z"
        stroke={color}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <path
        d="M 10.5 23 L 21 15 L 31.5 23"
        stroke={color}
        strokeWidth="2.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M 14.5 23 V 31.5 H 27.5 V 23"
        stroke={color}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function BentoRoomPhoto({
  url,
  label,
  slotNumber,
  accent,
  onAccent,
  surface,
  hasLeftBorder,
  heightPx,
  tagWidthPx,
  gridSpanTwo = false,
}: {
  url?: string;
  label: string;
  slotNumber: number;
  accent: string;
  onAccent: string;
  surface: string;
  hasLeftBorder: boolean;
  heightPx: number;
  tagWidthPx: number;
  gridSpanTwo?: boolean;
}) {
  return (
    <div
      className={gridSpanTwo ? "relative col-span-2 overflow-hidden" : "relative overflow-hidden"}
      style={{
        height: `${heightPx}px`,
        background: surface,
        borderLeft: hasLeftBorder ? `3px solid ${accent}` : "none",
        borderBottom: `3px solid ${accent}`,
        borderTop: "none",
        borderRight: "none",
      }}
    >
      {url ? (
        <BrochureImg
          src={url}
          alt={label}
          className="h-full w-full object-cover"
        />
      ) : (
        <div
          className="flex h-full w-full items-center justify-center text-[11px] font-semibold uppercase tracking-wider opacity-55"
          style={{ color: accent, fontFamily: MONTSERRAT }}
        >
          Slot Foto {slotNumber}
        </div>
      )}

      {/* Sleek low-angle triangular cyan corner tag */}
      <div
        className="pointer-events-none absolute bottom-0 right-0"
        style={{ height: "36px", width: `${tagWidthPx}px` }}
      >
        <svg
          viewBox={`0 0 ${tagWidthPx} 36`}
          width={tagWidthPx}
          height={36}
          className="h-full w-full"
          aria-hidden="true"
        >
          <polygon
            points={`${tagWidthPx},0 ${tagWidthPx},36 0,36`}
            fill={accent}
          />
        </svg>
        <span
          className="absolute truncate text-right leading-none"
          style={{
            bottom: "6px",
            right: "10px",
            maxWidth: `${tagWidthPx - 36}px`,
            fontFamily: MONTSERRAT,
            fontSize: "11px",
            fontWeight: 500,
            color: onAccent,
          }}
        >
          {label}
        </span>
      </div>
    </div>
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
  const hasQr = Boolean(
    config.visibility.showMapsQr && qrDataUrl && project.mapsUrl
  );
  const secondarySplit = splitTwoLineHeading(data.secondaryHeading);
  const heroLockup = splitHeroThreeLines(data.tagline, data.displayTitle);

  const brandLen = data.brandName.trim().length;
  const brandFontPx = brandLen <= 10 ? 25 : brandLen <= 15 ? 20 : 16;

  const topLineLen = heroLockup.topLine.length;
  const topLinePx =
    topLineLen <= 8 ? 34 : topLineLen <= 12 ? 26 : topLineLen <= 16 ? 20 : 16;

  const bigLineLen = heroLockup.bigLine.length;
  const bigLinePx =
    bigLineLen <= 5 ? 48 : bigLineLen <= 8 ? 40 : bigLineLen <= 12 ? 30 : 24;

  const bottomLineLen = (heroLockup.bottomLine ?? "").length;
  const bottomLinePx =
    bottomLineLen <= 6 ? 34 : bottomLineLen <= 11 ? 26 : bottomLineLen <= 16 ? 21 : 17;

  const priceLen = data.priceText.length;
  const priceFontPx =
    priceLen <= 10 ? 30 : priceLen <= 15 ? 24 : priceLen <= 19 ? 20 : 17;

  const phoneStr = data.phonePrimary.trim();
  const ctaPhonePx =
    phoneStr.length <= 13 ? 24 : phoneStr.length <= 17 ? 19 : 16;

  return (
    <div
      className="relative overflow-hidden select-none"
      style={{
        height: "1123px",
        width: "794px",
        background: palette.bg,
        color: palette.text,
        fontFamily: MONTSERRAT,
      }}
    >
      {/* Left cool light-gray sidebar backdrop (364px) */}
      <div
        className="absolute bottom-0 left-0"
        style={{
          top: "448px",
          width: "364px",
          background: palette.surface,
        }}
      />

      {/* Top Full-Bleed Exterior Hero (448px) */}
      <div
        className="absolute left-0 top-0 overflow-hidden"
        style={{ height: "448px", width: "794px" }}
      >
        <BrochureHeroSlot
          src={data.heroSrc}
          alt={`Foto eksterior ${data.displayTitle}`}
          objectPosition={data.heroObjPos}
          project={project}
          className="h-full w-full object-cover"
        />

        {/* Two crisp straight-angled translucent cyan V-chevron ribbons */}
        <svg
          viewBox="0 0 794 96"
          width={794}
          height={96}
          className="pointer-events-none absolute bottom-0 left-0"
          style={{ height: "96px", width: "794px" }}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <polygon
            points="0,10 364,54 794,12 794,96 0,96"
            fill={hexToRgba(palette.accent, 0.44)}
          />
          <polygon
            points="0,28 330,66 794,28 794,96 0,96"
            fill={hexToRgba(palette.accent, 0.56)}
          />
        </svg>
      </div>

      {/* Top-Left Hanging Cyan Downward Pentagon Brand Ribbon (273x128) */}
      <div
        className="absolute top-0 z-20"
        style={{ left: "60px", height: "128px", width: "273px" }}
      >
        <svg
          viewBox="0 0 273 128"
          width={273}
          height={128}
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <polygon
            points="0,0 273,0 273,88 136.5,128 0,88"
            fill={hexToRgba(palette.accent, 0.85)}
          />
        </svg>
        <div
          className="relative z-10 flex w-full items-center justify-center px-4 pt-2"
          style={{ height: "92px", gap: "12px" }}
        >
          {config.brand.logoUrl ? (
            <BrochureLogoImg
              src={config.brand.logoUrl}
              alt={`Logo ${data.brandName}`}
              baseHeight={42}
              maxWidth={120}
              maxHeight={70}
              scale={config.brand.logoScale ?? 1}
            />
          ) : (
            <HexHouseCrestSvg color={palette.onAccent} />
          )}

          <span
            className="truncate uppercase"
            style={{
              fontSize: `${brandFontPx}px`,
              fontWeight: 800,
              letterSpacing: "0.03em",
              lineHeight: 1.05,
              color: palette.onAccent,
            }}
          >
            {data.brandName}
          </span>
        </div>
      </div>

      {/* Left Hero-to-Sidebar Upward Cyan House-Pentagon Card (273x286) */}
      <div
        className="absolute z-20"
        style={{
          left: "60px",
          top: "284px",
          width: "273px",
          height: "286px",
        }}
      >
        <svg
          viewBox="0 0 273 286"
          width={273}
          height={286}
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="cyan-pentagon-glass" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={palette.accent} stopOpacity="0.76" />
              <stop offset="57%" stopColor={palette.accent} stopOpacity="0.80" />
              <stop offset="58%" stopColor={palette.accent} stopOpacity="0.96" />
              <stop offset="100%" stopColor={palette.accent} stopOpacity="0.96" />
            </linearGradient>
          </defs>
          <polygon
            points="136.5,0 273,42 273,286 0,286 0,42"
            fill="url(#cyan-pentagon-glass)"
          />
        </svg>

        <div
          className="relative z-10 flex h-full w-full flex-col items-center justify-center text-center"
          style={{ padding: "42px 18px 18px", gap: "18px" }}
        >
          <div className="w-full">
            <div
              className="truncate uppercase"
              style={{
                fontSize: `${topLinePx}px`,
                fontWeight: 300,
                letterSpacing: "0.11em",
                lineHeight: 1.05,
                color: palette.onAccent,
              }}
            >
              {heroLockup.topLine}
            </div>
            <h1
              className="truncate uppercase"
              style={{
                marginTop: "2px",
                fontSize: `${bigLinePx}px`,
                fontWeight: 800,
                letterSpacing: "0.08em",
                lineHeight: 0.98,
                color: palette.onAccent,
              }}
            >
              {heroLockup.bigLine}
            </h1>
            {heroLockup.bottomLine ? (
              <div
                className="truncate uppercase"
                style={{
                  marginTop: "4px",
                  fontSize: `${bottomLinePx}px`,
                  fontWeight: 700,
                  letterSpacing: "0.07em",
                  lineHeight: 1.08,
                  color: palette.onAccent,
                }}
              >
                {heroLockup.bottomLine}
              </div>
            ) : null}
          </div>

          {config.visibility.showPrice ? (
            <div className="w-full" style={{ fontFamily: MONTSERRAT }}>
              <div
                style={{
                  fontSize: "15.5px",
                  fontWeight: 400,
                  lineHeight: 1.15,
                  color: palette.onAccent,
                }}
              >
                {data.priceLabel}
              </div>
              <div
                className="tabular-nums"
                style={{
                  marginTop: "3px",
                  fontFamily: PT_SERIF,
                  fontSize: `${priceFontPx}px`,
                  fontWeight: 700,
                  letterSpacing: "0.02em",
                  lineHeight: 1.05,
                  color: palette.onAccent,
                }}
              >
                {data.priceText}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Left Sidebar Content below Pentagon Card (602..1099px) */}
      <aside
        className="absolute left-0 z-10 flex flex-col justify-between"
        style={{
          top: "602px",
          bottom: "24px",
          width: "364px",
          padding: "0 31px 8px 60px",
        }}
      >
        <div className="flex flex-col" style={{ gap: "24px" }}>
          {/* Editorial Secondary Block */}
          <div>
            <h2
              className="uppercase"
              style={{ letterSpacing: "0.04em", lineHeight: 1.12 }}
            >
              <span
                className="block"
                style={{
                  fontSize: "21px",
                  fontWeight: 700,
                  color: palette.accent,
                }}
              >
                {secondarySplit.lead}
              </span>
              {secondarySplit.rest ? (
                <span
                  className="block"
                  style={{
                    fontSize: "20px",
                    fontWeight: 500,
                    color: palette.text,
                  }}
                >
                  {secondarySplit.rest}
                </span>
              ) : null}
            </h2>
            <p
              className="line-clamp-4 whitespace-pre-wrap break-words"
              style={{
                marginTop: "9px",
                fontFamily: PT_SERIF,
                fontSize: "11px",
                fontWeight: 400,
                lineHeight: 1.54,
                color: palette.muted,
              }}
            >
              {data.secondaryDescription}
            </p>
          </div>

          {/* FITUR / PROPERTI + 4 Feature Rows with Thin Horizontal Dividers */}
          <div>
            <h2
              className="uppercase"
              style={{ letterSpacing: "0.04em", lineHeight: 1.12 }}
            >
              <span
                className="block"
                style={{
                  fontSize: "21px",
                  fontWeight: 700,
                  color: palette.accent,
                }}
              >
                FITUR
              </span>
              <span
                className="block"
                style={{
                  fontSize: "20px",
                  fontWeight: 500,
                  color: palette.text,
                }}
              >
                PROPERTI
              </span>
            </h2>
            <ul
              className="flex flex-col"
              style={{
                marginTop: "11px",
                gap: "6.5px",
                fontFamily: PT_SERIF,
              }}
            >
              {data.features.slice(0, 4).map((item, idx) => (
                <li
                  key={`${item}-${idx}`}
                  className="flex items-center"
                  style={{
                    gap: "9px",
                    fontSize: "11.5px",
                    fontWeight: 400,
                    lineHeight: 1.35,
                    color: palette.muted,
                    borderBottom: "1px solid rgba(78, 86, 96, 0.22)",
                    paddingBottom: "5.5px",
                  }}
                >
                  <svg
                    viewBox="0 0 14 14"
                    width={13}
                    height={13}
                    style={{ width: "13px", height: "13px", flexShrink: 0 }}
                    aria-hidden="true"
                  >
                    <circle
                      cx="7"
                      cy="7"
                      r="5.5"
                      fill="none"
                      stroke={palette.accent}
                      strokeWidth="1.2"
                    />
                    <path
                      d="M4.5 7.1L6.2 8.8L9.6 5.3"
                      fill="none"
                      stroke={palette.accent}
                      strokeWidth="1.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span className="truncate">{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Upright Bold Cyan CTA Quote + Downward Chevron Banner */}
        <div className="flex flex-col" style={{ gap: "12px" }}>
          <p
            className="line-clamp-2 break-words px-1 text-center"
            style={{
              fontSize: "13px",
              fontWeight: 700,
              fontStyle: "normal",
              lineHeight: 1.34,
              color: palette.accent,
            }}
          >
            &ldquo;{data.calloutText}&rdquo;
          </p>

          <div
            className="relative"
            style={{ width: "273px", height: "78px" }}
          >
            <svg
              viewBox="0 0 273 78"
              width={273}
              height={78}
              className="pointer-events-none absolute inset-0 h-full w-full"
              aria-hidden="true"
            >
              <polygon
                points="0,0 273,0 273,54 136.5,78 0,54"
                fill={palette.accent}
              />
            </svg>
            <div
              className="relative z-10 flex w-full flex-col items-center justify-center px-3 text-center"
              style={{ height: "58px" }}
            >
              <div
                className="uppercase leading-none"
                style={{
                  fontSize: "14.5px",
                  fontWeight: 700,
                  letterSpacing: "0.05em",
                  color: palette.onAccent,
                }}
              >
                {data.ctaLabel}
              </div>
              <span
                style={{
                  marginTop: "4px",
                  fontFamily: MONTSERRAT,
                  fontSize: `${ctaPhonePx}px`,
                  fontWeight: 700,
                  letterSpacing: "0.02em",
                  lineHeight: 1.02,
                }}
              >
                <BrochurePhoneLink
                  phone={data.phonePrimary}
                  waHref={data.waHref}
                  color={palette.onAccent}
                  className="leading-none tabular-nums"
                />
              </span>
            </div>
          </div>
        </div>
      </aside>

      {/* Right White Column below Hero (448..1087px) with Locked Landmarks */}
      <main
        className="absolute right-0 z-10"
        style={{
          left: "364px",
          top: "448px",
          bottom: "36px",
          width: "430px",
        }}
      >
        {/* Intro Block at y=500px (aligned with Price Starts At) */}
        <div
          className="absolute"
          style={{ top: "52px", left: "26px", right: "24px" }}
        >
          <h2
            className="uppercase"
            style={{ letterSpacing: "0.04em", lineHeight: 1.12 }}
          >
            <span
              className="block"
              style={{
                fontSize: "21px",
                fontWeight: 700,
                color: palette.accent,
              }}
            >
              TEMUKAN
            </span>
            <span
              className="block"
              style={{
                fontSize: "20px",
                fontWeight: 500,
                color: palette.text,
              }}
            >
              HUNIAN IMPIAN ANDA
            </span>
          </h2>

          {config.visibility.showDescription ? (
            <div
              style={{
                marginTop: "8px",
                borderLeft: `2.5px solid ${palette.accent}`,
                paddingLeft: "10px",
              }}
            >
              <p
                className="line-clamp-3 whitespace-pre-wrap break-words"
                style={{
                  fontFamily: PT_SERIF,
                  fontSize: "10.5px",
                  fontWeight: 400,
                  lineHeight: 1.48,
                  color: palette.muted,
                }}
              >
                {data.displayDescription}
              </p>
            </div>
          ) : null}
        </div>

        {/* 2+1 Bento Room Photo Grid at y=598px (aligned with KEUNGGULAN / KAWASAN) */}
        <div
          className="absolute"
          style={{ top: "150px", left: "26px", right: "24px" }}
        >
          <div className="grid grid-cols-2" style={{ gap: "6px" }}>
            <BentoRoomPhoto
              url={data.galleryItems[0]?.url}
              label={data.galleryItems[0]?.label || DEFAULT_ROOM_LABELS[0]}
              slotNumber={1}
              accent={palette.accent}
              onAccent={palette.onAccent}
              surface={palette.surface}
              hasLeftBorder
              heightPx={198}
              tagWidthPx={152}
            />
            <BentoRoomPhoto
              url={data.galleryItems[1]?.url}
              label={data.galleryItems[1]?.label || DEFAULT_ROOM_LABELS[1]}
              slotNumber={2}
              accent={palette.accent}
              onAccent={palette.onAccent}
              surface={palette.surface}
              hasLeftBorder={false}
              heightPx={198}
              tagWidthPx={152}
            />
            <BentoRoomPhoto
              url={data.galleryItems[2]?.url}
              label={data.galleryItems[2]?.label || DEFAULT_ROOM_LABELS[2]}
              slotNumber={3}
              accent={palette.accent}
              onAccent={palette.onAccent}
              surface={palette.surface}
              hasLeftBorder
              heightPx={202}
              tagWidthPx={200}
              gridSpanTwo
            />
          </div>
        </div>

        {/* Bottom-Right 3-Column Contact Strip centered beside HUBUNGI KAMI banner (y=1004..1087px) */}
        <footer
          className="absolute flex items-center justify-between gap-2"
          style={{
            top: "556px",
            bottom: 0,
            left: "26px",
            right: "24px",
            fontFamily: MONTSERRAT,
          }}
        >
          <div
            className="grid flex-1"
            style={{
              gap: "8px",
              gridTemplateColumns: hasQr
                ? "minmax(0, 1fr) minmax(0, 1fr)"
                : "minmax(0, 1fr) minmax(0, 1.15fr) minmax(0, 1fr)",
            }}
          >
            {/* Col 1: Phone */}
            <div className="flex min-w-0 items-center" style={{ gap: "6px" }}>
              <span
                className="flex shrink-0 items-center justify-center rounded-full"
                style={{
                  height: "22px",
                  width: "22px",
                  background: hexToRgba(palette.accent, 0.14),
                  color: palette.accent,
                }}
              >
                <Phone size={11} strokeWidth={2.2} aria-hidden="true" />
              </span>
              <span
                className="min-w-0 truncate tabular-nums"
                style={{
                  fontSize: "8.5px",
                  fontWeight: 500,
                  lineHeight: 1.3,
                  color: palette.muted,
                }}
              >
                {data.phonePrimary}
              </span>
            </div>

            {/* Col 2: Email & Website */}
            {data.email || data.website ? (
              <div className="flex min-w-0 items-center" style={{ gap: "6px" }}>
                <span
                  className="flex shrink-0 items-center justify-center rounded-full"
                  style={{
                    height: "22px",
                    width: "22px",
                    background: hexToRgba(palette.accent, 0.14),
                    color: palette.accent,
                  }}
                >
                  <Mail size={11} strokeWidth={2.2} aria-hidden="true" />
                </span>
                <div
                  className="min-w-0"
                  style={{
                    fontSize: "8.5px",
                    fontWeight: 500,
                    lineHeight: 1.3,
                    color: palette.muted,
                  }}
                >
                  {data.email ? (
                    <div className="truncate">{data.email}</div>
                  ) : null}
                  {data.website ? (
                    <div className="truncate">{data.website}</div>
                  ) : null}
                </div>
              </div>
            ) : null}

            {/* Col 3: Address */}
            {config.visibility.showAddress && data.addressText ? (
              <div className="flex min-w-0 items-center" style={{ gap: "6px" }}>
                <span
                  className="flex shrink-0 items-center justify-center rounded-full"
                  style={{
                    height: "22px",
                    width: "22px",
                    background: hexToRgba(palette.accent, 0.14),
                    color: palette.accent,
                  }}
                >
                  <Home size={11} strokeWidth={2.2} aria-hidden="true" />
                </span>
                <span
                  className="min-w-0 line-clamp-2 break-words"
                  style={{
                    fontSize: "8.5px",
                    fontWeight: 500,
                    lineHeight: 1.3,
                    color: palette.muted,
                  }}
                >
                  {data.addressText}
                </span>
              </div>
            ) : null}
          </div>

          {hasQr ? (
            <BrochureQrBadge
              qrDataUrl={qrDataUrl}
              mapsUrl={project.mapsUrl}
              projectName={project.name}
              size={40}
            />
          ) : null}
        </footer>
      </main>

      {/* Bottom Edge: Centered Shallow Cyan V-Trim (36px) */}
      <svg
        viewBox="0 0 794 36"
        width={794}
        height={36}
        className="pointer-events-none absolute bottom-0 left-0 z-20"
        style={{ height: "36px", width: "794px" }}
        aria-hidden="true"
      >
        <polygon points="0,8 397,26 794,8 794,36 0,36" fill={palette.accent} />
      </svg>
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
      <rect x="0" y="56" width="46" height="85" fill="#E7E8EA" />
      <rect x="0" y="0" width="100" height="56" fill="#94A3B8" />
      <polygon
        points="0,44 45,51 100,45 100,56 0,56"
        fill="#0EA8CC"
        opacity="0.72"
      />
      <polygon points="0,48 42,53.5 100,48 100,56 0,56" fill="#0EA8CC" opacity="0.86" />
      <polygon points="7.5,0 41.5,0 41.5,11 24.5,16 7.5,11" fill="#0EA8CC" />
      <polygon points="24.5,35 41.5,41 41.5,71 7.5,71 7.5,41" fill="#0EA8CC" />
      <rect x="14" y="44" width="21" height="3" rx="0.8" fill="#FFFFFF" opacity="0.85" />
      <rect x="12" y="49" width="25" height="5" rx="0.8" fill="#FFFFFF" />
      <rect x="14" y="56" width="21" height="3.5" rx="0.8" fill="#FFFFFF" />
      <rect x="14" y="63" width="21" height="3.5" rx="0.8" fill="#FFFFFF" />
      <rect x="7.5" y="76" width="22" height="3" rx="0.8" fill="#0EA8CC" />
      <rect x="7.5" y="81" width="32" height="2" rx="0.8" fill="#4E5660" opacity="0.6" />
      <rect x="7.5" y="85" width="28" height="2" rx="0.8" fill="#4E5660" opacity="0.6" />
      <rect x="7.5" y="92" width="20" height="3" rx="0.8" fill="#0EA8CC" />
      <circle cx="9.5" cy="98.5" r="1.3" fill="#0EA8CC" />
      <rect x="13.5" y="97.5" width="24" height="2" rx="0.8" fill="#4E5660" opacity="0.65" />
      <circle cx="9.5" cy="103.5" r="1.3" fill="#0EA8CC" />
      <rect x="13.5" y="102.5" width="22" height="2" rx="0.8" fill="#4E5660" opacity="0.65" />
      <circle cx="9.5" cy="108.5" r="1.3" fill="#0EA8CC" />
      <rect x="13.5" y="107.5" width="25" height="2" rx="0.8" fill="#4E5660" opacity="0.65" />
      <polygon points="7.5,121 41.5,121 41.5,130 24.5,134 7.5,130" fill="#0EA8CC" />
      <rect x="13.5" y="124" width="22" height="2.5" rx="0.8" fill="#FFFFFF" />
      <rect x="50" y="61" width="24" height="3" rx="0.8" fill="#0EA8CC" />
      <rect x="50" y="66" width="42" height="2" rx="0.8" fill="#4E5660" opacity="0.55" />
      <rect x="50" y="70" width="36" height="2" rx="0.8" fill="#4E5660" opacity="0.55" />
      <rect x="50" y="76" width="22" height="22" fill="#CBD5E1" />
      <polygon points="72,93 72,98 58,98" fill="#0EA8CC" />
      <rect x="74" y="76" width="22" height="22" fill="#CBD5E1" />
      <polygon points="96,93 96,98 82,98" fill="#0EA8CC" />
      <rect x="50" y="100" width="46" height="23" fill="#CBD5E1" />
      <polygon points="96,118 96,123 76,123" fill="#0EA8CC" />
      <circle cx="52.5" cy="129" r="1.8" fill="#0EA8CC" opacity="0.25" />
      <rect x="55.5" y="128.2" width="11" height="1.6" rx="0.6" fill="#4E5660" opacity="0.6" />
      <circle cx="69.5" cy="129" r="1.8" fill="#0EA8CC" opacity="0.25" />
      <rect x="72.5" y="128.2" width="11" height="1.6" rx="0.6" fill="#4E5660" opacity="0.6" />
      <circle cx="86.5" cy="129" r="1.8" fill="#0EA8CC" opacity="0.25" />
      <rect x="89.5" y="128.2" width="7" height="1.6" rx="0.6" fill="#4E5660" opacity="0.6" />
      <polygon points="0,136 50,139.5 100,136 100,141 0,141" fill="#0EA8CC" />
    </svg>
  );
}
