"use client";

import { useId } from "react";
import type { OverlayDisplayPhase } from "@/lib/global-loader";

export function BrandLogoMarkAnimated({
  size = 68,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  const rawId = useId();
  const gradId = `dp-logo-loader-grad-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  return (
    <span
      className={`dp-logo-loader-wrap inline-flex shrink-0 items-center justify-center ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 100 100"
        width={size}
        height={size}
        fill="none"
        overflow="visible"
        className="block"
      >
        <defs>
          <linearGradient
            id={gradId}
            gradientUnits="userSpaceOnUse"
            x1="8"
            y1="94"
            x2="92"
            y2="8"
          >
            <stop offset="0%" stopColor="#764C18" />
            <stop offset="38%" stopColor="#C69544" />
            <stop offset="68%" stopColor="#F2D391" />
            <stop offset="100%" stopColor="#8A5C20" />
          </linearGradient>
        </defs>
        <g
          stroke={`url(#${gradId})`}
          strokeWidth={5.2}
          strokeLinecap="square"
          strokeLinejoin="miter"
        >
          {/* Tahap 1: Fondasi, dinding kiri, pilar pintu, dan dinding kanan */}
          <path pathLength={100} className="dp-logo-stroke-1" d="M 8 93 H 92" />
          <path pathLength={100} className="dp-logo-stroke-1" d="M 19 93 V 71" />
          <path
            pathLength={100}
            className="dp-logo-stroke-1"
            strokeWidth={6.5}
            d="M 35 93 V 78"
          />
          <path pathLength={100} className="dp-logo-stroke-1" d="M 81 93 V 42" />
          {/* Tahap 2: Atap luar, cerobong, dan lis atap kiri */}
          <path
            pathLength={100}
            className="dp-logo-stroke-2"
            d="M 81 42 H 93 L 81 31 V 15 H 71 V 24 L 55 9 L 5 62 L 10 71 H 45"
          />
          {/* Tahap 3: Monogram angka "4" dan garis tengah */}
          <path pathLength={100} className="dp-logo-stroke-3" d="M 45 93 V 71" />
          <path
            pathLength={100}
            className="dp-logo-stroke-3"
            d="M 56 93 V 71 H 81"
          />
          <path
            pathLength={100}
            className="dp-logo-stroke-3"
            d="M 20 60 L 56 22 V 60 H 81"
          />
          <path
            pathLength={100}
            className="dp-logo-stroke-3"
            d="M 20 60 H 45 V 48"
          />
        </g>
      </svg>
    </span>
  );
}

export function BrandLogoOverlay({
  phase,
  label = "Memuat halaman...",
}: {
  phase: OverlayDisplayPhase;
  label?: string;
}) {
  if (phase === "hidden") return null;

  return (
    <div
      className="dp-global-loader-overlay no-print"
      data-state={phase}
      role="status"
      aria-live="polite"
      aria-busy={phase === "open"}
    >
      <BrandLogoMarkAnimated size={68} />
      <p className="m-0 px-4 text-center text-[13px] font-semibold tracking-[0.01em]">
        {label}
      </p>
    </div>
  );
}
