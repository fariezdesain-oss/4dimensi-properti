import type { HTMLAttributes } from "react";

interface BrandLogoMarkProps extends HTMLAttributes<HTMLSpanElement> {
  size?: number;
  inverted?: boolean;
}

export function BrandLogoMark({
  size = 32,
  inverted = false,
  className = "",
  style,
  ...props
}: BrandLogoMarkProps) {
  const renderSize = Math.round(size * 1.18);

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center ${className}`}
      style={{
        width: renderSize,
        height: renderSize,
        ...style,
      }}
      aria-hidden="true"
      {...props}
    >
      {inverted ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src="/icons/logo-mark.png"
          alt=""
          width={renderSize}
          height={renderSize}
          className="block h-full w-full object-contain"
          style={{
            filter:
              "brightness(1.06) contrast(1.05) drop-shadow(0 1px 2px rgba(0, 0, 0, 0.4))",
          }}
        />
      ) : (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/logo-mark-light.png"
            alt=""
            width={renderSize}
            height={renderSize}
            className="dp-brand-logo-light h-full w-full object-contain"
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/logo-mark.png"
            alt=""
            width={renderSize}
            height={renderSize}
            className="dp-brand-logo-dark h-full w-full object-contain"
          />
        </>
      )}
    </span>
  );
}

interface BrandLogoProps {
  size?: number;
  inverted?: boolean;
  stacked?: boolean;
  className?: string;
}

export function BrandLogo({
  size = 30,
  inverted = false,
  stacked = false,
  className = "",
}: BrandLogoProps) {
  const subClass = `dp-brand-wordmark-sub${
    inverted ? " dp-brand-wordmark-sub--inverted" : ""
  }`;
  const mainColor = inverted ? "#F5F2EC" : "var(--vk-color-text)";

  return (
    <span
      className={`inline-flex max-w-full min-w-0 select-none items-center gap-2 ${className}`}
    >
      <BrandLogoMark size={size} inverted={inverted} className="shrink-0" />
      {stacked ? (
        <span className="flex min-w-0 flex-col leading-none">
          <span
            style={{
              fontFamily: "var(--vk-font-display)",
              fontSize: "15.5px",
              fontWeight: 700,
              letterSpacing: "-0.02em",
              color: mainColor,
              lineHeight: 1.05,
              whiteSpace: "nowrap",
            }}
          >
            4Dimensi
          </span>
          <span
            className={subClass}
            style={{
              fontSize: "9.5px",
              letterSpacing: "0.16em",
              textTransform: "uppercase",
              lineHeight: 1.1,
              marginTop: "3px",
              whiteSpace: "nowrap",
            }}
          >
            Properti
          </span>
        </span>
      ) : (
        <span
          className="min-w-0"
          style={{
            fontFamily: "var(--vk-font-display)",
            fontSize: size >= 34 ? "18px" : "15.5px",
            fontWeight: 700,
            letterSpacing: "-0.02em",
            color: mainColor,
            lineHeight: 1.1,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          <span>4Dimensi</span>{" "}
          <span className={subClass}>Properti</span>
        </span>
      )}
    </span>
  );
}
