import type { HousingType } from "@/lib/format";

interface ProjectCoverArtworkProps {
  housingType: HousingType;
  status: "active" | "sold_out";
  name: string;
  coverUrl?: string | null;
  fill?: boolean;
  forceLight?: boolean;
}

export function ProjectCoverArtwork({
  housingType,
  status,
  name,
  coverUrl,
  fill = false,
  forceLight = false,
}: ProjectCoverArtworkProps) {
  const mediaClass = fill ? "bento-media h-full w-full !aspect-auto !rounded-none" : "bento-media";
  if (coverUrl) {
    return (
      <div className={mediaClass}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={coverUrl}
          alt={`Foto sampul ${name}`}
          width={640}
          height={400}
          loading="lazy"
        />
      </div>
    );
  }

  if (status === "sold_out") {
    return (
      <div
        className={mediaClass}
        role="img"
        aria-label={`Ilustrasi tampak depan ${name}`}
        style={{
          background: forceLight ? "#FDECEC" : "var(--vk-color-danger-soft)",
        }}
      >
        <svg viewBox="0 0 640 400" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path
            d="M80 316H560"
            stroke={forceLight ? "#B91C1C" : "var(--vk-color-danger-text)"}
            strokeOpacity="0.35"
            strokeWidth="2"
          />
          <path
            d="M172 316V188L320 112L468 188V316"
            stroke={forceLight ? "#B91C1C" : "var(--vk-color-danger-text)"}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <rect
            x="286"
            y="224"
            width="68"
            height="92"
            rx="4"
            stroke={forceLight ? "#B91C1C" : "var(--vk-color-danger-text)"}
            strokeWidth="2.5"
          />
          <path
            d="M250 156L390 276"
            stroke={forceLight ? "#B91C1C" : "var(--vk-color-danger-text)"}
            strokeOpacity="0.45"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
      </div>
    );
  }

  if (housingType === "komersil" || housingType === "campuran") {
    return (
      <div
        className={mediaClass}
        role="img"
        aria-label={`Ilustrasi tampak depan ${name}`}
        style={{
          background: forceLight ? "#F8F4EC" : "var(--vk-color-accent-soft)",
        }}
      >
        <svg viewBox="0 0 640 400" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path
            d="M72 316H568"
            stroke={forceLight ? "#7A4E16" : "var(--vk-color-accent-text)"}
            strokeOpacity="0.35"
            strokeWidth="2"
          />
          <rect
            x="140"
            y="124"
            width="216"
            height="192"
            stroke={forceLight ? "#7A4E16" : "var(--vk-color-accent-text)"}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <rect
            x="356"
            y="174"
            width="144"
            height="142"
            stroke="var(--vk-color-primary-text)"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path
            d="M126 124H372"
            stroke="var(--vk-color-accent-text)"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <rect
            x="176"
            y="162"
            width="58"
            height="46"
            stroke="var(--vk-color-accent-text)"
            strokeWidth="2.5"
          />
          <rect
            x="262"
            y="162"
            width="58"
            height="46"
            stroke="var(--vk-color-accent-text)"
            strokeWidth="2.5"
          />
          <rect
            x="394"
            y="224"
            width="68"
            height="92"
            fill="var(--vk-color-primary-soft)"
            stroke="var(--vk-color-primary-text)"
            strokeWidth="2.5"
          />
        </svg>
      </div>
    );
  }

  return (
    <div
      className="bento-media"
      role="img"
      aria-label={`Ilustrasi tampak depan ${name}`}
      style={{ background: "var(--vk-color-primary-soft)" }}
    >
      <svg viewBox="0 0 640 400" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path
          d="M72 316H568"
          stroke="var(--vk-color-primary-text)"
          strokeOpacity="0.35"
          strokeWidth="2"
        />
        <path
          d="M144 316V186L320 98L496 186V316"
          stroke="var(--vk-color-primary-text)"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path
          d="M112 194L320 90L528 194"
          stroke="var(--vk-color-accent-text)"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect
          x="284"
          y="222"
          width="72"
          height="94"
          fill="var(--vk-color-surface)"
          stroke="var(--vk-color-primary-text)"
          strokeWidth="2.5"
        />
        <rect
          x="184"
          y="214"
          width="64"
          height="46"
          stroke="var(--vk-color-primary-text)"
          strokeWidth="2.5"
        />
        <rect
          x="392"
          y="214"
          width="64"
          height="46"
          stroke="var(--vk-color-primary-text)"
          strokeWidth="2.5"
        />
      </svg>
    </div>
  );
}
