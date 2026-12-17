import { Check, Globe, Home, MapPin, Phone } from "lucide-react";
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
import { manifest as mustardSlateManifest } from "@/lib/brochure/template-manifests/mustard-slate";

function splitDwicolorHeadline(text: string): {
  leading: string;
  accent: string;
  trailing: string;
} {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) {
    return { leading: words[0] ?? "", accent: "", trailing: "" };
  }
  if (words.length === 2) {
    return { leading: words[0], accent: words[1], trailing: "" };
  }
  if (words.length === 3) {
    return { leading: words[0], accent: words[1], trailing: words[2] };
  }
  const midStart = Math.max(1, Math.floor(words.length / 3));
  const midEnd = Math.min(
    words.length - 1,
    midStart + Math.max(1, Math.floor(words.length / 3))
  );
  return {
    leading: words.slice(0, midStart).join(" "),
    accent: words.slice(midStart, midEnd).join(" "),
    trailing: words.slice(midEnd).join(" "),
  };
}

function IsometricHouseLogoSvg({
  wallColor,
  cutColor,
}: {
  wallColor: string;
  cutColor: string;
}) {
  return (
    <svg
      viewBox="0 0 60 50"
      width={58}
      height={50}
      style={{ width: "58px", height: "50px", flexShrink: 0 }}
      fill="none"
      aria-hidden="true"
    >
      {/* Front-left gabled wall */}
      <path d="M 6 20 L 18 7 L 30 20 V 45 L 6 36 Z" fill={wallColor} />
      {/* Overhanging pitched roof eave & right side wall */}
      <path d="M 18 7 L 39 3 L 52 15 L 30 20 Z" fill={wallColor} />
      <path d="M 30 20 L 50 15.5 V 37 L 30 45 Z" fill={wallColor} />
      {/* Left roof overhang accent */}
      <path
        d="M 3.5 21.5 L 18 7 L 30.5 20.5"
        stroke={wallColor}
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Crisp ridge & corner highlight */}
      <path
        d="M 18 7 L 30 20 V 45 M 30 20 L 52 15"
        stroke={cutColor}
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      {/* Left 4-pane window */}
      <polygon points="10.5,23.5 24,26 24,36 10.5,32.5" fill={cutColor} />
      <path
        d="M 17.2 24.7 V 34.3 M 10.5 28 L 24 31"
        stroke={wallColor}
        strokeWidth="1.25"
      />
      {/* Right 4-pane window */}
      <polygon points="35,22 46.5,19.8 46.5,30.5 35,33.5" fill={cutColor} />
      <path
        d="M 40.7 21 V 32 M 35 27.8 L 46.5 25.2"
        stroke={wallColor}
        strokeWidth="1.25"
      />
    </svg>
  );
}

function GalleryRoomCard({
  url,
  label,
  slotNumber,
  title,
  primaryColor,
  accentColor,
  mutedColor,
}: {
  url: string | undefined;
  label: string;
  slotNumber: number;
  title: string;
  primaryColor: string;
  accentColor: string;
  mutedColor: string;
}) {
  return (
    <div
      className="relative w-full overflow-hidden"
      style={{
        height: "172px",
        borderRadius: "16px",
        background: url ? "#3B4150" : "#434958",
        border: url ? undefined : "1px solid rgba(255, 255, 255, 0.16)",
      }}
    >
      {url ? (
        <BrochureImg
          src={url}
          alt={`${label} - ${title}`}
          className="h-full w-full object-cover"
        />
      ) : (
        <div
          className="flex h-full w-full flex-col items-center justify-center gap-1.5"
          style={{ color: mutedColor }}
        >
          <Home size={22} strokeWidth={1.75} aria-hidden="true" />
          <span className="text-[10.5px] font-medium uppercase tracking-wider">
            Slot Foto {slotNumber}
          </span>
        </div>
      )}

      <div
        className="absolute left-0 max-w-[84%]"
        style={{
          bottom: "24px",
          borderRadius: "0 10px 10px 0",
          padding: "5px 18px 5px 14px",
          background: hexToRgba(primaryColor, 0.94),
          color: accentColor,
        }}
      >
        <span
          className="block truncate"
          style={{
            fontSize: "15px",
            fontWeight: 400,
            lineHeight: 1.25,
          }}
        >
          {label}
        </span>
      </div>
    </div>
  );
}

export function Template(props: BrochureTemplateProps) {
  const { project, brochure, palette, qrDataUrl } = props;
  const data = resolveBrochureData(project, brochure);
  const { config } = brochure;

  const features = data.features.slice(0, 6);
  const hasQr = Boolean(
    config.visibility.showMapsQr && qrDataUrl && project.mapsUrl
  );
  const headlineRaw =
    data.calloutText || data.tagline || "HUNIAN MODERN SIAP HUNI";
  const heroHeadline = splitDwicolorHeadline(headlineRaw);

  const topTitleLen = data.displayTitle.trim().length;
  const topTitleFontPx =
    topTitleLen <= 16 ? 38 : topTitleLen <= 22 ? 32 : topTitleLen <= 30 ? 26 : 22;

  const heroLen = headlineRaw.trim().length;
  const heroFontPx =
    heroLen <= 16 ? 48 : heroLen <= 24 ? 40 : heroLen <= 34 ? 34 : 28;

  const priceLen = data.priceText.length;
  const priceFontPx =
    priceLen <= 10 ? 40 : priceLen <= 14 ? 34 : priceLen <= 18 ? 30 : 25;

  const renderCard = (idx: number) => {
    const item = data.galleryItems[idx];
    const label =
      item?.label ||
      mustardSlateManifest.defaultGalleryLabels[idx] ||
      `Ruang ${idx + 1}`;
    return (
      <GalleryRoomCard
        key={idx}
        url={item?.url}
        label={label}
        slotNumber={idx + 1}
        title={data.displayTitle}
        primaryColor={palette.primary}
        accentColor={palette.accent}
        mutedColor={palette.muted}
      />
    );
  };

  return (
    <div
      className="relative overflow-hidden select-none"
      style={{
        height: "1123px",
        width: "794px",
        background: palette.primary,
        color: palette.onPrimary,
        fontFamily: 'var(--font-poppins), "Poppins", sans-serif',
      }}
    >
      {/* Top Header (136px): 306px Mustard Left / 488px Dark Slate Right */}
      <header
        className="relative flex w-full"
        style={{ height: "136px", width: "794px" }}
      >
        <div
          className="flex h-full shrink-0 items-center"
          style={{
            width: "306px",
            height: "136px",
            background: palette.accent,
            color: palette.onAccent,
            padding: "0 18px 0 22px",
            gap: "12px",
          }}
        >
          {config.brand.logoUrl ? (
            <BrochureLogoImg
              src={config.brand.logoUrl}
              alt={`Logo ${data.brandName}`}
              baseHeight={46}
              maxWidth={124}
              maxHeight={76}
              scale={config.brand.logoScale ?? 1}
            />
          ) : (
            <IsometricHouseLogoSvg
              wallColor={palette.onAccent}
              cutColor={palette.accent}
            />
          )}

          <div className="min-w-0">
            <div
              className="truncate uppercase"
              style={{
                fontSize: "21px",
                fontWeight: 700,
                letterSpacing: "0.01em",
                lineHeight: 1.08,
                color: palette.onAccent,
              }}
            >
              {data.brandName}
            </div>
            {data.brandTagline ? (
              <div
                className="truncate"
                style={{
                  fontSize: "16px",
                  fontWeight: 300,
                  marginTop: "2px",
                  lineHeight: 1.15,
                  color: palette.onAccent,
                }}
              >
                {data.brandTagline}
              </div>
            ) : null}
          </div>
        </div>

        <div
          className="flex h-full shrink-0 items-center justify-center text-center"
          style={{
            width: "488px",
            height: "136px",
            background: palette.primary,
            color: palette.onPrimary,
            padding: "0 32px 0 36px",
          }}
        >
          <h1
            className="line-clamp-2 uppercase"
            style={{
              fontSize: `${topTitleFontPx}px`,
              fontWeight: 700,
              letterSpacing: "0.02em",
              lineHeight: 1.1,
              color: palette.onPrimary,
            }}
          >
            {data.displayTitle}
          </h1>
        </div>
      </header>

      {/* Middle Hero (406px): Full-Width Photo + Flush-Right Translucent Dark Slate Overlay */}
      <section
        className="relative w-full overflow-hidden"
        style={{ height: "406px", width: "794px" }}
      >
        <BrochureHeroSlot
          src={data.heroSrc}
          alt={`Foto utama ${data.displayTitle}`}
          objectPosition={data.heroObjPos}
          project={project}
          className="h-full w-full object-cover"
        />

        <div
          className="absolute right-0 flex flex-col items-end justify-center text-right"
          style={{
            top: "26px",
            bottom: "48px",
            width: "396px",
            borderTopLeftRadius: "88px",
            borderBottomLeftRadius: "88px",
            background: hexToRgba(palette.primary, 0.84),
            color: palette.onPrimary,
            padding: "24px 24px 24px 44px",
          }}
        >
          <div
            className="uppercase"
            style={{
              fontSize: `${heroFontPx}px`,
              fontWeight: 700,
              lineHeight: 1.06,
            }}
          >
            {heroHeadline.leading ? (
              <span className="block">{heroHeadline.leading}</span>
            ) : null}
            {heroHeadline.accent ? (
              <span className="block" style={{ color: palette.accent }}>
                {heroHeadline.accent}
              </span>
            ) : null}
            {heroHeadline.trailing ? (
              <span className="block">{heroHeadline.trailing}</span>
            ) : null}
          </div>

          <div
            style={{
              margin: "12px 0 12px",
              height: "1.5px",
              width: "132px",
              background: "rgba(255, 255, 255, 0.78)",
            }}
          />

          {config.visibility.showPrice ? (
            <div className="flex flex-col items-end">
              <div
                className="uppercase"
                style={{
                  fontSize: "14px",
                  fontWeight: 500,
                  letterSpacing: "0.04em",
                  color: palette.onPrimary,
                  lineHeight: 1.2,
                }}
              >
                {data.priceLabel}
              </div>
              <div
                className="whitespace-nowrap tabular-nums"
                style={{
                  marginTop: "2px",
                  fontSize: `${priceFontPx}px`,
                  fontWeight: 400,
                  lineHeight: 1.08,
                  color: palette.accent,
                }}
              >
                {data.priceText}
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {/* Lower Body (499px): Persistent 306px Mustard / 488px Dark Slate Split */}
      <div
        className="relative w-full"
        style={{ height: "499px", width: "794px" }}
      >
        <div className="pointer-events-none absolute inset-0 flex">
          <div
            className="h-full shrink-0"
            style={{ width: "306px", background: palette.accent }}
          />
          <div
            className="h-full shrink-0"
            style={{ width: "488px", background: palette.primary }}
          />
        </div>

        {/* 3 Room Cards Aligned Inside the 306px / 488px Split */}
        <div className="relative z-10 flex w-full">
          <div
            className="shrink-0"
            style={{
              width: "306px",
              padding: "30px 20px 0 24px",
            }}
          >
            {renderCard(0)}
          </div>

          <div
            className="shrink-0"
            style={{
              width: "488px",
              padding: "30px 20px 0 14px",
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "22px",
            }}
          >
            {renderCard(1)}
            {renderCard(2)}
          </div>
        </div>

        {/* Lower Split Content Columns (295px) */}
        <div
          className="relative z-10 flex w-full"
          style={{ height: "295px", width: "794px" }}
        >
          {/* Left Mustard Column (306px): Features */}
          <div
            className="flex shrink-0 flex-col"
            style={{
              width: "306px",
              padding: "24px 16px 18px 34px",
              color: palette.onAccent,
            }}
          >
            <h2
              style={{
                fontSize: "25px",
                fontWeight: 700,
                lineHeight: 1.15,
              }}
            >
              Fitur Properti
            </h2>

            <ul
              className="flex flex-col"
              style={{ marginTop: "16px", gap: "12px" }}
            >
              {features.map((item, idx) => (
                <li
                  key={`${item}-${idx}`}
                  className="flex items-center"
                  style={{ gap: "12px" }}
                >
                  <span
                    className="flex shrink-0 items-center justify-center rounded-full"
                    style={{
                      height: "21px",
                      width: "21px",
                      background: palette.onAccent,
                      color: "#FFFFFF",
                    }}
                  >
                    <Check size={13} strokeWidth={3.1} aria-hidden="true" />
                  </span>
                  <span
                    className="truncate"
                    style={{
                      fontSize: "15px",
                      fontWeight: 400,
                      lineHeight: 1.25,
                    }}
                  >
                    {item}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* Right Dark Slate Column (488px): Secondary Copy + Tentang Properti */}
          <div
            className="flex shrink-0 flex-col justify-start"
            style={{
              width: "488px",
              padding: "26px 32px 18px 36px",
              color: palette.onPrimary,
            }}
          >
            {/* Top Copy Block */}
            <div>
              <h2
                className="truncate"
                style={{
                  fontSize: "24px",
                  fontWeight: 700,
                  lineHeight: 1.12,
                  color: palette.onPrimary,
                }}
              >
                {data.secondaryHeading}
              </h2>
              {data.tagline ? (
                <div
                  className="truncate"
                  style={{
                    marginTop: "2px",
                    fontSize: "17px",
                    fontWeight: 300,
                    lineHeight: 1.2,
                    color: hexToRgba(palette.onPrimary, 0.92),
                  }}
                >
                  {data.tagline}
                </div>
              ) : null}
              <p
                className="line-clamp-3 whitespace-pre-wrap break-words"
                style={{
                  marginTop: "9px",
                  fontSize: "11px",
                  fontWeight: 300,
                  lineHeight: 1.56,
                  color: hexToRgba(palette.onPrimary, 0.84),
                }}
              >
                {data.secondaryDescription}
              </p>
            </div>

            {/* Bottom Copy Block (Tentang Properti dengan garis vertikal mustard) */}
            {config.visibility.showDescription || hasQr ? (
              <div
                className="flex items-center justify-between gap-4"
                style={{ marginTop: "20px" }}
              >
                {config.visibility.showDescription ? (
                  <div
                    className="min-w-0 flex-1"
                    style={{
                      borderLeft: `2.5px solid ${palette.accent}`,
                      paddingLeft: "14px",
                    }}
                  >
                    <h3
                      style={{
                        fontSize: "24px",
                        fontWeight: 700,
                        lineHeight: 1.12,
                        color: palette.onPrimary,
                      }}
                    >
                      Tentang Properti
                    </h3>
                    <p
                      className="line-clamp-3 whitespace-pre-wrap break-words"
                      style={{
                        marginTop: "8px",
                        fontSize: "11px",
                        fontWeight: 300,
                        lineHeight: 1.56,
                        color: hexToRgba(palette.onPrimary, 0.84),
                      }}
                    >
                      {data.displayDescription}
                    </p>
                  </div>
                ) : (
                  <span />
                )}

                {hasQr ? (
                  <BrochureQrBadge
                    qrDataUrl={qrDataUrl}
                    mapsUrl={project.mapsUrl}
                    projectName={project.name}
                    size={48}
                  />
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* Bottom Footer Bar (82px): 3px Solid White Border + 3 Mustard Contact Groups */}
      <footer
        className="relative flex w-full items-center justify-between gap-4"
        style={{
          height: "82px",
          width: "794px",
          padding: "0 36px",
          background: palette.primary,
          color: palette.accent,
          borderTop: "3px solid #FFFFFF",
        }}
      >
        {/* Group 1: Phone */}
        <div className="flex min-w-0 items-center" style={{ gap: "10px" }}>
          <span
            className="flex shrink-0 items-center justify-center rounded-full"
            style={{
              height: "30px",
              width: "30px",
              background: palette.accent,
              color: palette.primary,
            }}
          >
            <Phone size={15} strokeWidth={2.3} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div
              style={{
                fontSize: "12px",
                fontWeight: 300,
                lineHeight: 1.2,
                color: hexToRgba(palette.accent, 0.92),
              }}
            >
              Hubungi Kami
            </div>
            <span
              style={{
                fontSize: "13.5px",
                fontWeight: 600,
                letterSpacing: "0.02em",
                lineHeight: 1.2,
              }}
            >
              <BrochurePhoneLink
                phone={data.phonePrimary}
                waHref={data.waHref}
                color={palette.accent}
                className="block truncate tabular-nums"
              />
            </span>
            {data.phoneSecondary ? (
              <div
                className="truncate tabular-nums"
                style={{
                  fontSize: "10.5px",
                  fontWeight: 500,
                  lineHeight: 1.15,
                  color: hexToRgba(palette.accent, 0.85),
                }}
              >
                {data.phoneSecondary}
              </div>
            ) : null}
          </div>
        </div>

        {/* Group 2: Address */}
        {config.visibility.showAddress ? (
          <div
            className="flex min-w-0 items-center"
            style={{ maxWidth: "275px", gap: "10px" }}
          >
            <span
              className="flex shrink-0 items-center justify-center rounded-full"
              style={{
                height: "30px",
                width: "30px",
                background: palette.accent,
                color: palette.primary,
              }}
            >
              <MapPin size={15} strokeWidth={2.3} aria-hidden="true" />
            </span>
            <span
              className="line-clamp-2"
              style={{
                fontSize: "12px",
                fontWeight: 300,
                lineHeight: 1.35,
                color: hexToRgba(palette.accent, 0.9),
              }}
            >
              {data.addressText}
            </span>
          </div>
        ) : null}

        {/* Group 3: Email & Website */}
        {data.email || data.website ? (
          <div
            className="flex min-w-0 items-center"
            style={{ maxWidth: "215px", gap: "10px" }}
          >
            <span
              className="flex shrink-0 items-center justify-center rounded-full"
              style={{
                height: "30px",
                width: "30px",
                background: palette.accent,
                color: palette.primary,
              }}
            >
              <Globe size={15} strokeWidth={2.3} aria-hidden="true" />
            </span>
            <div
              className="min-w-0"
              style={{
                fontSize: "12px",
                fontWeight: 300,
                lineHeight: 1.35,
                color: hexToRgba(palette.accent, 0.9),
              }}
            >
              {data.email ? <div className="truncate">{data.email}</div> : null}
              {data.website ? (
                <div className="truncate">{data.website}</div>
              ) : null}
            </div>
          </div>
        ) : null}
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
      {/* Top Header: 38.5% mustard left / 61.5% dark slate right */}
      <rect x="0" y="0" width="38.5" height="17" fill="#E7AB26" />
      <rect x="38.5" y="0" width="61.5" height="17" fill="#2D323E" />
      <rect x="5" y="5.5" width="7" height="6" rx="1" fill="#232730" />
      <rect x="14" y="6" width="18" height="2.4" rx="1" fill="#232730" />
      <rect
        x="14"
        y="9.8"
        width="13"
        height="1.5"
        rx="0.7"
        fill="#232730"
        fillOpacity="0.7"
      />
      <rect x="46" y="7" width="46" height="3.2" rx="1" fill="#FFFFFF" />

      {/* Middle Full-Width Hero + Right Rounded Overlay */}
      <rect x="0" y="17" width="100" height="51" fill="#7D96AC" />
      <path
        d="M60 22.5 H100 V62.5 H60 Q51 62.5 51 53.5 V31.5 Q51 22.5 60 22.5 Z"
        fill="#2D323E"
        fillOpacity="0.88"
      />
      <rect x="64" y="29" width="28" height="3" rx="1" fill="#FFFFFF" />
      <rect x="70" y="33.5" width="22" height="3" rx="1" fill="#E7AB26" />
      <rect x="68" y="38" width="24" height="3" rx="1" fill="#FFFFFF" />
      <rect
        x="72"
        y="44"
        width="20"
        height="0.8"
        fill="#FFFFFF"
        fillOpacity="0.75"
      />
      <rect
        x="74"
        y="47.5"
        width="18"
        height="1.6"
        rx="0.7"
        fill="#FFFFFF"
        fillOpacity="0.85"
      />
      <rect x="64" y="51" width="28" height="3.2" rx="1" fill="#E7AB26" />

      {/* Lower Body 38.5% mustard / 61.5% dark slate vertical split */}
      <rect x="0" y="68" width="38.5" height="63" fill="#E7AB26" />
      <rect x="38.5" y="68" width="61.5" height="63" fill="#2D323E" />

      {/* Card 1 inside Mustard column; Cards 2 & 3 inside Dark Slate column */}
      <rect x="3" y="71.5" width="32" height="21" rx="2.5" fill="#CBD5E1" />
      <path
        d="M3 84.5 H22 Q23.5 84.5 23.5 86 V87 Q23.5 88.5 22 88.5 H3 Z"
        fill="#2D323E"
      />
      <rect x="41" y="71.5" width="26" height="21" rx="2.5" fill="#DCE4EC" />
      <path
        d="M41 84.5 H57 Q58.5 84.5 58.5 86 V87 Q58.5 88.5 57 88.5 H41 Z"
        fill="#2D323E"
      />
      <rect x="70" y="71.5" width="26" height="21" rx="2.5" fill="#CBD5E1" />
      <path
        d="M70 84.5 H86 Q87.5 84.5 87.5 86 V87 Q87.5 88.5 86 88.5 H70 Z"
        fill="#2D323E"
      />

      {/* Left Features */}
      <rect x="5" y="96.5" width="24" height="2.6" rx="1" fill="#232730" />
      <circle cx="6.5" cy="103" r="1.4" fill="#232730" />
      <rect x="10" y="102" width="21" height="1.8" rx="0.8" fill="#232730" />
      <circle cx="6.5" cy="108" r="1.4" fill="#232730" />
      <rect x="10" y="107" width="18" height="1.8" rx="0.8" fill="#232730" />
      <circle cx="6.5" cy="113" r="1.4" fill="#232730" />
      <rect x="10" y="112" width="22" height="1.8" rx="0.8" fill="#232730" />
      <circle cx="6.5" cy="118" r="1.4" fill="#232730" />
      <rect x="10" y="117" width="19" height="1.8" rx="0.8" fill="#232730" />

      {/* Right Copy Blocks (Top clean, Bottom with mustard left bar) */}
      <rect x="44" y="96.5" width="28" height="2.4" rx="1" fill="#FFFFFF" />
      <rect
        x="44"
        y="101"
        width="48"
        height="1.4"
        rx="0.7"
        fill="#FFFFFF"
        fillOpacity="0.65"
      />
      <rect
        x="44"
        y="104"
        width="44"
        height="1.4"
        rx="0.7"
        fill="#FFFFFF"
        fillOpacity="0.65"
      />
      <rect
        x="44"
        y="107"
        width="38"
        height="1.4"
        rx="0.7"
        fill="#FFFFFF"
        fillOpacity="0.65"
      />

      <rect x="44" y="113.5" width="1.5" height="12" fill="#E7AB26" />
      <rect x="47.5" y="114" width="26" height="2.2" rx="1" fill="#FFFFFF" />
      <rect
        x="47.5"
        y="118.3"
        width="44"
        height="1.4"
        rx="0.7"
        fill="#FFFFFF"
        fillOpacity="0.65"
      />
      <rect
        x="47.5"
        y="121.3"
        width="38"
        height="1.4"
        rx="0.7"
        fill="#FFFFFF"
        fillOpacity="0.65"
      />

      {/* Bottom Footer + White Divider + Warm Mustard Text */}
      <rect x="0" y="131" width="100" height="10" fill="#2D323E" />
      <line x1="0" y1="131" x2="100" y2="131" stroke="#FFFFFF" strokeWidth="1" />
      <circle cx="7" cy="136" r="2.2" fill="#E7AB26" />
      <rect x="11" y="135" width="18" height="1.8" rx="0.8" fill="#E7AB26" />
      <circle cx="38" cy="136" r="2.2" fill="#E7AB26" />
      <rect
        x="42"
        y="135"
        width="22"
        height="1.8"
        rx="0.8"
        fill="#E7AB26"
        fillOpacity="0.88"
      />
      <circle cx="72" cy="136" r="2.2" fill="#E7AB26" />
      <rect
        x="76"
        y="135"
        width="18"
        height="1.8"
        rx="0.8"
        fill="#E7AB26"
        fillOpacity="0.88"
      />
    </svg>
  );
}
