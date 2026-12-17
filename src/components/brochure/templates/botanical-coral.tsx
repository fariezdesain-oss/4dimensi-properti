import { Check, Globe, Mail, MapPin, Phone } from "lucide-react";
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

function splitTitleThreeLines(title: string): [string, string, string] {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ["HUNIAN", "ASRI", "MODERN"];
  if (words.length === 1) return [words[0], "", ""];
  if (words.length === 2) return [words[0], words[1], ""];
  if (words.length === 3) return [words[0], words[1], words[2]];

  const first =
    words[0].length <= 4 && words[1].length <= 5
      ? `${words[0]} ${words[1]}`
      : words[0];
  const rest = first.includes(" ") ? words.slice(2) : words.slice(1);
  if (rest.length <= 1) return [first, rest[0] ?? "", ""];
  if (rest.length === 2) return [first, rest[0], rest[1]];

  const mid = Math.ceil(rest.length / 2);
  return [first, rest.slice(0, mid).join(" "), rest.slice(mid).join(" ")];
}

function getHeadlineFontSize(lines: [string, string, string]): number {
  const active = lines.filter(Boolean);
  const maxLen = Math.max(...active.map((l) => l.length));
  if (active.length <= 2) {
    if (maxLen <= 7) return 64;
    if (maxLen <= 10) return 56;
    if (maxLen <= 14) return 44;
    return 36;
  }
  if (maxLen <= 6) return 58;
  if (maxLen <= 9) return 50;
  if (maxLen <= 12) return 42;
  return 34;
}

function getPriceFontSize(priceText: string): number {
  const len = priceText.length;
  if (len <= 10) return 36;
  if (len <= 14) return 26;
  if (len <= 18) return 22;
  return 18;
}

export function Template({
  project,
  brochure,
  palette,
  qrDataUrl,
}: BrochureTemplateProps) {
  const data = resolveBrochureData(project, brochure);
  const { config } = brochure;

  const titleLines = splitTitleThreeLines(data.displayTitle);
  const titleFontSize = getHeadlineFontSize(titleLines);
  const priceFontSize = getPriceFontSize(data.priceText);
  const interiorPhotoUrl = data.galleryItems[0]?.url ?? null;
  const taglineText = data.tagline || data.subheadline;
  const features = data.features.slice(0, 8);
  const hasQr = Boolean(config.visibility.showMapsQr && qrDataUrl && project.mapsUrl);

  return (
    <div
      className="relative h-[1123px] w-[794px] overflow-hidden select-none"
      style={{
        background: palette.bg,
        color: palette.text,
        fontFamily: 'var(--font-montserrat), "Montserrat", sans-serif',
      }}
    >
      {/* Strip garis miring hijau kiri atas (///) */}
      <svg
        viewBox="0 0 264 13"
        width={264}
        height={13}
        className="pointer-events-none absolute left-[46px] top-[44px]"
        aria-hidden="true"
      >
        {Array.from({ length: 21 }).map((_, i) => (
          <line
            key={i}
            x1={i * 12.5}
            y1={12}
            x2={i * 12.5 + 10.5}
            y2={1}
            stroke={palette.primary}
            strokeWidth={1.7}
          />
        ))}
      </svg>

      {/* Blok hijau solid kanan atas di belakang foto interior */}
      <div
        className="pointer-events-none absolute right-0 top-0 h-[248px] w-[208px]"
        style={{ background: palette.primary }}
      />

      {/* Grid titik 4x4 di kanan atas */}
      <svg
        viewBox="0 0 66 66"
        width={66}
        height={66}
        className="pointer-events-none absolute left-[518px] top-[50px]"
        aria-hidden="true"
      >
        {Array.from({ length: 4 }).map((_, row) =>
          Array.from({ length: 4 }).map((__, col) => (
            <circle
              key={`${row}-${col}`}
              cx={5 + col * 17}
              cy={5 + row * 17}
              r={2.5}
              fill={palette.primary}
            />
          ))
        )}
      </svg>

      {/* Kotak aksen lembut di belakang sudut kanan bawah foto interior */}
      <div
        className="pointer-events-none absolute left-[680px] top-[280px] h-[112px] w-[96px]"
        style={{ background: palette.surface }}
      />

      {/* Blok arsiran miring hijau (///) di kiri & bawah foto interior */}
      <svg
        viewBox="0 0 184 170"
        width={184}
        height={170}
        className="pointer-events-none absolute left-[400px] top-[200px]"
        aria-hidden="true"
      >
        <defs>
          <clipPath id="botanical-green-hatch-clip">
            <rect x={0} y={0} width={184} height={170} />
          </clipPath>
        </defs>
        <g clipPath="url(#botanical-green-hatch-clip)">
          {Array.from({ length: 34 }).map((_, i) => {
            const x = i * 11 - 170;
            return (
              <line
                key={i}
                x1={x}
                y1={170}
                x2={x + 170}
                y2={0}
                stroke={palette.primary}
                strokeWidth={1.65}
              />
            );
          })}
        </g>
      </svg>

      {/* Blok arsiran miring koral (\\\) di belakang kiri atas foto hero utama */}
      <svg
        viewBox="0 0 252 184"
        width={252}
        height={184}
        className="pointer-events-none absolute left-0 top-[340px]"
        aria-hidden="true"
      >
        <defs>
          <clipPath id="botanical-coral-hatch-clip">
            <rect x={0} y={0} width={252} height={184} />
          </clipPath>
        </defs>
        <g clipPath="url(#botanical-coral-hatch-clip)">
          {Array.from({ length: 42 }).map((_, i) => {
            const x = i * 11 - 184;
            return (
              <line
                key={i}
                x1={x}
                y1={0}
                x2={x + 184}
                y2={184}
                stroke={palette.accent}
                strokeWidth={1.6}
              />
            );
          })}
        </g>
      </svg>

      {/* Kuarter lingkaran koral kecil di persimpangan atas foto hero */}
      <div
        className="pointer-events-none absolute left-[342px] top-[300px] h-[52px] w-[50px]"
        style={{
          background: palette.accent,
          borderTopLeftRadius: "50px",
        }}
      />

      {/* Kuarter lingkaran hijau di tepi kanan persis di bawah kartu harga */}
      <div
        className="pointer-events-none absolute right-0 top-[648px] h-[66px] w-[46px]"
        style={{
          background: palette.primary,
          borderBottomLeftRadius: "66px",
        }}
      />

      {/* Kurva lembut latar di kiri bawah */}
      <div
        className="pointer-events-none absolute bottom-[72px] left-0 h-[78px] w-[186px]"
        style={{
          background: palette.surface,
          borderTopRightRadius: "46px",
        }}
      />

      {/* Grid titik 6x2 di kiri bawah */}
      <svg
        viewBox="0 0 102 24"
        width={102}
        height={24}
        className="pointer-events-none absolute bottom-[102px] left-[46px]"
        aria-hidden="true"
      >
        {Array.from({ length: 2 }).map((_, row) =>
          Array.from({ length: 6 }).map((__, col) => (
            <circle
              key={`${row}-${col}`}
              cx={5 + col * 17}
              cy={5 + row * 14}
              r={2.3}
              fill={palette.primary}
            />
          ))
        )}
      </svg>

      {/* Aksen lengkung koral mengintip di samping bilah telepon */}
      <div
        className="pointer-events-none absolute bottom-0 left-[410px] h-[28px] w-[112px]"
        style={{
          background: palette.accent,
          borderTopRightRadius: "32px",
        }}
      />

      {/* Judul utama bertumpuk 3 baris di kiri atas */}
      <header className="absolute left-[46px] top-[76px] z-10 w-[390px]">
        <h1
          className="font-black uppercase leading-[0.95] tracking-[-0.015em]"
          style={{ fontSize: `${titleFontSize}px` }}
        >
          <span className="block truncate" style={{ color: palette.primary }}>
            {titleLines[0]}
          </span>
          {titleLines[1] ? (
            <span className="block truncate" style={{ color: palette.accent }}>
              {titleLines[1]}
            </span>
          ) : null}
          {titleLines[2] ? (
            <span className="block truncate" style={{ color: palette.accent }}>
              {titleLines[2]}
            </span>
          ) : null}
        </h1>
      </header>

      {/* Foto interior kanan atas dengan sudut kanan atas melengkung besar */}
      <div
        className="absolute left-[460px] top-[96px] z-10 h-[256px] w-[288px] overflow-hidden"
        style={{
          background: palette.surface,
          borderTopRightRadius: "148px",
        }}
      >
        {interiorPhotoUrl ? (
          <BrochureImg
            src={interiorPhotoUrl}
            alt={`Suasana interior ${data.displayTitle}`}
            className="h-full w-full object-cover"
          />
        ) : (
          <BrochureHeroSlot
            src={data.heroSrc}
            alt={`Suasana ${data.displayTitle}`}
            objectPosition={data.heroObjPos}
            project={project}
          />
        )}
      </div>

      {/* Foto fasad utama tengah kiri + kurva cekung koral 128px menyambung mulus ke kartu harga */}
      <div
        className="absolute left-[46px] top-[362px] z-10 h-[286px] w-[416px] overflow-hidden"
        style={{ background: palette.surface }}
      >
        <BrochureHeroSlot
          src={data.heroSrc}
          alt={`Fasad ${data.displayTitle}`}
          objectPosition={data.heroObjPos}
          project={project}
          className="h-full w-full object-cover"
        />
        {config.visibility.showPrice ? (
          <svg
            viewBox="0 0 128 128"
            width={128}
            height={128}
            className="pointer-events-none absolute bottom-0 right-0 z-20"
            aria-hidden="true"
          >
            <path
              d="M 128 0 L 128 128 L 0 128 A 128 128 0 0 0 128 0 Z"
              fill={palette.accent}
            />
          </svg>
        ) : null}
      </div>

      {/* Tagline hijau + kartu harga koral di kanan tengah */}
      <div className="absolute left-[462px] top-[362px] z-10 flex h-[286px] w-[286px] flex-col justify-between">
        <div className="flex h-[158px] flex-col justify-center pl-[26px] pr-3 pt-1">
          <p
            className="line-clamp-3 text-[24px] font-bold leading-[1.18] tracking-[-0.01em]"
            style={{ color: palette.primary }}
          >
            {taglineText}
          </p>
        </div>

        {config.visibility.showPrice ? (
          <div
            className="flex h-[128px] w-full flex-col justify-center px-[26px] py-[20px]"
            style={{
              background: palette.accent,
              color: palette.onAccent,
              borderTopRightRadius: "56px",
            }}
          >
            <div className="text-[15px] font-semibold leading-tight opacity-95">
              {data.priceLabel}
            </div>
            <div
              className="mt-1.5 whitespace-nowrap font-extrabold leading-none tracking-tight tabular-nums"
              style={{ fontSize: `${priceFontSize}px` }}
            >
              {data.priceText}
            </div>
          </div>
        ) : (
          <div className="h-[128px]" />
        )}
      </div>

      {/* Bagian tengah bawah 2 kolom: Fitur Properti kiri + garis tipis + Tentang Properti kanan */}
      <section
        aria-label="Fitur dan deskripsi properti"
        className="absolute left-[46px] top-[688px] z-10 flex h-[242px] w-[702px] items-stretch"
      >
        <div className="w-[426px] shrink-0 pr-5">
          <h2
            className="mb-5 text-[23px] font-extrabold leading-none tracking-tight"
            style={{ color: palette.accent }}
          >
            Fitur Properti
          </h2>
          <div className="grid grid-cols-2 gap-x-6 gap-y-4">
            {features.map((feat, idx) => (
              <div
                key={`${feat}-${idx}`}
                className="flex items-start gap-2.5"
              >
                <span
                  className="mt-[1px] flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-[2px] rounded-bl-[9px]"
                  style={{
                    background: palette.accent,
                    color: palette.onAccent,
                  }}
                >
                  <Check size={12} strokeWidth={3.2} aria-hidden="true" />
                </span>
                <span
                  className="line-clamp-2 text-[13.25px] font-semibold leading-[1.26]"
                  style={{ color: palette.text }}
                >
                  {feat}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div
          className="my-1 w-[1.5px] shrink-0"
          style={{ background: hexToRgba(palette.primary, 0.65) }}
        />

        <div className="min-w-0 flex-1 pl-7">
          {config.visibility.showDescription ? (
            <>
              <h2
                className="mb-4 text-[23px] font-extrabold leading-none tracking-tight"
                style={{ color: palette.accent }}
              >
                Tentang Properti
              </h2>
              <p
                className="line-clamp-[10] whitespace-pre-wrap break-words text-[12px] font-medium leading-[1.5]"
                style={{ color: palette.muted }}
              >
                {data.displayDescription}
              </p>
            </>
          ) : null}
        </div>
      </section>

      {/* Bilah telepon pil hijau kiri bawah */}
      <div
        className="absolute bottom-0 left-0 z-10 flex h-[76px] w-[442px] items-center gap-3.5 pl-[46px] pr-12"
        style={{
          background: palette.primary,
          color: palette.onPrimary,
          borderTopRightRadius: "76px",
        }}
      >
        <span
          className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-tl-[3px] rounded-tr-[13px] rounded-br-[3px] rounded-bl-[13px] bg-white"
          style={{ color: palette.primary }}
        >
          <Phone
            size={19}
            fill={palette.primary}
            strokeWidth={1.6}
            aria-hidden="true"
          />
        </span>
        <div className="min-w-0">
          {config.contact.salesName ? (
            <div className="mb-1 truncate text-[10px] font-semibold leading-none opacity-85">
              {config.contact.salesName}
            </div>
          ) : null}
          <BrochurePhoneLink
            phone={data.phonePrimary}
            waHref={data.waHref}
            color={palette.onPrimary}
            className="block truncate text-[22px] font-extrabold leading-none tracking-wide tabular-nums"
          />
        </div>
      </div>

      {/* Footer kanan bawah: email, website, opsional alamat & QR, dan brand mark */}
      <footer className="absolute bottom-[20px] right-[46px] z-10 flex items-end gap-4">
        {hasQr ? (
          <BrochureQrBadge
            qrDataUrl={qrDataUrl}
            mapsUrl={project.mapsUrl}
            projectName={data.displayTitle}
            size={44}
          />
        ) : null}

        <div className="flex flex-col items-end">
          <div className="flex flex-col items-end gap-1.5">
            {data.email ? (
              <div className="flex items-center gap-2">
                <span
                  className="text-[11.5px] font-extrabold uppercase tracking-[0.03em]"
                  style={{ color: palette.text }}
                >
                  {data.email}
                </span>
                <span
                  className="flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-[2px] rounded-bl-[7px]"
                  style={{
                    background: palette.accent,
                    color: palette.onAccent,
                  }}
                >
                  <Mail size={11} strokeWidth={2.5} aria-hidden="true" />
                </span>
              </div>
            ) : null}

            {data.website ? (
              <div className="flex items-center gap-2">
                <span
                  className="text-[11.5px] font-extrabold uppercase tracking-[0.03em]"
                  style={{ color: palette.text }}
                >
                  {data.website}
                </span>
                <span
                  className="flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-[2px] rounded-bl-[7px]"
                  style={{
                    background: palette.accent,
                    color: palette.onAccent,
                  }}
                >
                  <Globe size={11} strokeWidth={2.5} aria-hidden="true" />
                </span>
              </div>
            ) : null}

            {config.visibility.showAddress && data.addressText ? (
              <div
                className={`flex items-center gap-2 ${
                  hasQr ? "max-w-[232px]" : "max-w-[312px]"
                }`}
              >
                <span
                  className="truncate text-right text-[9.75px] font-bold uppercase leading-tight tracking-[0.01em]"
                  style={{ color: palette.muted }}
                >
                  {data.addressText}
                </span>
                <span
                  className="flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-[2px] rounded-bl-[7px]"
                  style={{
                    background: palette.accent,
                    color: palette.onAccent,
                  }}
                >
                  <MapPin size={11} strokeWidth={2.5} aria-hidden="true" />
                </span>
              </div>
            ) : null}
          </div>

          <div className="mt-3 flex items-center gap-2.5">
            {config.brand.logoUrl ? (
              <BrochureLogoImg
                src={config.brand.logoUrl}
                alt={`Logo ${data.brandName}`}
                baseHeight={28}
                maxWidth={96}
                maxHeight={52}
                scale={config.brand.logoScale ?? 1}
              />
            ) : (
              <span
                className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[2px]"
                style={{
                  background: palette.accent,
                  color: palette.onAccent,
                }}
              >
                <svg
                  viewBox="0 0 24 24"
                  width={16}
                  height={16}
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M4 11.5L12 5L20 11.5V19.5H14.5V14H9.5V19.5H4V11.5Z" />
                </svg>
              </span>
            )}
            <span
              className="max-w-[210px] truncate text-[20px] font-black uppercase leading-none tracking-tight"
              style={{ color: palette.primary }}
            >
              {data.brandName}
            </span>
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
      {/* Top-left hatch hint */}
      <line
        x1="6"
        y1="6"
        x2="38"
        y2="6"
        stroke="#3D5941"
        strokeWidth="1"
        strokeDasharray="2 1.5"
      />
      {/* Top-left 3-line headline */}
      <rect x="6" y="10" width="36" height="6.5" fill="#3D5941" />
      <rect x="6" y="18.5" width="30" height="6.5" fill="#FF635B" />
      <rect x="6" y="27" width="34" height="6.5" fill="#FF635B" />
      {/* Top-right backing + surface square + curved interior photo */}
      <rect x="74" y="0" width="26" height="31" fill="#3D5941" />
      <rect x="84" y="36" width="13" height="13" fill="#F0F1EF" />
      <path d="M58,12 H76 A18,18 0 0 1 94,30 V44 H58 Z" fill="#C4D3C6" />
      {/* Small coral quarter-circle */}
      <path d="M43,43 A7,7 0 0 1 50,36 V43 Z" fill="#FF635B" />
      {/* Mid-left coral hatch + main exterior hero */}
      <rect x="0" y="42" width="18" height="20" fill="#FF635B" opacity="0.28" />
      <rect x="6" y="45" width="52" height="36" fill="#CBD5CC" />
      {/* Mid-right tagline + coral price card + seamless 16px concave swoop */}
      <rect x="61" y="50" width="28" height="3" fill="#3D5941" />
      <rect x="61" y="55" width="22" height="3" fill="#3D5941" />
      <path d="M58,65 H88 A7,7 0 0 1 95,72 V81 H58 Z" fill="#FF635B" />
      <path d="M58,65 A16,16 0 0 1 42,81 H58 Z" fill="#FF635B" />
      <path d="M94,81 H100 V89 A6,6 0 0 1 94,83 Z" fill="#3D5941" />
      {/* Lower-mid 2-column split */}
      <rect x="6" y="88" width="26" height="3.5" fill="#FF635B" />
      <rect x="6" y="95" width="22" height="2.5" fill="#D5DDD6" />
      <rect x="6" y="100" width="22" height="2.5" fill="#D5DDD6" />
      <rect x="6" y="105" width="22" height="2.5" fill="#D5DDD6" />
      <rect x="33" y="95" width="22" height="2.5" fill="#D5DDD6" />
      <rect x="33" y="100" width="22" height="2.5" fill="#D5DDD6" />
      <rect x="33" y="105" width="22" height="2.5" fill="#D5DDD6" />
      <line
        x1="62"
        y1="88"
        x2="62"
        y2="114"
        stroke="#3D5941"
        strokeWidth="0.8"
        opacity="0.7"
      />
      <rect x="66" y="88" width="20" height="3.5" fill="#FF635B" />
      <rect x="66" y="95" width="28" height="16" fill="#F0F1EF" />
      {/* Footer */}
      <path d="M0,120 H18 A6,6 0 0 1 24,126 V131 H0 Z" fill="#F0F1EF" />
      <path d="M52,137 H62 A4,4 0 0 1 66,141 H52 Z" fill="#FF635B" />
      <path d="M0,130 H47 A11,11 0 0 1 58,141 H0 Z" fill="#3D5941" />
      <rect x="68" y="123" width="26" height="2.5" fill="#D5DDD6" />
      <rect x="72" y="127.5" width="22" height="2.5" fill="#D5DDD6" />
      <rect x="72" y="133" width="4" height="4" rx="1" fill="#FF635B" />
      <rect x="78" y="133.5" width="16" height="3" fill="#3D5941" />
    </svg>
  );
}
