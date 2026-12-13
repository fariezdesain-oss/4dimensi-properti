import type { SVGProps } from "react";

interface BrandLogoMarkProps extends SVGProps<SVGSVGElement> {
  size?: number;
}

export function BrandLogoMark({
  size = 32,
  className,
  ...props
}: BrandLogoMarkProps) {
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
      <rect width="64" height="64" rx="15" fill="#0F294A" />
      <rect x="40.5" y="15.5" width="5" height="9" rx="1.4" fill="#FFFFFF" />
      <path
        d="M12.5 28.5L32 13L51.5 28.5"
        stroke="#FFFFFF"
        strokeWidth="4.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="20" y="29" width="10.5" height="10.5" rx="2.6" fill="#FFFFFF" />
      <rect x="33.5" y="29" width="10.5" height="10.5" rx="2.6" fill="#FFFFFF" />
      <rect x="20" y="42.5" width="10.5" height="10.5" rx="2.6" fill="#FFFFFF" />
      <rect x="33.5" y="42.5" width="10.5" height="10.5" rx="2.6" fill="#EA580C" />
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
      <BrandLogoMark size={size} className="shrink-0" />
      <span
        style={{
          fontFamily: "var(--vk-font-display)",
          fontSize: size >= 34 ? "18px" : "16px",
          fontWeight: 800,
          letterSpacing: "-0.02em",
          color: inverted ? "#FFFFFF" : "var(--vk-color-text)",
          lineHeight: 1.15,
        }}
      >
        Data Properti
      </span>
    </span>
  );
}

