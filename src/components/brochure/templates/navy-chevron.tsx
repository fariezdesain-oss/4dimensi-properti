import { Globe, Mail, MapPin, Phone, ShieldCheck, Wallet } from "lucide-react";
import {
  BrochureHeroSlot,
  BrochureLogoImg,
  BrochurePhoneLink,
  BrochureQrBadge,
  fitBrochureTitleFontSize,
  hexToRgba,
  resolveBrochureData,
  resolveBrochureLogoUrl,
  type BrochureTemplateProps,
} from "@/components/brochure/templates/shared";

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.trim().replace("#", "");
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  return [0, 75, 150];
}

function mixHex(hexA: string, hexB: string, ratioB: number): string {
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  const r = Math.round(r1 + (r2 - r1) * ratioB);
  const g = Math.round(g1 + (g2 - g1) * ratioB);
  const b = Math.round(b1 + (b2 - b1) * ratioB);
  const toHex = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function splitDwicolorTitle(title: string): {
  lead: string;
  accentWord: string;
} {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return {
      lead: words.slice(0, -1).join(" "),
      accentWord: words[words.length - 1],
    };
  }
  return {
    lead: title.trim(),
    accentWord: "",
  };
}

function StackedPentagonLogo({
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
  const words = brandName.trim().split(/\s+/).filter(Boolean);
  const topWord = words.length > 1 ? words[0] : brandName;
  const bottomWord = words.length > 1 ? words.slice(1).join(" ") : "";

  return (
    <div className="flex flex-col items-center text-center" style={{ color }}>
      <BrochureLogoImg
        src={resolveBrochureLogoUrl(logoUrl)}
        alt={`Logo ${brandName}`}
        baseHeight={40}
        maxWidth={116}
        maxHeight={76}
        scale={logoScale}
      />
      <div className="mt-2 max-w-[146px] text-[16px] font-extrabold uppercase leading-[1.12] tracking-[0.04em]">
        <div className="truncate">{topWord}</div>
        {bottomWord ? <div className="truncate">{bottomWord}</div> : null}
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
  const benefitIcons = [MapPin, Wallet, ShieldCheck];
  const hasQr = Boolean(config.visibility.showMapsQr && qrDataUrl && project.mapsUrl);
  const hasAddress = Boolean(config.visibility.showAddress && data.addressText);
  const hasContactChannel = Boolean(data.website || data.email);
  const hasBothChannels = Boolean(data.website && data.email);
  const channelBadgeSize = hasBothChannels ? "h-[18px] w-[18px]" : "h-[22px] w-[22px]";
  const channelIconSize = hasBothChannels ? 10.5 : 12;
  const channelTextSize = hasBothChannels ? "text-[10px]" : "text-[11px]";
  const dwicolorTitle = splitDwicolorTitle(data.displayTitle);
  const titleFontPx = fitBrochureTitleFontSize({
    text: data.displayTitle,
    maxWidthPx: 368,
    maxHeightPx: 76,
    maxFontPx: 44,
    minFontPx: 14,
    lineHeight: 1.05,
    charWidthRatio: 0.7,
  });

  const yellowBright = mixHex(palette.accent, "#FFF033", 0.55);
  const yellowWarm = mixHex(palette.accent, "#F59E00", 0.35);
  const blueBright = mixHex(palette.primary, "#1474C8", 0.32);
  const blueDeep = palette.secondary;
  const footerSlate = mixHex(palette.primary, "#CFD7E2", 0.72);
  const footerSky = mixHex(palette.primary, "#E6EEF7", 0.82);
  const footerCream = mixHex(palette.accent, "#FFF7D6", 0.68);

  return (
    <div
      className="relative h-[1123px] w-[794px] overflow-hidden select-none"
      style={{
        background: palette.bg,
        color: palette.text,
        fontFamily: 'var(--font-montserrat), "Montserrat", sans-serif',
      }}
    >
      {/* Hero (~46.7% / 524px) + sudut geometris 45 derajat + berlian promo kanan bawah */}
      <div className="relative h-[524px] w-full">
        <div className="relative h-full w-full overflow-hidden">
          <BrochureHeroSlot
            src={data.heroSrc}
            alt={`Foto utama ${data.displayTitle}`}
            objectPosition={data.heroObjPos}
            project={project}
            className="h-full w-full object-cover"
          />

          {/* Bingkai sudut kiri atas: segitiga navy terang, celah putih, segitiga navy gelap, chevron > gradien kuning */}
          <svg
            viewBox="0 0 320 440"
            width={320}
            height={440}
            className="pointer-events-none absolute left-0 top-0 h-[440px] w-[320px]"
            aria-hidden="true"
            style={{
              filter: `drop-shadow(3px 5px 10px ${hexToRgba(blueDeep, 0.24)})`,
            }}
          >
            <defs>
              <linearGradient id="ncTopNavyGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={blueBright} />
                <stop offset="100%" stopColor={palette.primary} />
              </linearGradient>
              <linearGradient id="ncLeftYellowGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={yellowBright} />
                <stop offset="100%" stopColor={yellowWarm} />
              </linearGradient>
            </defs>
            <polygon points="0,0 300,0 0,300" fill="url(#ncTopNavyGrad)" />
            <polygon points="0,166 116,282 0,398" fill={palette.bg} />
            <polygon points="0,166 96,262 0,358" fill={blueDeep} />
            <polygon
              points="0,134 148,282 0,430 0,396 114,282 0,168"
              fill="url(#ncLeftYellowGrad)"
            />
          </svg>

          {/* Logo vertikal terpusat di dalam segitiga biru kiri atas */}
          <div className="absolute left-[26px] top-[28px] z-20 w-[148px]">
            <StackedPentagonLogo
              logoUrl={config.brand.logoUrl}
              logoScale={config.brand.logoScale ?? 1}
              brandName={data.brandName}
              color={palette.onPrimary}
            />
          </div>
        </div>

        {/* Badge berlian 45 derajat gradien biru royal ke midnight navy */}
        <div
          className="absolute left-[548px] top-[412px] z-30 flex h-[156px] w-[156px] rotate-45 items-center justify-center"
          style={{
            background: `linear-gradient(135deg, ${blueBright} 0%, ${palette.primary} 45%, ${blueDeep} 100%)`,
            boxShadow: `0 14px 28px ${hexToRgba(blueDeep, 0.34)}`,
            color: palette.onPrimary,
          }}
        >
          <div className="-rotate-45 px-2 text-center">
            <div className="max-w-[126px] text-[20px] font-black italic uppercase leading-[1.06] tracking-[0.02em]">
              {data.promoBadge}
            </div>
          </div>
        </div>
      </div>

      {/* Lapisan geometris bawah: poligon navy gradien + V-notch 2-nada + chevron < gradien + footer 3-nada */}
      <svg
        viewBox="0 0 794 563"
        width={794}
        height={563}
        className="pointer-events-none absolute left-0 top-[560px] z-10 h-[563px] w-[794px]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="ncBottomNavyGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={palette.primary} />
            <stop offset="100%" stopColor={blueDeep} />
          </linearGradient>
          <linearGradient id="ncRightYellowGrad" x1="0.5" y1="0" x2="0.5" y2="1">
            <stop offset="0%" stopColor={yellowBright} />
            <stop offset="100%" stopColor={yellowWarm} />
          </linearGradient>
          <filter id="ncChevronShadow" x="-10%" y="-10%" width="120%" height="120%">
            <feDropShadow
              dx="-3"
              dy="4"
              stdDeviation="6"
              floodColor={blueDeep}
              floodOpacity="0.22"
            />
          </filter>
        </defs>

        {/* Poligon navy miring utama berhenti rapi di balik chevron kuning */}
        <polygon
          points="0,178 636,350 636,502 0,502"
          fill="url(#ncBottomNavyGrad)"
        />

        {/* Segitiga biru terang di kaki kiri chevron kuning */}
        <polygon
          points="544,502 584,462 624,502"
          fill={blueBright}
        />

        {/* Sisi kanan V-notch: baji sudut gelap terhubung persis di x+y=1066 di bawah segitiga biru terang */}
        <polygon
          points="633,349 699,367 710,382 679,402 633,356"
          fill={blueDeep}
        />
        <polygon
          points="794,272 679,387 794,502"
          fill={blueBright}
        />

        {/* Chevron < kuning besar dengan gradien dan bayangan halus */}
        <polygon
          points="794,32 474,352 624,502 794,502 644,352 794,202"
          fill="url(#ncRightYellowGrad)"
          filter="url(#ncChevronShadow)"
        />

        {/* Strip footer 3-nada selaras 45 derajat dengan chevron & segitiga kaki */}
        <rect x="0" y="502" width="794" height="61" fill={footerCream} />
        <polygon
          points="0,502 624,502 685,563 0,563"
          fill={footerSky}
        />
        <polygon
          points="0,502 544,502 483,563 0,563"
          fill={footerSlate}
        />
      </svg>

      {/* Pita putih tengah: pill gradien emas-kuning kiri + judul dua warna + garis + deskripsi */}
      <div className="relative z-20 pt-[24px]">
        <div className="flex items-start">
          {/* Pill tag gradien hangat ke cerah */}
          <div className="min-w-[166px] max-w-[205px] shrink-0 pt-[2px]">
            <div
              className="flex h-[54px] w-full items-center justify-end rounded-r-full pl-5 pr-7"
              style={{
                background: `linear-gradient(90deg, ${yellowWarm} 0%, ${palette.accent} 45%, ${yellowBright} 100%)`,
                color: palette.onAccent,
              }}
            >
              <span className="min-w-0 truncate text-[23px] font-black uppercase leading-none tracking-[0.03em]">
                {data.pillTag}
              </span>
            </div>
          </div>

          {/* Blok judul dwicolor + garis pemisah + harga bersih + deskripsi */}
          <div className="min-w-0 flex-1 pl-[22px]">
            <div className="pr-[210px]">
              {data.tagline ? (
                <div
                  className="truncate text-[27px] font-extrabold uppercase leading-[1.06] tracking-[0.01em]"
                  style={{ color: palette.text }}
                >
                  {data.tagline}
                </div>
              ) : null}
              <h1
                className="mt-0.5 break-words font-black uppercase leading-[1.05] tracking-tight"
                style={{ color: palette.text, fontSize: `${titleFontPx}px` }}
              >
                <span>{dwicolorTitle.lead}</span>
                {dwicolorTitle.accentWord ? (
                  <span style={{ color: palette.accent }}>
                    {" "}
                    {dwicolorTitle.accentWord}
                  </span>
                ) : null}
              </h1>
            </div>

            <div className={hasQr ? "pr-[252px]" : "pr-[215px]"}>
              <div
                className="mt-2.5 h-[2.5px] w-[174px]"
                style={{ background: palette.text }}
              />

              {config.visibility.showPrice ? (
                <div className="mt-2 flex flex-wrap items-baseline gap-2">
                  <span
                    className="text-[11px] font-extrabold uppercase tracking-[0.08em]"
                    style={{ color: palette.muted }}
                  >
                    {data.priceLabel}
                  </span>
                  <span
                    className="font-mono text-[16px] font-black tabular-nums leading-none"
                    style={{ color: palette.primary }}
                  >
                    {data.priceText}
                  </span>
                </div>
              ) : null}

              {config.visibility.showDescription ? (
                <p
                  className="mt-2 line-clamp-4 whitespace-pre-wrap break-words text-[12.5px] font-medium leading-[1.42]"
                  style={{ color: palette.muted }}
                >
                  {data.displayDescription}
                </p>
              ) : null}
            </div>
          </div>
        </div>

        {/* Badge QR opsional di sisi kanan area putih tengah */}
        {hasQr ? (
          <div
            className="absolute right-[176px] top-[108px] z-30 rounded-lg"
            style={{ border: `1px solid ${palette.border}` }}
          >
            <BrochureQrBadge
              qrDataUrl={qrDataUrl}
              mapsUrl={project.mapsUrl}
              projectName={project.name}
              size={54}
            />
          </div>
        ) : null}
      </div>

      {/* Blok Keunggulan Properti di atas poligon navy kiri bawah */}
      <div className="absolute left-[44px] top-[842px] z-20 w-[408px]">
        <h2
          className="text-center text-[19px] font-extrabold uppercase tracking-[0.05em]"
          style={{ color: palette.onPrimary }}
        >
          KEUNGGULAN PROPERTI
        </h2>

        <div className="mt-4 grid grid-cols-3">
          {data.benefits.map((b, idx) => {
            const IconComp = benefitIcons[idx % benefitIcons.length];
            return (
              <div
                key={`${b.title}-${idx}`}
                className="flex flex-col items-center px-3 text-center"
                style={{
                  borderLeft:
                    idx > 0
                      ? `1px solid ${hexToRgba(palette.onPrimary, 0.72)}`
                      : undefined,
                }}
              >
                <div
                  className="flex h-[50px] w-[50px] items-center justify-center rounded-full border-2"
                  style={{
                    borderColor: palette.onPrimary,
                    color: palette.onPrimary,
                  }}
                >
                  <IconComp size={22} strokeWidth={1.9} aria-hidden="true" />
                </div>
                <div
                  className="mt-2.5 text-[11.5px] font-bold leading-tight"
                  style={{ color: palette.onPrimary }}
                >
                  {b.title}
                </div>
                <p
                  className="mt-1 line-clamp-3 text-[10px] leading-[1.36]"
                  style={{ color: hexToRgba(palette.onPrimary, 0.88) }}
                >
                  {b.text}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer Strip Bawah (~5.4% / 61px) */}
      <footer className="absolute bottom-0 left-0 right-0 z-20 flex h-[61px] items-center justify-between gap-4 px-[54px]">
        {hasAddress ? (
          <div
            className={`flex min-w-0 flex-1 items-center gap-2 ${
              hasContactChannel ? "max-w-[240px]" : "max-w-[440px]"
            }`}
            style={{ color: palette.text }}
          >
            <span
              className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full"
              style={{ background: palette.text, color: palette.bg }}
            >
              <MapPin size={12} aria-hidden="true" />
            </span>
            <span className="line-clamp-2 text-[10.5px] font-semibold leading-[1.25]">
              {data.addressText}
            </span>
          </div>
        ) : null}

        {hasContactChannel ? (
          <div
            className={`flex min-w-0 flex-1 items-center overflow-hidden ${
              hasAddress ? "justify-center" : "justify-start"
            }`}
            style={{ color: palette.text }}
          >
            <div className="flex min-w-0 flex-col justify-center gap-1">
              {data.website ? (
                <span
                  className={`inline-flex min-w-0 items-center gap-2 ${channelTextSize} font-bold`}
                >
                  <span
                    className={`flex ${channelBadgeSize} shrink-0 items-center justify-center rounded-full`}
                    style={{ background: palette.text, color: palette.bg }}
                  >
                    <Globe size={channelIconSize} aria-hidden="true" />
                  </span>
                  <span className="truncate">{data.website}</span>
                </span>
              ) : null}

              {data.email ? (
                <span
                  className={`inline-flex min-w-0 items-center gap-2 ${channelTextSize} font-semibold`}
                >
                  <span
                    className={`flex ${channelBadgeSize} shrink-0 items-center justify-center rounded-full`}
                    style={{ background: palette.text, color: palette.bg }}
                  >
                    <Mail size={channelIconSize} aria-hidden="true" />
                  </span>
                  <span className="truncate">{data.email}</span>
                </span>
              ) : null}
            </div>
          </div>
        ) : null}

        <div
          className="flex shrink-0 items-center gap-2.5 pr-1"
          style={{ color: palette.text }}
        >
          <Phone
            size={18}
            fill={palette.text}
            strokeWidth={1.6}
            aria-hidden="true"
          />
          <div className="flex flex-col items-end">
            <BrochurePhoneLink
              phone={data.phonePrimary}
              waHref={data.waHref}
              color={palette.text}
              className="text-[15.5px] font-extrabold leading-none tracking-tight tabular-nums"
            />
            {data.phoneSecondary ? (
              <span className="mt-0.5 text-[10px] font-semibold leading-none opacity-85 tabular-nums">
                {data.phoneSecondary}
              </span>
            ) : null}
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
      <rect width="100" height="66" fill="#CBD5E1" />
      <polygon points="0,0 38,0 0,38" fill="#0658A6" />
      <polygon points="0,21 15,36 0,51" fill="#FFFFFF" />
      <polygon points="0,21 12,33 0,45" fill="#001E54" />
      <polygon points="0,17 19,36 0,55 0,50 14,36 0,22" fill="#FFE01B" />
      {/* Borderless rotated diamond */}
      <polygon points="79,51 91,63 79,75 67,63" fill="#003B82" />
      {/* Left yellow pill & 2-line dwicolor headline */}
      <rect x="0" y="69" width="21" height="7" rx="3.5" fill="#F8B800" />
      <rect x="24" y="69" width="32" height="4" fill="#001B4D" />
      <rect x="24" y="74.5" width="21" height="5" fill="#001B4D" />
      <rect x="47" y="74.5" width="16" height="5" fill="#F8B800" />
      <rect x="24" y="83" width="34" height="1.8" fill="#94A3B8" />
      <rect x="24" y="86.5" width="28" height="1.8" fill="#94A3B8" />
      {/* Lower navy polygon, foot triangle, V-notch bright blue, & huge < chevron */}
      <polygon points="0,95 82,116 82,133 0,133" fill="#003A7A" />
      <polygon points="69,133 74,128 79,133" fill="#0658A6" />
      <polygon points="100,104 85,119 100,133" fill="#0658A6" />
      <polygon points="81,114 88,116 85,119" fill="#001E54" />
      <polygon points="100,74 60,114 79,133 100,133 81,114 100,95" fill="#F8B800" />
      {/* 3-tone footer */}
      <rect x="0" y="133" width="100" height="8" fill="#FDE8A4" />
      <polygon points="0,133 79,133 87,141 0,141" fill="#C3D3E6" />
      <polygon points="0,133 69,133 61,141 0,141" fill="#A4B4C6" />
    </svg>
  );
}
