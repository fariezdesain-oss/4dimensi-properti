import type { SVGProps } from "react";

interface BrandLogoMarkProps extends SVGProps<SVGSVGElement> {
  size?: number;
  inverted?: boolean;
}

export function BrandLogoMark({
  size = 32,
  inverted = false,
  className,
  ...props
}: BrandLogoMarkProps) {
  const bgFill = inverted ? "#F5F2EC" : "#182720";
  const borderStroke = inverted
    ? "rgba(24, 39, 32, 0.12)"
    : "rgba(250, 248, 245, 0.14)";
  const houseStroke = inverted ? "#182720" : "#FAF8F5";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <rect width="64" height="64" rx="12" fill={bgFill} />
      <rect
        x="1.5"
        y="1.5"
        width="61"
        height="61"
        rx="10.5"
        stroke={borderStroke}
        strokeWidth="1"
      />
      <path
        d="M7 56V22L32 7L57 22V56"
        stroke={houseStroke}
        strokeWidth="5.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M19 56V32H45V56"
        stroke="#C89B54"
        strokeWidth="5.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="32" cy="21.5" r="4.2" fill="#C89B54" />
    </svg>
  );
}

interface BrandLogoProps {
  size?: number;
  inverted?: boolean;
  className?: string;
}

export function BrandLogo({
  size = 30,
  inverted = false,
  className = "",
}: BrandLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <BrandLogoMark size={size} inverted={inverted} className="shrink-0" />
      <span
        style={{
          fontFamily: "var(--vk-font-display)",
          fontSize: size >= 34 ? "19px" : "17px",
          fontWeight: 700,
          letterSpacing: "-0.02em",
          color: inverted ? "#F5F2EC" : "var(--vk-color-text)",
          lineHeight: 1.15,
        }}
      >
        Data Properti
      </span>
    </span>
  );
}
