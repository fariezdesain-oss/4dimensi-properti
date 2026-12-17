import { Home } from "lucide-react";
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

function splitHeadlineWeights(
  tagline: string,
  title: string
): { topLine: string; bottomLine: string } {
  const cleanTitle = title.trim();
  const cleanTagline = tagline.trim();
  if (cleanTagline) {
    return {
      topLine: cleanTagline,
      bottomLine: cleanTitle,
    };
  }
  const words = cleanTitle.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    const splitAt = Math.ceil(words.length / 2);
    return {
      topLine: words.slice(0, splitAt).join(" "),
      bottomLine: words.slice(splitAt).join(" "),
    };
  }
  return {
    topLine: "HUNIAN MODERN",
    bottomLine: cleanTitle,
  };
}

function getTopLineSize(text: string): string {
  const len = text.length;
  if (len <= 14) return "text-[34px]";
  if (len <= 20) return "text-[28px]";
  return "text-[23px]";
}

function getBottomLineSize(text: string): string {
  const len = text.length;
  if (len <= 11) return "text-[46px]";
  if (len <= 17) return "text-[37px]";
  return "text-[30px]";
}

function getPriceSize(text: string): string {
  const len = text.length;
  if (len <= 10) return "text-[34px]";
  if (len <= 14) return "text-[26px]";
  return "text-[22px]";
}

function ArchitecturalBrandIcon({
  logoUrl,
  logoScale,
  brandName,
  color,
}: {
  logoUrl: string | null;
  logoScale: number;
  brandName: string;
  color: string;
}) {
  if (logoUrl) {
    return (
      <BrochureLogoImg
        src={logoUrl}
        alt={`Logo ${brandName}`}
        baseHeight={44}
        maxWidth={120}
        maxHeight={68}
        scale={logoScale}
      />
    );
  }
  return (
    <svg
      viewBox="0 0 48 48"
      width={44}
      height={44}
      className="h-[44px] w-[44px] shrink-0"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M8 38V21L16 14V38M16 38V11L25 6L34 11V38M34 38V19L41 24V38M4 38H44"
        stroke={color}
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        x="21"
        y="25"
        width="8"
        height="13"
        stroke={color}
        strokeWidth="2"
      />
      <line x1="25" y1="6" x2="25" y2="2" stroke={color} strokeWidth="2.2" />
    </svg>
  );
}

function SkewedGalleryTile({
  url,
  alt,
  borderColor,
  surfaceColor,
  mutedColor,
  className,
}: {
  url: string | undefined;
  alt: string;
  borderColor: string;
  surfaceColor: string;
  mutedColor: string;
  className: string;
}) {
  return (
    <div
      className={`overflow-hidden rounded-[15px] ${className}`}
      style={{
        background: surfaceColor,
        border: `3.5px solid ${borderColor}`,
        transform: "skewX(4.5deg)",
      }}
    >
      <div
        className="h-full w-full"
        style={{ transform: "skewX(-4.5deg) scale(1.13)" }}
      >
        {url ? (
          <BrochureImg
            src={url}
            alt={alt}
            className="h-full w-full object-cover"
          />
        ) : (
          <div
            className="flex h-full w-full flex-col items-center justify-center gap-1.5"
            style={{ color: mutedColor }}
          >
            <Home size={24} strokeWidth={1.75} aria-hidden="true" />
            <span className="text-[10px] font-semibold uppercase tracking-wider">
              Foto Interior
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export function Template(props: BrochureTemplateProps) {
  const { project, brochure, palette, qrDataUrl } = props;
  const data = resolveBrochureData(project, brochure);
  const { config } = brochure;

  const features = data.features.slice(0, 5);
  const hasQr = Boolean(qrDataUrl && project.mapsUrl);
  const headline = splitHeadlineWeights(data.tagline, data.displayTitle);
  const brandWords = data.brandName.trim().split(/\s+/).filter(Boolean);
  const brandTop = brandWords.length > 1 ? brandWords[0] : data.brandName;
  const brandBottom =
    brandWords.length > 1 ? brandWords.slice(1).join(" ") : data.brandTagline;

  return (
    <div
      className="relative h-[1123px] w-[794px] overflow-hidden select-none"
      style={{
        background: palette.bg,
        color: palette.text,
        fontFamily: 'var(--font-montserrat), "Montserrat", sans-serif',
      }}
    >
      {/* Lapisan latar bawah pale mint dengan belahan garis putih miring 4.5 derajat */}
      <svg
        viewBox="0 0 794 1123"
        width={794}
        height={1123}
        className="pointer-events-none absolute inset-0 z-0 h-full w-full"
        aria-hidden="true"
      >
        <rect width="794" height="1123" fill={palette.bg} />
        {/* Blok mint kanan mulai di belakang galeri kedua */}
        <path
          d="M 456 792 Q 456 772 476 772 L 794 772 L 794 1123 L 484 1123 Z"
          fill={palette.surface}
        />
        {/* Blok mint kiri mulai di bawah kartu fitur sampai dasar */}
        <polygon points="0,868 400,868 420,1123 0,1123" fill={palette.surface} />
      </svg>

      {/* Area Hero Atas (~55.7% / 626px, potongan horizontal tegas) */}
      <div className="relative z-10 h-[626px] w-full overflow-hidden">
        <BrochureHeroSlot
          src={data.heroSrc}
          alt={`Foto fasad ${data.displayTitle}`}
          objectPosition={data.heroObjPos}
          project={project}
          className="h-full w-full object-cover"
        />

        {/* Panel frost lembut di tepi bawah hero agar transisi menyatu ke latar */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[82px]"
          style={{
            background:
              "linear-gradient(180deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.34) 55%, rgba(255,255,255,0.72) 100%)",
          }}
        />
        <div
          className="pointer-events-none absolute left-0 top-[518px] h-[108px] w-[472px]"
          style={{
            background:
              "linear-gradient(90deg, rgba(255,255,255,0.36) 0%, rgba(255,255,255,0.18) 68%, rgba(255,255,255,0) 100%)",
          }}
        />

        {/* Bentuk kaca cyan transparan dekoratif di sudut kiri atas (tanpa kotak teks) */}
        <svg
          viewBox="0 0 264 244"
          width={264}
          height={244}
          className="pointer-events-none absolute left-0 top-0"
          aria-hidden="true"
        >
          <defs>
            <linearGradient
              id="tealGlassCornerOverlay"
              x1="0%"
              y1="0%"
              x2="100%"
              y2="100%"
            >
              <stop
                offset="0%"
                stopColor={palette.accent}
                stopOpacity="0.72"
              />
              <stop
                offset="100%"
                stopColor={palette.accent}
                stopOpacity="0.44"
              />
            </linearGradient>
          </defs>
          <path
            d="M 0 0 L 234 0 L 251 214 Q 253 236 231 236 L 0 236 Z"
            fill="url(#tealGlassCornerOverlay)"
          />
        </svg>

        {/* Tab Logo Kanan Atas menempel ke tepi atas & kanan */}
        <div className="absolute right-0 top-0 h-[142px] w-[258px]">
          <svg
            viewBox="0 0 258 142"
            width={258}
            height={142}
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            <path
              d="M 2 0 L 258 0 L 258 142 L 32 142 Q 14 142 12 124 Z"
              fill={hexToRgba(palette.primary, 0.45)}
            />
            <path
              d="M 2 0 L 258 0 L 258 142 L 32 142 Q 14 142 12 124 Z"
              fill="rgba(16, 22, 30, 0.62)"
            />
          </svg>
          <div className="relative z-10 flex h-full items-center gap-3 pl-[34px] pr-[24px] pt-[20px]">
            <ArchitecturalBrandIcon
              logoUrl={config.brand.logoUrl}
              logoScale={config.brand.logoScale ?? 1}
              brandName={data.brandName}
              color="#FFFFFF"
            />
            <div className="min-w-0 leading-[1.05] text-white">
              <div className="truncate text-[17px] font-extrabold uppercase tracking-[0.04em]">
                {brandTop}
              </div>
              {brandBottom ? (
                <div className="mt-0.5 truncate text-[16px] font-extrabold uppercase tracking-[0.04em] text-white/95">
                  {brandBottom}
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {/* Pita Horizontal Slate-Navy Transparan + Judul 2 Bobot + Kotak Harga Miring */}
        <div
          className="absolute inset-x-0 top-[378px] flex h-[140px] items-center justify-between gap-4 pl-[68px] pr-[58px]"
          style={{
            background: `linear-gradient(90deg, ${hexToRgba(
              palette.primary,
              0.56
            )} 0%, ${hexToRgba(palette.secondary, 0.72)} 55%, ${hexToRgba(
              palette.secondary,
              0.52
            )} 100%)`,
          }}
        >
          <div className="min-w-0 max-w-[358px] flex-1 text-white">
            <div
              className={`${getTopLineSize(
                headline.topLine
              )} truncate font-light uppercase leading-[1.04] tracking-[0.02em] text-white/95`}
            >
              {headline.topLine}
            </div>
            <h1
              className={`${getBottomLineSize(
                headline.bottomLine
              )} mt-0.5 line-clamp-1 font-black uppercase leading-[0.95] tracking-[-0.01em] text-white`}
            >
              {headline.bottomLine}
            </h1>
          </div>

          {config.visibility.showPrice ? (
            <div
              className="relative shrink-0 rounded-[14px] px-[22px] py-[13px]"
              style={{
                background: hexToRgba(palette.accent, 0.95),
                color: palette.onAccent,
                transform: "skewX(4.5deg)",
                minWidth: "252px",
                maxWidth: "306px",
              }}
            >
              <div style={{ transform: "skewX(-4.5deg)" }}>
                <div className="text-[15.5px] font-light uppercase leading-none tracking-[0.06em] text-white/95">
                  {data.priceLabel}
                </div>
                <div
                  className={`${getPriceSize(
                    data.priceText
                  )} mt-1 whitespace-nowrap font-black leading-[1.04] tracking-tight tabular-nums text-white`}
                >
                  {data.priceText}
                </div>
                <svg
                  viewBox="0 0 216 12"
                  width={216}
                  height={10}
                  className="mt-0.5 h-[10px] w-full"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path
                    d="M 4 10 Q 108 1 212 9"
                    fill="none"
                    stroke={palette.primary}
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Tengah: Kartu Fitur Unggulan Kiri (skewX 4.5deg) + 2 Foto Galeri Bertingkat Kanan */}
      <div className="relative z-20 -mt-[82px] flex items-start justify-between px-[54px]">
        {/* Kartu Fitur Unggulan Gradien Aqua -> Biru */}
        <div
          className="w-[348px] shrink-0 rounded-[20px] px-[28px] pb-[24px] pt-[24px]"
          style={{
            background: `linear-gradient(175deg, ${palette.accent} 0%, ${palette.secondary} 100%)`,
            color: palette.onPrimary,
            transform: "skewX(4.5deg)",
            minHeight: "296px",
          }}
        >
          <div style={{ transform: "skewX(-4.5deg)" }}>
            <div className="mb-[20px] flex items-center gap-2.5">
              <svg
                viewBox="0 0 11 13"
                width={11}
                height={13}
                className="h-[13px] w-[11px] shrink-0"
                aria-hidden="true"
              >
                <polygon points="0,1 11,6.5 0,12" fill={palette.onPrimary} />
              </svg>
              <h2 className="text-[20px] font-extrabold uppercase tracking-[0.02em]">
                FITUR UNGGULAN
              </h2>
            </div>

            <ul className="flex flex-col gap-[14px] pl-[18px]">
              {features.map((item, idx) => (
                <li
                  key={`${item}-${idx}`}
                  className="flex items-center gap-3 text-[13.5px] font-semibold leading-[1.2]"
                >
                  <svg
                    viewBox="0 0 18 18"
                    width={17}
                    height={17}
                    className="h-[17px] w-[17px] shrink-0"
                    aria-hidden="true"
                  >
                    <rect
                      x="1"
                      y="2.5"
                      width="13.5"
                      height="13.5"
                      rx="2.5"
                      fill="#FFFFFF"
                    />
                    <path
                      d="M 4 9.5 L 7.6 13.4 L 16.5 2.4"
                      fill="none"
                      stroke={palette.primary}
                      strokeWidth="2.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span className="line-clamp-1">{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* 2 Foto Galeri Bertingkat Miring 4.5deg */}
        <div className="relative mt-[18px] h-[278px] w-[312px] shrink-0">
          <SkewedGalleryTile
            url={data.galleryItems[0]?.url}
            alt={`Galeri 1 ${data.displayTitle}`}
            borderColor={palette.secondary}
            surfaceColor={palette.surface}
            mutedColor={palette.muted}
            className="absolute left-0 top-0 z-10 h-[160px] w-[192px]"
          />
          <SkewedGalleryTile
            url={data.galleryItems[1]?.url}
            alt={`Galeri 2 ${data.displayTitle}`}
            borderColor={palette.secondary}
            surfaceColor={palette.surface}
            mutedColor={palette.muted}
            className="absolute bottom-0 right-[6px] z-20 h-[162px] w-[194px]"
          />
        </div>
      </div>

      {/* Pill Aqua Lembut Tengah Bawah untuk Callout + Deskripsi */}
      <div className="relative z-20 mt-[40px] px-[76px]">
        {config.visibility.showDescription ? (
          <div
            className="rounded-[20px] px-10 py-[18px] text-center"
            style={{
              background: palette.border,
              transform: "skewX(4.5deg)",
            }}
          >
            <div style={{ transform: "skewX(-4.5deg)" }}>
              <h3
                className="line-clamp-1 text-[21.5px] font-extrabold uppercase leading-tight tracking-[0.02em]"
                style={{ color: palette.primary }}
              >
                {data.calloutText}
              </h3>
              <p
                className="mt-1 line-clamp-2 whitespace-pre-wrap break-words text-[11.5px] font-medium leading-[1.36]"
                style={{ color: palette.muted }}
              >
                {data.displayDescription}
              </p>
            </div>
          </div>
        ) : (
          <div className="h-[88px]" />
        )}
      </div>

      {/* Footer Tab Putih Murni Terpisah Kiri & Kanan */}
      <div className="relative z-30">
        {/* Tab Lokasi Putih Kiri */}
        {config.visibility.showAddress ? (
          <div
            className="absolute left-[-18px] top-[34px] flex h-[78px] w-[352px] items-center rounded-r-[18px] bg-white"
            style={{
              transform: "skewX(4.5deg)",
            }}
          >
            <div
              className="flex h-full w-full items-center gap-3.5 pl-[66px] pr-[24px]"
              style={{ transform: "skewX(-4.5deg)" }}
            >
              <svg
                viewBox="0 0 26 34"
                width={25}
                height={33}
                className="h-[33px] w-[25px] shrink-0"
                aria-hidden="true"
              >
                <path
                  d="M13 0C5.82 0 0 5.82 0 13c0 9.1 13 21 13 21s13-11.9 13-21C26 5.82 20.18 0 13 0z"
                  fill={palette.accent}
                />
                <circle cx="13" cy="12.5" r="4.8" fill="#FFFFFF" />
              </svg>
              <span
                className="line-clamp-2 text-[13.5px] font-extrabold uppercase leading-[1.2] tracking-[0.02em]"
                style={{ color: palette.secondary }}
              >
                {data.addressText}
              </span>
            </div>
          </div>
        ) : null}

        {/* Tab Kontak Putih Kanan (+ Opsional QR Maps) */}
        <div
          className="absolute right-[-18px] top-[34px] flex h-[78px] min-w-[358px] max-w-[420px] items-center justify-end rounded-l-[18px] bg-white"
          style={{
            transform: "skewX(4.5deg)",
          }}
        >
          <div
            className="flex h-full w-full items-center justify-end gap-3.5 pl-[28px] pr-[66px]"
            style={{ transform: "skewX(-4.5deg)" }}
          >
            <div className="text-right">
              {data.website ? (
                <div
                  className="text-[15px] font-medium uppercase leading-tight tracking-[0.04em]"
                  style={{ color: palette.secondary }}
                >
                  {data.website}
                </div>
              ) : null}
              <div className="mt-0.5 flex items-center justify-end gap-1.5">
                <span
                  className="text-[18px] font-black leading-none"
                  style={{ color: palette.primary }}
                  aria-hidden="true"
                >
                  +
                </span>
                <BrochurePhoneLink
                  phone={data.phonePrimary}
                  waHref={data.waHref}
                  color={palette.accent}
                  className="text-[19px] font-bold tracking-[0.03em] tabular-nums"
                />
              </div>
            </div>

            {hasQr ? (
              <BrochureQrBadge
                qrDataUrl={qrDataUrl}
                mapsUrl={project.mapsUrl}
                projectName={project.name}
                size={52}
              />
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
      {/* Base putih & belahan mint miring 4.5deg */}
      <rect width="100" height="141" fill="#FFFFFF" />
      <path d="M57 96 Q57 93 60 93 H100 V141 H61 Z" fill="#DFF5F4" />
      <polygon points="0,108 50,108 53,141 0,141" fill="#DFF5F4" />

      {/* Hero atas potongan lurus */}
      <rect x="0" y="0" width="100" height="78" fill="#355066" />
      <rect x="0" y="65" width="58" height="13" fill="#FFFFFF" fillOpacity="0.45" />

      {/* Sudut cyan kiri atas dekoratif */}
      <path d="M0 0 H29 L31 28 Q31 30 29 30 H0 Z" fill="#42C5B8" fillOpacity="0.6" />

      {/* Tab brand kanan atas flush sudut */}
      <path d="M67 0 H100 V18 H70 Q68 18 68 15 Z" fill="#18222C" fillOpacity="0.82" />
      <rect x="74" y="6" width="20" height="2.4" rx="1" fill="#FFFFFF" />
      <rect x="74" y="10" width="16" height="2" rx="1" fill="#FFFFFF" fillOpacity="0.85" />

      {/* Pita horizontal tengah + judul 2 bobot + kotak harga skew */}
      <rect x="0" y="48" width="100" height="17" fill="#1E7BB0" fillOpacity="0.72" />
      <rect x="9" y="51.5" width="32" height="2.5" rx="1" fill="#FFFFFF" fillOpacity="0.88" />
      <rect x="9" y="56" width="38" height="4.2" rx="1" fill="#FFFFFF" />

      <g transform="translate(55 49.5) skewX(4.5)">
        <rect width="36" height="14" rx="2.5" fill="#42C5B8" />
        <rect x="4" y="3" width="16" height="1.6" rx="0.8" fill="#FFFFFF" fillOpacity="0.9" />
        <rect x="4" y="6.5" width="26" height="3.2" rx="1" fill="#FFFFFF" />
        <path
          d="M4 11.5 Q18 9.8 32 11.5"
          stroke="#1A4A8A"
          strokeWidth="1.2"
          fill="none"
          strokeLinecap="round"
        />
      </g>

      {/* Kartu fitur kiri */}
      <defs>
        <linearGradient id="tgMiniV2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#42C5B8" />
          <stop offset="100%" stopColor="#1E7BB0" />
        </linearGradient>
      </defs>
      <g transform="translate(7 69) skewX(4.5)">
        <rect width="43" height="37" rx="3.5" fill="url(#tgMiniV2)" />
        <rect x="5" y="5" width="24" height="2.6" rx="1" fill="#FFFFFF" />
        <rect x="7" y="12" width="3" height="3" rx="0.6" fill="#FFFFFF" />
        <rect x="12" y="12.5" width="21" height="1.8" rx="0.8" fill="#FFFFFF" />
        <rect x="7" y="17.5" width="3" height="3" rx="0.6" fill="#FFFFFF" />
        <rect x="12" y="18" width="19" height="1.8" rx="0.8" fill="#FFFFFF" />
        <rect x="7" y="23" width="3" height="3" rx="0.6" fill="#FFFFFF" />
        <rect x="12" y="23.5" width="22" height="1.8" rx="0.8" fill="#FFFFFF" />
        <rect x="7" y="28.5" width="3" height="3" rx="0.6" fill="#FFFFFF" />
        <rect x="12" y="29" width="17" height="1.8" rx="0.8" fill="#FFFFFF" />
      </g>

      {/* 2 foto galeri miring */}
      <g transform="translate(54 71) skewX(4.5)">
        <rect width="23" height="19" rx="2.5" fill="#D5ECEB" stroke="#1E7BB0" strokeWidth="1.3" />
      </g>
      <g transform="translate(68 85) skewX(4.5)">
        <rect width="23" height="19" rx="2.5" fill="#C4E3E4" stroke="#1E7BB0" strokeWidth="1.3" />
      </g>

      {/* Pill aqua tengah */}
      <g transform="translate(14 111) skewX(4.5)">
        <rect width="72" height="11.5" rx="3" fill="#CBECEC" />
        <rect x="16" y="2.8" width="40" height="2.4" rx="1" fill="#1A4A8A" />
        <rect x="12" y="6.8" width="48" height="1.6" rx="0.8" fill="#1F5B7A" fillOpacity="0.65" />
      </g>

      {/* Footer split putih murni */}
      <g transform="translate(-2 126) skewX(4.5)">
        <rect width="46" height="10" rx="2.5" fill="#FFFFFF" />
        <circle cx="9" cy="5" r="2" fill="#42C5B8" />
        <rect x="13" y="3.5" width="24" height="1.8" rx="0.8" fill="#1E7BB0" />
      </g>
      <g transform="translate(54 126) skewX(4.5)">
        <rect width="48" height="10" rx="2.5" fill="#FFFFFF" />
        <rect x="8" y="3" width="28" height="1.6" rx="0.8" fill="#1E7BB0" />
        <rect x="12" y="6" width="24" height="2" rx="0.8" fill="#42C5B8" />
      </g>
    </svg>
  );
}
