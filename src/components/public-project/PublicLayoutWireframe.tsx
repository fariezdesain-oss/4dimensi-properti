"use client";

import type { PublicProjectLayoutId } from "@/lib/public-project-layouts";

export function PublicLayoutWireframe({
  layoutId,
}: {
  layoutId: PublicProjectLayoutId;
}) {
  switch (layoutId) {
    case "portal_modern":
      return (
        <svg
          viewBox="0 0 120 76"
          className="w-full h-auto rounded-md border border-black/10 bg-[#F9F8F4]"
          aria-hidden="true"
        >
          <rect x="6" y="6" width="44" height="4" rx="2" fill="#18342A" />
          <rect x="6" y="13" width="66" height="24" rx="3" fill="#2D6A4F" />
          <rect x="75" y="13" width="39" height="11" rx="2.5" fill="#52B788" />
          <rect x="75" y="26" width="39" height="11" rx="2.5" fill="#40916C" />
          <rect x="6" y="41" width="66" height="11" rx="2.5" fill="#FFFFFF" stroke="#E2DED4" />
          <rect x="6" y="55" width="66" height="15" rx="2.5" fill="#FFFFFF" stroke="#E2DED4" />
          <rect x="75" y="41" width="39" height="22" rx="3" fill="#FFFFFF" stroke="#134E3A" strokeWidth="1.2" />
          <rect x="79" y="56" width="31" height="4" rx="1.5" fill="#134E3A" />
        </svg>
      );
    case "editorial_luxury":
      return (
        <svg
          viewBox="0 0 120 76"
          className="w-full h-auto rounded-md border border-black/10 bg-[#FAF9F6]"
          aria-hidden="true"
        >
          <rect x="6" y="6" width="108" height="28" rx="4" fill="#1F3B30" />
          <rect x="12" y="25" width="36" height="4" rx="1.5" fill="#FFFFFF" />
          <rect x="6" y="37" width="108" height="6" rx="2" fill="#EFECE4" />
          <rect x="6" y="46" width="68" height="24" rx="2.5" fill="#FFFFFF" stroke="#E5E1D8" />
          <rect x="77" y="46" width="37" height="16" rx="2.5" fill="#FFFFFF" stroke="#18342A" />
          <rect x="81" y="56" width="29" height="3.5" rx="1.5" fill="#134E3A" />
        </svg>
      );
    case "compact_split":
      return (
        <svg
          viewBox="0 0 120 76"
          className="w-full h-auto rounded-md border border-black/10 bg-[#F8F7F3]"
          aria-hidden="true"
        >
          <rect x="6" y="6" width="62" height="24" rx="3" fill="#2D6A4F" />
          <rect x="6" y="32" width="14" height="8" rx="1.5" fill="#95D5B2" />
          <rect x="22" y="32" width="14" height="8" rx="1.5" fill="#74C69D" />
          <rect x="38" y="32" width="14" height="8" rx="1.5" fill="#52B788" />
          <rect x="71" y="6" width="43" height="34" rx="3" fill="#FFFFFF" stroke="#134E3A" strokeWidth="1.2" />
          <rect x="75" y="31" width="35" height="5" rx="1.5" fill="#134E3A" />
          <rect x="6" y="44" width="108" height="11" rx="2.5" fill="#FFFFFF" stroke="#E2DED4" />
          <rect x="6" y="58" width="52" height="12" rx="2.5" fill="#FFFFFF" stroke="#E2DED4" />
          <rect x="62" y="58" width="52" height="12" rx="2.5" fill="#FFFFFF" stroke="#E2DED4" />
        </svg>
      );
    case "architectural_bento":
      return (
        <svg
          viewBox="0 0 120 76"
          className="w-full h-auto rounded-md border border-black/10 bg-[#F8F7F4]"
          aria-hidden="true"
        >
          <rect x="6" y="6" width="58" height="28" rx="3" fill="#2D6A4F" />
          <rect x="67" y="6" width="47" height="28" rx="3" fill="#FFFFFF" stroke="#134E3A" strokeWidth="1.2" />
          <rect x="71" y="25" width="39" height="5" rx="1.5" fill="#134E3A" />
          <rect x="6" y="37" width="34" height="13" rx="2.5" fill="#FFFFFF" stroke="#E2DED4" />
          <rect x="43" y="37" width="34" height="13" rx="2.5" fill="#FFFFFF" stroke="#E2DED4" />
          <rect x="80" y="37" width="34" height="13" rx="2.5" fill="#FFFFFF" stroke="#E2DED4" />
          <rect x="6" y="53" width="60" height="17" rx="2.5" fill="#FFFFFF" stroke="#E2DED4" />
          <rect x="69" y="53" width="45" height="17" rx="2.5" fill="#FFFFFF" stroke="#E2DED4" />
        </svg>
      );
    case "zillow_premier":
      return (
        <svg
          viewBox="0 0 120 76"
          className="w-full h-auto rounded-md border border-black/10 bg-[#F9F9F7]"
          aria-hidden="true"
        >
          <rect x="6" y="6" width="68" height="26" rx="3" fill="#2D6A4F" />
          <rect x="77" y="6" width="37" height="12" rx="2.5" fill="#52B788" />
          <rect x="77" y="20" width="37" height="12" rx="2.5" fill="#40916C" />
          <rect x="6" y="36" width="68" height="13" rx="2.5" fill="#FFFFFF" stroke="#E2DED4" />
          <rect x="6" y="52" width="68" height="18" rx="2.5" fill="#FFFFFF" stroke="#E2DED4" />
          <rect x="77" y="36" width="37" height="22" rx="3" fill="#134E3A" />
          <rect x="81" y="50" width="29" height="4" rx="1.5" fill="#FFFFFF" />
        </svg>
      );
    case "warm_tropical":
      return (
        <svg
          viewBox="0 0 120 76"
          className="w-full h-auto rounded-md border border-black/10 bg-[#F6F3EC]"
          aria-hidden="true"
        >
          <rect x="6" y="6" width="50" height="4" rx="2" fill="#2A241E" />
          <rect x="6" y="13" width="108" height="22" rx="4" fill="#3B6E52" />
          <rect x="6" y="37" width="24" height="6" rx="1.5" fill="#95D5B2" />
          <rect x="33" y="37" width="24" height="6" rx="1.5" fill="#74C69D" />
          <rect x="60" y="37" width="24" height="6" rx="1.5" fill="#52B788" />
          <rect x="6" y="46" width="66" height="24" rx="3" fill="#FFFFFF" stroke="#E6DEC8" />
          <rect x="75" y="46" width="39" height="24" rx="3" fill="#FFFFFF" stroke="#E6DEC8" />
          <rect x="75" y="46" width="39" height="3" rx="1" fill="#134E3A" />
          <rect x="79" y="61" width="31" height="4.5" rx="1.5" fill="#134E3A" />
        </svg>
      );
  }
}
