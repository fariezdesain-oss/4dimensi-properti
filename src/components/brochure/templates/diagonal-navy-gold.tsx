import { useId } from "react";
import { CheckCheck, Globe, ImageIcon, Mail, MapPin, Phone } from "lucide-react";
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

const DEFAULT_SLOT_LABELS = [
  "Ruang Tamu",
  "Kamar Tidur",
  "Kamar Utama",
  "Kamar Mandi",
  "Ruang Keluarga",
];

function splitGoldHeadlineLines(
  tagline: string,
  title: string
): [string, string, string] {
  const cleanTitle = title.trim();
  const cleanTagline = tagline.trim();
  const titleWords = cleanTitle.split(/\s+/).filter(Boolean);

  if (cleanTagline) {
    if (titleWords.length >= 2) {
      const splitAt = Math.ceil(titleWords.length / 2);
      return [
        cleanTagline,
        titleWords.slice(0, splitAt).join(" "),
        titleWords.slice(splitAt).join(" "),
      ];
    }
    return [cleanTagline, cleanTitle, ""];
  }

  if (titleWords.length >= 3) {
    return [
      titleWords[0],
      titleWords.slice(1, -1).join(" "),
      titleWords[titleWords.length - 1],
    ];
  }
  if (titleWords.length === 2) {
    return ["HUNIAN MODERN", titleWords[0], titleWords[1]];
  }
  return ["HUNIAN", "MODERN", cleanTitle];
}

function GeometricBrandMark({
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
      baseHeight={50}
      maxWidth={136}
      maxHeight={84}
      scale={logoScale}
    />
  );
}

function ParallelogramPhoto({
  url,
  alt,
  placeholderLabel,
  mutedColor,
  width,
  height,
}: {
  url?: string;
  alt: string;
  placeholderLabel: string;
  mutedColor: string;
  width: number;
  height: number;
}) {
  return (
    <div
      className="relative shrink-0 overflow-hidden"
      style={{
        width: `${width}px`,
        height: `${height}px`,
        transform: "skewX(-18deg)",
        borderRadius: "20px",
        background: "#EEF1F5",
      }}
    >
      {url ? (
        <div
          className="absolute inset-y-0"
          style={{
            left: "-36px",
            right: "-36px",
            transform: "skewX(18deg)",
          }}
        >
          <BrochureImg
            src={url}
            alt={alt}
            className="h-full w-full object-cover"
          />
        </div>
      ) : (
        <div
          className="flex h-full w-full flex-col items-center justify-center gap-1.5 px-4 text-center"
          style={{
            transform: "skewX(18deg)",
            background: "linear-gradient(145deg, #F1F3F6 0%, #E4E8EE 100%)",
            color: mutedColor,
          }}
        >
          <ImageIcon size={20} strokeWidth={1.65} aria-hidden="true" />
          <span
            style={{
              fontSize: "10.5px",
              fontWeight: 600,
              lineHeight: 1.2,
              opacity: 0.8,
            }}
          >
            {placeholderLabel}
          </span>
        </div>
      )}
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
  const uid = useId().replace(/:/g, "");

  const goldTabClipId = `dng-gold-tab-${uid}`;
  const heroGroupClipId = `dng-hero-group-${uid}`;
  const navyPanelClipId = `dng-navy-panel-${uid}`;
  const tealCalloutClipId = `dng-teal-callout-${uid}`;
  const goldFooterClipId = `dng-gold-footer-${uid}`;

  const topPhotos = [0, 1, 2].map((idx) => data.galleryItems[idx]?.url);
  const bottomPhotos = [3, 4].map(
    (idx) => data.galleryItems[idx]?.url ?? data.galleryItems[idx - 3]?.url
  );
  const showQr = Boolean(
    config.visibility.showMapsQr && qrDataUrl && project.mapsUrl
  );
  const hasAddress = Boolean(config.visibility.showAddress && data.addressText);
  const hasContactChannel = Boolean(data.website || data.email);
  const footerColCount = 1 + (hasAddress ? 1 : 0) + (hasContactChannel ? 1 : 0);

  const [hl1, hl2, hl3] = splitGoldHeadlineLines(
    data.tagline,
    data.displayTitle
  );
  const hl1Px = fitBrochureTitleFontSize({
    text: hl1,
    maxWidthPx: 324,
    maxHeightPx: 76,
    maxFontPx: 54,
    minFontPx: 14,
    lineHeight: 1.04,
    charWidthRatio: 0.68,
  });
  const hl2Px = hl2
    ? fitBrochureTitleFontSize({
        text: hl2,
        maxWidthPx: 324,
        maxHeightPx: 76,
        maxFontPx: 50,
        minFontPx: 14,
        lineHeight: 1.02,
        charWidthRatio: 0.68,
      })
    : 28;
  const hl3Px = hl3
    ? fitBrochureTitleFontSize({
        text: hl3,
        maxWidthPx: 324,
        maxHeightPx: 92,
        maxFontPx: 74,
        minFontPx: 14,
        lineHeight: 0.96,
        charWidthRatio: 0.7,
      })
    : 34;

  const pricePx =
    data.priceText.length <= 10 ? 33 : data.priceText.length <= 15 ? 25 : 20;

  const visibleFeatures = data.features.slice(0, 6);
  const featureFontPx =
    visibleFeatures.length > 0
      ? Math.min(
          14,
          ...visibleFeatures.map((feat) =>
            fitBrochureTitleFontSize({
              text: feat,
              maxWidthPx: 296,
              maxHeightPx: 40,
              maxFontPx: 14,
              minFontPx: 10.5,
              lineHeight: 1.32,
              charWidthRatio: 0.62,
            })
          )
        )
      : 14;

  return (
    <div
      className="relative overflow-hidden select-none"
      style={{
        height: "1123px",
        width: "794px",
        background: palette.bg,
        color: palette.text,
        fontFamily: 'var(--font-montserrat), "Montserrat", sans-serif',
      }}
    >
      {/* Definisi clipPath vektor resolusi penuh untuk potongan diagonal 18 derajat */}
      <svg
        width="0"
        height="0"
        className="pointer-events-none absolute"
        aria-hidden="true"
      >
        <defs>
          <clipPath id={goldTabClipId} clipPathUnits="userSpaceOnUse">
            <path d="M 0 0 L 366 0 C 402 0 417 24 410 62 L 398 101 Q 395 108 386 108 L 0 108 Z" />
          </clipPath>
          <clipPath id={heroGroupClipId} clipPathUnits="userSpaceOnUse">
            <path d="M 0 116 L 380 116 C 407 116 418 134 410 158 L 288 532 Q 281 554 258 554 L 0 554 Z" />
          </clipPath>
          <clipPath id={navyPanelClipId} clipPathUnits="userSpaceOnUse">
            <path d="M 380 0 C 414 0 429 24 422 62 L 411 101 C 409 109 411 115 416 123 C 424 135 426 147 421 161 L 348 376 L 368 376 L 368 400 L 794 400 L 794 0 Z" />
          </clipPath>
          <clipPath id={tealCalloutClipId} clipPathUnits="userSpaceOnUse">
            <path d="M 0 910 L 278 910 Q 308 910 299 938 L 238 1123 L 0 1123 Z" />
          </clipPath>
          <clipPath id={goldFooterClipId} clipPathUnits="userSpaceOnUse">
            <path d="M 280 1030 L 794 1030 L 794 1123 L 249 1123 Z" />
          </clipPath>
        </defs>
      </svg>

      {/* 1. Tab Header Emas Kiri Atas */}
      <header
        className="absolute inset-0"
        style={{
          clipPath: `url(#${goldTabClipId})`,
          background: palette.accent,
          color: palette.onAccent,
        }}
      >
        <div
          className="flex items-center"
          style={{
            height: "108px",
            width: "396px",
            gap: "14px",
            paddingLeft: "36px",
            paddingRight: "28px",
          }}
        >
          <GeometricBrandMark
            logoUrl={config.brand.logoUrl}
            logoScale={config.brand.logoScale ?? 1}
            brandName={data.brandName}
          />
          <div className="min-w-0">
            <div
              className="truncate uppercase"
              style={{
                fontSize: "23px",
                fontWeight: 800,
                lineHeight: 1.08,
                letterSpacing: "0.01em",
                color: palette.onAccent,
              }}
            >
              {data.brandName}
            </div>
            {data.brandTagline ? (
              <div
                className="truncate"
                style={{
                  marginTop: "2px",
                  fontSize: "15px",
                  fontWeight: 400,
                  lineHeight: 1.15,
                  color: hexToRgba(palette.onAccent, 0.9),
                  fontFamily: 'var(--font-poppins), "Poppins", sans-serif',
                }}
              >
                {data.brandTagline}
              </div>
            ) : null}
          </div>
        </div>
      </header>

      {/* 2. Panel Navy Kanan Atas + Headline 3 Baris Emas */}
      <div
        className="absolute inset-0"
        style={{
          clipPath: `url(#${navyPanelClipId})`,
          background: palette.primary,
          color: palette.onPrimary,
        }}
      >
        <div
          className="absolute flex flex-col items-end text-right"
          style={{
            left: "428px",
            right: "36px",
            top: "104px",
          }}
        >
          <h1
            className="w-full uppercase"
            style={{
              color: palette.accent,
              fontWeight: 800,
              letterSpacing: "-0.01em",
            }}
          >
            <span
              className="block break-words"
              style={{ fontSize: `${hl1Px}px`, lineHeight: 1.04 }}
            >
              {hl1}
            </span>
            {hl2 ? (
              <span
                className="block break-words"
                style={{
                  marginTop: "4px",
                  fontSize: `${hl2Px}px`,
                  lineHeight: 1.02,
                }}
              >
                {hl2}
              </span>
            ) : null}
            {hl3 ? (
              <span
                className="block break-words"
                style={{
                  marginTop: "4px",
                  fontSize: `${hl3Px}px`,
                  lineHeight: 0.96,
                }}
              >
                {hl3}
              </span>
            ) : null}
          </h1>
        </div>
      </div>

      {/* 3. Hero Fasad Kiri + Pita Harga Navy Diagonal */}
      <div
        className="absolute inset-0"
        style={{
          clipPath: `url(#${heroGroupClipId})`,
          background: palette.surface,
        }}
      >
        <div
          className="absolute left-0"
          style={{ top: "116px", height: "360px", width: "424px" }}
        >
          <BrochureHeroSlot
            src={data.heroSrc}
            alt={`Foto fasad ${data.displayTitle}`}
            objectPosition={data.heroObjPos}
            project={project}
          />
        </div>

        <div
          className="absolute left-0 flex flex-col justify-center"
          style={{
            top: "476px",
            height: "78px",
            width: "312px",
            paddingLeft: "44px",
            paddingRight: "28px",
            background: palette.primary,
            color: palette.onPrimary,
          }}
        >
          {config.visibility.showPrice ? (
            <>
              <span
                className="uppercase"
                style={{
                  fontSize: "15px",
                  fontWeight: 700,
                  lineHeight: 1.05,
                  letterSpacing: "0.03em",
                  color: palette.onPrimary,
                }}
              >
                {data.priceLabel}
              </span>
              <span
                className="truncate tabular-nums"
                style={{
                  marginTop: "4px",
                  color: palette.onPrimary,
                  fontSize: `${pricePx}px`,
                  fontWeight: 800,
                  lineHeight: 1.02,
                  letterSpacing: "-0.01em",
                }}
              >
                {data.priceText}
              </span>
            </>
          ) : (
            <span
              className="uppercase"
              style={{
                fontSize: "16px",
                fontWeight: 800,
                letterSpacing: "0.08em",
                color: palette.onPrimary,
              }}
            >
              {data.ctaLabel}
            </span>
          )}
        </div>
      </div>

      {/* 4. Tiga Foto Interior Jajaran Genjang (Baris 1: y=376..554, sejajar tepi kanan) */}
      <div
        className="absolute flex"
        style={{
          left: "318px",
          top: "376px",
          height: "178px",
          gap: "6px",
        }}
        aria-label="Galeri interior utama"
      >
        {topPhotos.map((url, idx) => (
          <ParallelogramPhoto
            key={idx}
            url={url}
            alt={`Galeri ${idx + 1} ${data.displayTitle}`}
            placeholderLabel={DEFAULT_SLOT_LABELS[idx]}
            mutedColor={palette.muted}
            width={162}
            height={178}
          />
        ))}
      </div>

      {/* 5. Konten Putih Bawah: Kolom Kiri (2 Blok Copy) & Kolom Kanan (6 Spesifikasi ✓✓) */}
      <main
        className="absolute left-0 right-0 flex"
        style={{
          top: "578px",
          paddingLeft: "44px",
          paddingRight: "40px",
        }}
      >
        <div
          className="flex shrink-0 flex-col"
          style={{ width: "366px", gap: "20px", paddingRight: "16px" }}
        >
          {config.visibility.showDescription ? (
            <section>
              <h2
                className="uppercase"
                style={{
                  marginBottom: "8px",
                  fontSize: "18.5px",
                  fontWeight: 800,
                  letterSpacing: "0.07em",
                  lineHeight: 1.15,
                  color: palette.primary,
                }}
              >
                TENTANG PROPERTI
              </h2>
              <p
                className="line-clamp-[7] whitespace-pre-wrap break-words"
                style={{
                  fontSize: "11.8px",
                  fontWeight: 400,
                  lineHeight: 1.52,
                  color: "#3D4554",
                  fontFamily: 'var(--font-mono), "IBM Plex Mono", monospace',
                }}
              >
                {data.displayDescription}
              </p>
            </section>
          ) : null}

          <section>
            <h2
              className="uppercase"
              style={{
                marginBottom: "8px",
                fontSize: "18.5px",
                fontWeight: 800,
                letterSpacing: "0.07em",
                lineHeight: 1.15,
                color: palette.primary,
              }}
            >
              {data.secondaryHeading}
            </h2>
            <p
              className="line-clamp-5 whitespace-pre-wrap break-words"
              style={{
                fontSize: "11.8px",
                fontWeight: 400,
                lineHeight: 1.52,
                color: "#3D4554",
                fontFamily: 'var(--font-mono), "IBM Plex Mono", monospace',
              }}
            >
              {data.secondaryDescription}
            </p>
          </section>
        </div>

        {/* Kolom Fitur Sejajar Vertikal di Atas Foto Baris 2 */}
        <div
          className="flex min-w-0 flex-1 flex-col"
          style={{ paddingLeft: "36px", paddingTop: "10px" }}
        >
          <ul
            className="flex min-w-0 flex-col"
            style={{
              gap: "12px",
              fontFamily: 'var(--font-mono), "IBM Plex Mono", monospace',
            }}
          >
            {visibleFeatures.map((item, idx) => (
              <li
                key={`${item}-${idx}`}
                className="flex min-w-0 items-start"
                style={{
                  gap: "10px",
                  fontSize: `${featureFontPx}px`,
                  fontWeight: 400,
                  lineHeight: 1.34,
                  color: palette.text,
                }}
              >
                <CheckCheck
                  size={17}
                  strokeWidth={2.3}
                  className="mt-[2px] shrink-0"
                  style={{ color: palette.primary }}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 break-words">{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </main>

      {/* 6. Dua Foto Interior Jajaran Genjang (Baris 2: y=810..987, sejajar persis dengan Foto 2 & 3) */}
      <div
        className="absolute flex"
        style={{
          left: "486px",
          top: "810px",
          height: "177px",
          gap: "6px",
        }}
        aria-label="Galeri interior tambahan"
      >
        {bottomPhotos.map((url, idx) => (
          <ParallelogramPhoto
            key={idx}
            url={url}
            alt={`Galeri ${idx + 4} ${data.displayTitle}`}
            placeholderLabel={DEFAULT_SLOT_LABELS[idx + 3]}
            mutedColor={palette.muted}
            width={162}
            height={177}
          />
        ))}
      </div>

      {/* 7. Blok Callout Teal Kiri Bawah */}
      <div
        className="absolute inset-0"
        style={{
          clipPath: `url(#${tealCalloutClipId})`,
          background: palette.secondary,
          color: "#FFFFFF",
        }}
      >
        <div
          className="absolute bottom-0 left-0 flex items-center"
          style={{
            height: "213px",
            width: "282px",
            paddingLeft: "44px",
            paddingRight: "28px",
          }}
        >
          <div
            className="line-clamp-4 uppercase text-white"
            style={{
              fontSize: data.calloutText.length <= 28 ? "28px" : "24.5px",
              fontWeight: 500,
              lineHeight: 1.24,
              letterSpacing: "0.02em",
              fontFamily: 'var(--font-poppins), "Poppins", sans-serif',
            }}
          >
            {data.calloutText}
          </div>
        </div>
      </div>

      {/* 8. Pita Footer Emas Kanan Bawah (y=1030..1123, 3 kolom seimbang) */}
      <footer
        className="absolute inset-0"
        style={{
          clipPath: `url(#${goldFooterClipId})`,
          background: palette.accent,
          color: palette.onAccent,
          fontFamily: 'var(--font-poppins), "Poppins", sans-serif',
        }}
      >
        <div
          className="absolute bottom-0 right-0 flex items-center"
          style={{
            left: "272px",
            height: "93px",
            gap: showQr ? "10px" : "14px",
            paddingLeft: "18px",
            paddingRight: showQr ? "14px" : "22px",
          }}
        >
          <div
            className="grid min-w-0 flex-1 items-center"
            style={{
              gap: "12px",
              gridTemplateColumns: `repeat(${footerColCount}, minmax(0, 1fr))`,
            }}
          >
            {hasAddress ? (
              <div className="flex min-w-0 items-center" style={{ gap: "8px" }}>
                <span
                  className="flex shrink-0 items-center justify-center rounded-full"
                  style={{
                    height: "30px",
                    width: "30px",
                    background: palette.primary,
                    color: palette.accent,
                  }}
                  aria-hidden="true"
                >
                  <MapPin size={14} strokeWidth={2.2} />
                </span>
                <span
                  className="line-clamp-2"
                  style={{
                    fontSize: "10.5px",
                    fontWeight: 400,
                    lineHeight: 1.32,
                  }}
                >
                  {data.addressText}
                </span>
              </div>
            ) : null}

            <div className="flex min-w-0 items-center" style={{ gap: "8px" }}>
              <span
                className="flex shrink-0 items-center justify-center rounded-full"
                style={{
                  height: "30px",
                  width: "30px",
                  background: palette.primary,
                  color: palette.accent,
                }}
                aria-hidden="true"
              >
                <Phone size={13} strokeWidth={2.2} />
              </span>
              <div
                className="flex min-w-0 flex-col"
                style={{
                  fontSize: "10.5px",
                  fontWeight: 500,
                  lineHeight: 1.35,
                }}
              >
                <BrochurePhoneLink
                  phone={data.phonePrimary}
                  waHref={data.waHref}
                  color={palette.onAccent}
                  className="truncate"
                />
                {data.phoneSecondary ? (
                  <span className="truncate font-normal">
                    {data.phoneSecondary}
                  </span>
                ) : null}
              </div>
            </div>

            {hasContactChannel ? (
              <div className="flex min-w-0 items-center" style={{ gap: "8px" }}>
                <span
                  className="flex shrink-0 items-center justify-center rounded-full"
                  style={{
                    height: "30px",
                    width: "30px",
                    background: palette.primary,
                    color: palette.accent,
                  }}
                  aria-hidden="true"
                >
                  {data.website ? (
                    <Globe size={13} strokeWidth={2.2} />
                  ) : (
                    <Mail size={13} strokeWidth={2.2} />
                  )}
                </span>
                <div
                  className="flex min-w-0 flex-col"
                  style={{
                    fontSize: "10.5px",
                    fontWeight: 400,
                    lineHeight: 1.35,
                  }}
                >
                  {data.website ? (
                    <span className="truncate">{data.website}</span>
                  ) : null}
                  {data.email ? (
                    <span className="truncate">{data.email}</span>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>

          {showQr ? (
            <BrochureQrBadge
              qrDataUrl={qrDataUrl}
              mapsUrl={project.mapsUrl}
              projectName={data.displayTitle}
              size={52}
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
      <rect width="100" height="141" fill="#FFFFFF" />

      {/* Header emas kiri atas */}
      <path
        d="M 0 0 L 46 0 C 50 0 53 3 52 7 C 52 10 50 13 47 13 L 0 13 Z"
        fill="#F6CC4C"
      />
      <rect x="6" y="4.5" width="24" height="3.2" rx="1" fill="#232B3E" />

      {/* Panel navy kanan atas + 3 baris headline emas + notch gelap di belakang galeri */}
      <path
        d="M 48 0 C 52 0 54 3 53 7 L 52 13 C 53 15 54 17 53 19 L 44 47 L 46 47 L 46 50 L 100 50 L 100 0 Z"
        fill="#232B3E"
      />
      <rect x="62" y="10" width="32" height="4.5" rx="1" fill="#F6CC4C" />
      <rect x="57" y="17" width="37" height="5" rx="1" fill="#F6CC4C" />
      <rect x="66" y="24" width="28" height="6" rx="1" fill="#F6CC4C" />

      {/* Hero kiri + bar harga navy berteks putih */}
      <path
        d="M 0 14 L 48 14 C 51 14 52 16 51 19 L 36 69 L 0 69 Z"
        fill="#CBD5E1"
      />
      <path d="M 0 59 L 39 59 L 36 69 L 0 69 Z" fill="#232B3E" />
      <rect x="6" y="62.5" width="18" height="3" rx="0.8" fill="#FFFFFF" />

      {/* 3 foto jajaran genjang rata tepi kanan */}
      <g transform="translate(40, 47) skewX(-18)">
        <rect
          x="0"
          y="0"
          width="20.5"
          height="22"
          rx="2.5"
          fill="#94A3B8"
          stroke="#FFFFFF"
          strokeWidth="1"
        />
        <rect
          x="21.2"
          y="0"
          width="20.5"
          height="22"
          rx="2.5"
          fill="#CBD5E1"
          stroke="#FFFFFF"
          strokeWidth="1"
        />
        <rect
          x="42.4"
          y="0"
          width="20.5"
          height="22"
          rx="2.5"
          fill="#94A3B8"
          stroke="#FFFFFF"
          strokeWidth="1"
        />
      </g>

      {/* Kolom kiri copy & kolom kanan spesifikasi */}
      <rect x="6" y="75" width="26" height="3" rx="0.8" fill="#232B3E" />
      <rect x="6" y="80" width="36" height="2" rx="0.6" fill="#CBD5E1" />
      <rect x="6" y="84" width="33" height="2" rx="0.6" fill="#CBD5E1" />
      <rect x="6" y="88" width="35" height="2" rx="0.6" fill="#CBD5E1" />

      <rect x="6" y="95" width="28" height="3" rx="0.8" fill="#232B3E" />
      <rect x="6" y="100" width="34" height="2" rx="0.6" fill="#CBD5E1" />
      <rect x="6" y="104" width="30" height="2" rx="0.6" fill="#CBD5E1" />

      <rect x="61" y="75" width="24" height="2.2" rx="0.6" fill="#94A3B8" />
      <rect x="61" y="80" width="22" height="2.2" rx="0.6" fill="#94A3B8" />
      <rect x="61" y="85" width="26" height="2.2" rx="0.6" fill="#94A3B8" />
      <rect x="61" y="90" width="21" height="2.2" rx="0.6" fill="#94A3B8" />

      {/* 2 foto jajaran genjang kanan bawah (sejajar kolom 2 & 3 baris atas) */}
      <g transform="translate(61.2, 102) skewX(-18)">
        <rect
          x="0"
          y="0"
          width="20.5"
          height="22"
          rx="2.5"
          fill="#CBD5E1"
          stroke="#FFFFFF"
          strokeWidth="1"
        />
        <rect
          x="21.2"
          y="0"
          width="20.5"
          height="22"
          rx="2.5"
          fill="#94A3B8"
          stroke="#FFFFFF"
          strokeWidth="1"
        />
      </g>

      {/* Callout teal kiri bawah */}
      <path
        d="M 0 114 L 35 114 Q 38 114 37 118 L 30 141 L 0 141 Z"
        fill="#1C99A0"
      />
      <rect x="6" y="122" width="21" height="2.6" rx="0.6" fill="#FFFFFF" />
      <rect x="6" y="127" width="17" height="2.6" rx="0.6" fill="#FFFFFF" />

      {/* Footer emas kanan bawah */}
      <path d="M 35 129.5 L 100 129.5 L 100 141 L 31.5 141 Z" fill="#F6CC4C" />
      <circle cx="43" cy="135.2" r="1.9" fill="#232B3E" />
      <circle cx="62" cy="135.2" r="1.9" fill="#232B3E" />
      <circle cx="81" cy="135.2" r="1.9" fill="#232B3E" />
    </svg>
  );
}
