"use client";

import type { PublicCatalogLayoutId } from "@/lib/public-catalog-layouts";

interface PublicCatalogWireframeProps {
  layoutId: PublicCatalogLayoutId;
}

export function PublicCatalogWireframe({
  layoutId,
}: PublicCatalogWireframeProps) {
  switch (layoutId) {
    case "signature_gallery":
      return (
        <svg
          viewBox="0 0 180 88"
          fill="none"
          aria-hidden="true"
          className="w-full h-auto rounded-lg"
        >
          <rect width="180" height="88" rx="6" fill="#FAF8F5" />
          <rect x="10" y="9" width="58" height="6" rx="3" fill="#0F5132" />
          <rect x="10" y="18" width="90" height="4" rx="2" fill="#D7D0C5" />
          <rect x="10" y="28" width="160" height="24" rx="5" fill="#0F5132" fillOpacity="0.18" />
          <rect x="10" y="28" width="96" height="24" rx="5" fill="#0F5132" />
          <rect x="112" y="34" width="46" height="4" rx="2" fill="#171412" />
          <rect x="112" y="42" width="32" height="5" rx="2.5" fill="#0F5132" />
          <rect x="10" y="57" width="77" height="24" rx="4" fill="#FFFFFF" stroke="#E4DFD6" />
          <rect x="10" y="57" width="77" height="12" rx="4" fill="#467A61" />
          <rect x="93" y="57" width="77" height="24" rx="4" fill="#FFFFFF" stroke="#E4DFD6" />
          <rect x="93" y="57" width="77" height="12" rx="4" fill="#63967C" />
        </svg>
      );

    case "obsidian_prestige":
      return (
        <svg
          viewBox="0 0 180 88"
          fill="none"
          aria-hidden="true"
          className="w-full h-auto rounded-lg"
        >
          <rect width="180" height="88" rx="6" fill="#12110F" />
          <rect x="10" y="9" width="160" height="20" rx="5" fill="#1C1A17" stroke="#332E27" />
          <rect x="18" y="15" width="54" height="5" rx="2.5" fill="#F5F2EC" />
          <rect x="128" y="14" width="34" height="9" rx="4.5" fill="#D9A85B" />
          <rect x="10" y="35" width="77" height="44" rx="5" fill="#1B1916" stroke="#322D25" />
          <rect x="14" y="39" width="69" height="22" rx="3" fill="#2E3B34" />
          <rect x="16" y="66" width="42" height="4" rx="2" fill="#F5F2EC" />
          <rect x="16" y="72" width="28" height="3.5" rx="1.75" fill="#D9A85B" />
          <rect x="93" y="35" width="77" height="44" rx="5" fill="#1B1916" stroke="#322D25" />
          <rect x="97" y="39" width="69" height="22" rx="3" fill="#3A3124" />
          <rect x="99" y="66" width="46" height="4" rx="2" fill="#F5F2EC" />
          <rect x="99" y="72" width="28" height="3.5" rx="1.75" fill="#D9A85B" />
        </svg>
      );

    case "compact_portal":
      return (
        <svg
          viewBox="0 0 180 88"
          fill="none"
          aria-hidden="true"
          className="w-full h-auto rounded-lg"
        >
          <rect width="180" height="88" rx="6" fill="#F5F6F5" />
          <rect x="10" y="8" width="160" height="12" rx="4" fill="#FFFFFF" stroke="#DCE0DC" />
          <rect x="16" y="12" width="44" height="4" rx="2" fill="#C4CBC5" />
          <rect x="128" y="11" width="36" height="6" rx="3" fill="#0F5132" />
          <rect x="10" y="25" width="160" height="26" rx="4" fill="#FFFFFF" stroke="#DCE0DC" />
          <rect x="13" y="28" width="46" height="20" rx="3" fill="#3C745A" />
          <rect x="65" y="31" width="52" height="4" rx="2" fill="#171412" />
          <rect x="65" y="38" width="36" height="3.5" rx="1.75" fill="#9AA39C" />
          <rect x="132" y="34" width="31" height="8" rx="3" fill="#0F5132" />
          <rect x="10" y="56" width="160" height="26" rx="4" fill="#FFFFFF" stroke="#DCE0DC" />
          <rect x="13" y="59" width="46" height="20" rx="3" fill="#5D8C75" />
          <rect x="65" y="62" width="58" height="4" rx="2" fill="#171412" />
          <rect x="65" y="69" width="34" height="3.5" rx="1.75" fill="#9AA39C" />
          <rect x="132" y="65" width="31" height="8" rx="3" fill="#0F5132" />
        </svg>
      );

    case "editorial_magazine":
      return (
        <svg
          viewBox="0 0 180 88"
          fill="none"
          aria-hidden="true"
          className="w-full h-auto rounded-lg"
        >
          <rect width="180" height="88" rx="6" fill="#F6F1E7" />
          <rect x="52" y="8" width="76" height="5" rx="2.5" fill="#171412" />
          <line x1="20" y1="18" x2="160" y2="18" stroke="#D8CFBE" />
          <rect x="14" y="24" width="76" height="26" rx="3" fill="#1F4F3B" />
          <text x="98" y="34" fill="#8A5A1E" fontSize="9" fontWeight="700" fontFamily="serif">01</text>
          <rect x="98" y="38" width="58" height="4" rx="2" fill="#171412" />
          <rect x="98" y="45" width="44" height="3" rx="1.5" fill="#A99E8D" />
          <rect x="90" y="56" width="76" height="26" rx="3" fill="#476F5D" />
          <text x="14" y="66" fill="#8A5A1E" fontSize="9" fontWeight="700" fontFamily="serif">02</text>
          <rect x="14" y="70" width="58" height="4" rx="2" fill="#171412" />
          <rect x="14" y="77" width="46" height="3" rx="1.5" fill="#A99E8D" />
        </svg>
      );

    case "emerald_bento":
      return (
        <svg
          viewBox="0 0 180 88"
          fill="none"
          aria-hidden="true"
          className="w-full h-auto rounded-lg"
        >
          <rect width="180" height="88" rx="6" fill="#F5F4F0" />
          <rect x="10" y="8" width="104" height="24" rx="5" fill="#0F5132" />
          <circle cx="24" cy="20" r="6" fill="#D9A85B" />
          <rect x="35" y="15" width="46" height="4.5" rx="2" fill="#FFFFFF" />
          <rect x="35" y="22" width="32" height="3" rx="1.5" fill="#A7F3D0" />
          <rect x="119" y="8" width="51" height="24" rx="5" fill="#171412" />
          <rect x="127" y="14" width="18" height="8" rx="2" fill="#FFFFFF" />
          <rect x="149" y="14" width="13" height="8" rx="2" fill="#6EE7B7" />
          <rect x="10" y="38" width="50" height="42" rx="4" fill="#FFFFFF" stroke="#E2DDD4" />
          <rect x="10" y="38" width="50" height="20" rx="4" fill="#3D765C" />
          <rect x="65" y="38" width="50" height="42" rx="4" fill="#FFFFFF" stroke="#E2DDD4" />
          <rect x="65" y="38" width="50" height="20" rx="4" fill="#598E75" />
          <rect x="120" y="38" width="50" height="42" rx="4" fill="#FFFFFF" stroke="#E2DDD4" />
          <rect x="120" y="38" width="50" height="20" rx="4" fill="#74A38C" />
        </svg>
      );

    case "warm_resort":
    default:
      return (
        <svg
          viewBox="0 0 180 88"
          fill="none"
          aria-hidden="true"
          className="w-full h-auto rounded-lg"
        >
          <rect width="180" height="88" rx="6" fill="#F8F4EC" />
          <rect x="10" y="9" width="64" height="6" rx="3" fill="#171412" />
          <rect x="10" y="20" width="28" height="8" rx="4" fill="#8A5A1E" />
          <rect x="42" y="20" width="32" height="8" rx="4" fill="#EDE4D5" />
          <rect x="78" y="20" width="28" height="8" rx="4" fill="#EDE4D5" />
          <rect x="10" y="34" width="77" height="46" rx="5" fill="#FFFFFF" stroke="#E5DAC8" />
          <rect x="14" y="38" width="69" height="21" rx="4" fill="#6F8C78" />
          <rect x="16" y="64" width="44" height="4" rx="2" fill="#8A5A1E" />
          <rect x="16" y="71" width="30" height="5" rx="2.5" fill="#0F5132" />
          <rect x="50" y="71" width="31" height="5" rx="2.5" fill="#EDE4D5" />
          <rect x="93" y="34" width="77" height="46" rx="5" fill="#FFFFFF" stroke="#E5DAC8" />
          <rect x="97" y="38" width="69" height="21" rx="4" fill="#907E62" />
          <rect x="99" y="64" width="44" height="4" rx="2" fill="#8A5A1E" />
          <rect x="99" y="71" width="30" height="5" rx="2.5" fill="#0F5132" />
          <rect x="133" y="71" width="31" height="5" rx="2.5" fill="#EDE4D5" />
        </svg>
      );
  }
}
