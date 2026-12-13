"use client";

import { BrandLogo } from "@/components/brand/BrandLogo";
import { RevealCard, SplitWordsHeading } from "@/components/motion";

interface AuthHeroCardProps {
  heading: string;
  description: string;
  highlights: Array<{ label: string; value: string }>;
}

export function AuthHeroCard({
  heading,
  description,
  highlights,
}: AuthHeroCardProps) {
  return (
    <RevealCard className="bento-tile bento-tile--ink" spotlight>
      <BrandLogo size={34} inverted />

      <div
        className="cine-stage"
        role="img"
        aria-label="Ilustrasi alur kerja Data Properti: Katalog Perumahan, Update Stok 1 Ketukan, dan Sinkronisasi Jalur MCP AI"
      >
        <svg
          viewBox="0 0 420 296"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <radialGradient id="skyM" cx="50%" cy="28%" r="65%">
              <stop offset="0%" stopColor="#60A5FA" stopOpacity="0.38" />
              <stop offset="70%" stopColor="#1E3A8A" stopOpacity="0" />
            </radialGradient>
            <linearGradient
              id="gndM"
              x1="20"
              y1="140"
              x2="400"
              y2="250"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#1D4ED8" />
              <stop offset="100%" stopColor="#0F294A" />
            </linearGradient>
            <linearGradient id="rfGrnM" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#4ADE80" />
              <stop offset="100%" stopColor="#15803D" />
            </linearGradient>
            <linearGradient id="rfOrgM" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FB923C" />
              <stop offset="100%" stopColor="#EA580C" />
            </linearGradient>
            <linearGradient id="wlFM" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#DBEAFE" />
            </linearGradient>
            <linearGradient id="wlSM" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#BFDBFE" />
              <stop offset="100%" stopColor="#93C5FD" />
            </linearGradient>
            <linearGradient id="beamM" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#4ADE80" />
              <stop offset="55%" stopColor="#60A5FA" />
              <stop offset="100%" stopColor="#FB923C" />
            </linearGradient>
          </defs>

          <rect width="420" height="296" fill="url(#skyM)" />
          <ellipse
            cx="210"
            cy="140"
            rx="180"
            ry="74"
            fill="rgba(96,165,250,0.16)"
            className="cine-cam-glow"
          />
          <path
            d="M18 196C120 156 290 156 402 196"
            stroke="rgba(191,219,254,0.18)"
            strokeWidth="1.5"
          />
          <path
            d="M18 196C120 156 290 156 402 196"
            stroke="url(#beamM)"
            strokeWidth="2.5"
            strokeLinecap="round"
            className="cine-bridge"
          />

          <g className="cine-act-1">
            <polygon
              points="210,104 388,172 210,238 32,172"
              fill="url(#gndM)"
              stroke="rgba(147,197,253,0.34)"
              strokeWidth="1.2"
            />
            <polygon
              points="96,148 250,206 230,214 76,156"
              fill="rgba(255,255,255,0.08)"
            />
            <polygon
              points="104,114 156,134 156,178 104,158"
              fill="url(#wlSM)"
            />
            <polygon
              points="156,134 210,113 210,157 156,178"
              fill="url(#wlFM)"
            />
            <polygon
              points="98,114 156,82 216,113 156,136"
              fill="url(#rfGrnM)"
            />
            <polygon
              points="168,142 182,136 182,154 168,160"
              fill="#FB923C"
            />
            <polygon
              points="188,134 202,128 202,146 188,152"
              fill="#EA580C"
            />
            <polygon
              points="214,138 266,158 266,204 214,184"
              fill="url(#wlSM)"
            />
            <polygon
              points="266,158 322,137 322,183 266,204"
              fill="url(#wlFM)"
            />
            <polygon
              points="208,138 266,104 328,137 266,160"
              fill="url(#rfOrgM)"
            />
            <polygon
              points="280,168 296,162 296,180 280,186"
              fill="#15803D"
            />
            <rect
              x="208"
              y="18"
              width="192"
              height="64"
              rx="14"
              fill="rgba(15,41,74,0.88)"
              stroke="rgba(134,239,172,0.6)"
              strokeWidth="1.2"
            />
            <rect x="222" y="31" width="6" height="38" rx="3" fill="#4ADE80" />
            <text
              x="238"
              y="42"
              fill="#86EFAC"
              fontSize="8.5"
              fontFamily="Inter, sans-serif"
              fontWeight="700"
              letterSpacing="0.06em"
            >
              01 · MASTERPLAN
            </text>
            <text
              x="238"
              y="58"
              fill="#FFFFFF"
              fontSize="12.5"
              fontFamily="Plus Jakarta Sans, sans-serif"
              fontWeight="800"
            >
              Satu Sumber Data
            </text>
            <text
              x="238"
              y="72"
              fill="#DBEAFE"
              fontSize="9.5"
              fontFamily="Inter, sans-serif"
            >
              Developer · Daerah · Jenis
            </text>
          </g>

          <g className="cine-act-2">
            <rect
              x="28"
              y="28"
              width="174"
              height="202"
              rx="20"
              fill="rgba(15,41,74,0.9)"
              stroke="rgba(147,197,253,0.55)"
              strokeWidth="1.5"
            />
            <rect
              x="92"
              y="39"
              width="46"
              height="5"
              rx="2.5"
              fill="rgba(191,219,254,0.4)"
            />
            <rect
              x="42"
              y="54"
              width="146"
              height="58"
              rx="12"
              fill="rgba(21,128,61,0.34)"
              stroke="#4ADE80"
              strokeWidth="1.2"
            />
            <text
              x="54"
              y="74"
              fill="#86EFAC"
              fontSize="8.5"
              fontFamily="Inter, sans-serif"
              fontWeight="700"
              letterSpacing="0.05em"
            >
              UNIT &amp; STOK
            </text>
            <text
              x="54"
              y="95"
              fill="#FFFFFF"
              fontSize="12"
              fontFamily="Plus Jakarta Sans, sans-serif"
              fontWeight="800"
            >
              Update Otomatis
            </text>
            <rect x="42" y="124" width="146" height="36" rx="10" fill="#15803D" />
            <text
              x="115"
              y="146"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="11"
              fontFamily="Plus Jakarta Sans, sans-serif"
              fontWeight="800"
            >
              Terjual 1 Unit
            </text>
            <rect
              x="42"
              y="172"
              width="146"
              height="44"
              rx="10"
              fill="rgba(255,255,255,0.08)"
            />
            <text
              x="54"
              y="190"
              fill="#DBEAFE"
              fontSize="8.5"
              fontFamily="Inter, sans-serif"
              fontWeight="700"
            >
              PELAKU TERCATAT
            </text>
            <text
              x="54"
              y="206"
              fill="#FFFFFF"
              fontSize="10.5"
              fontFamily="Plus Jakarta Sans, sans-serif"
              fontWeight="700"
            >
              Sales &amp; Waktu
            </text>

            <path
              d="M204 142C216 142 218 117 230 117"
              stroke="#4ADE80"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <rect
              x="230"
              y="74"
              width="168"
              height="86"
              rx="16"
              fill="rgba(15,41,74,0.88)"
              stroke="rgba(251,146,60,0.65)"
              strokeWidth="1.3"
            />
            <rect x="244" y="90" width="6" height="54" rx="3" fill="#EA580C" />
            <text
              x="260"
              y="103"
              fill="#FED7AA"
              fontSize="8.5"
              fontFamily="Inter, sans-serif"
              fontWeight="700"
              letterSpacing="0.05em"
            >
              02 · NOTIFIKASI
            </text>
            <text
              x="260"
              y="122"
              fill="#FFFFFF"
              fontSize="12.5"
              fontFamily="Plus Jakarta Sans, sans-serif"
              fontWeight="800"
            >
              Stok Tersinkron
            </text>
            <text
              x="260"
              y="140"
              fill="#DBEAFE"
              fontSize="9.5"
              fontFamily="Inter, sans-serif"
            >
              Tim sales &amp; AI
            </text>
          </g>

          <g className="cine-act-3">
            <rect
              x="22"
              y="48"
              width="166"
              height="136"
              rx="16"
              fill="rgba(15,41,74,0.9)"
              stroke="rgba(251,146,60,0.65)"
              strokeWidth="1.4"
            />
            <rect x="36" y="62" width="30" height="30" rx="9" fill="#EA580C" />
            <path
              d="M45 77L51 71L57 77M51 71V83"
              stroke="#FFFFFF"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <text
              x="76"
              y="74"
              fill="#FED7AA"
              fontSize="8.5"
              fontFamily="Inter, sans-serif"
              fontWeight="700"
              letterSpacing="0.05em"
            >
              03 · MCP API
            </text>
            <text
              x="76"
              y="89"
              fill="#FFFFFF"
              fontSize="12"
              fontFamily="Plus Jakarta Sans, sans-serif"
              fontWeight="800"
            >
              Read-Only
            </text>
            <rect
              x="36"
              y="106"
              width="138"
              height="26"
              rx="8"
              fill="rgba(255,255,255,0.1)"
            />
            <text
              x="105"
              y="123"
              textAnchor="middle"
              fill="#86EFAC"
              fontSize="9.5"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="700"
            >
              cari_perumahan()
            </text>
            <rect
              x="36"
              y="142"
              width="138"
              height="26"
              rx="8"
              fill="rgba(255,255,255,0.1)"
            />
            <text
              x="105"
              y="159"
              textAnchor="middle"
              fill="#93C5FD"
              fontSize="9.5"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="700"
            >
              foto_perumahan()
            </text>

            <path
              d="M190 116H216"
              stroke="#4ADE80"
              strokeWidth="2.5"
              strokeLinecap="round"
            />

            <rect
              x="218"
              y="34"
              width="180"
              height="170"
              rx="16"
              fill="#FFFFFF"
              stroke="#93C5FD"
              strokeWidth="1.4"
            />
            <rect x="232" y="48" width="152" height="58" rx="10" fill="#DCFCE7" />
            <path
              d="M276 92L308 70L340 92V102H276V92Z"
              fill="#FFFFFF"
              stroke="#15803D"
              strokeWidth="2.2"
            />
            <rect x="301" y="89" width="14" height="13" rx="2" fill="#15803D" />
            <text
              x="234"
              y="124"
              fill="#0F294A"
              fontSize="12"
              fontFamily="Plus Jakarta Sans, sans-serif"
              fontWeight="800"
            >
              Balasan Agent AI
            </text>
            <text
              x="234"
              y="141"
              fill="#15803D"
              fontSize="10"
              fontFamily="Inter, sans-serif"
              fontWeight="700"
            >
              Harga · Status · Stok
            </text>
            <text
              x="234"
              y="157"
              fill="#475569"
              fontSize="9.5"
              fontFamily="Inter, sans-serif"
            >
              Foto Ringan + Maps
            </text>
            <rect x="234" y="170" width="96" height="22" rx="7" fill="#DBEAFE" />
            <text
              x="282"
              y="184"
              textAnchor="middle"
              fill="#1E40AF"
              fontSize="9.5"
              fontFamily="Inter, sans-serif"
              fontWeight="700"
            >
              Data Realtime
            </text>
          </g>

          <rect
            x="22"
            y="248"
            width="376"
            height="34"
            rx="10"
            fill="rgba(15,41,74,0.74)"
            stroke="rgba(191,219,254,0.24)"
            strokeWidth="1"
          />
          <text
            x="84"
            y="263"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="9"
            fontFamily="Inter, sans-serif"
            fontWeight="700"
            className="cine-prog-1"
          >
            01 Katalog
          </text>
          <text
            x="210"
            y="263"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="9"
            fontFamily="Inter, sans-serif"
            fontWeight="700"
            className="cine-prog-2"
          >
            02 Update Stok
          </text>
          <text
            x="336"
            y="263"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="9"
            fontFamily="Inter, sans-serif"
            fontWeight="700"
            className="cine-prog-3"
          >
            03 MCP AI Sync
          </text>
          <rect
            x="36"
            y="270"
            width="348"
            height="4"
            rx="2"
            fill="rgba(255,255,255,0.16)"
          />
          <rect
            x="36"
            y="270"
            width="348"
            height="4"
            rx="2"
            fill="url(#beamM)"
            className="cine-bar-fill"
          />
        </svg>
      </div>

      <div className="flex flex-col gap-2">
        <SplitWordsHeading
          text={heading}
          as="h1"
          className="bento-topbar-title !text-[26px] !text-white"
          y={14}
          duration={0.45}
          stagger={0.04}
        />
        <p className="bento-muted" style={{ fontSize: "14px" }}>
          {description}
        </p>
      </div>

      <div className="bento-grid" style={{ marginTop: "4px" }}>
        {highlights.map((item) => (
          <div
            key={item.label}
            className="bento-span-6 rounded-[14px] px-3.5 py-3"
            style={{ background: "rgba(255,255,255,0.12)" }}
          >
            <div style={{ fontSize: "12px", color: "#DBEAFE" }}>
              {item.label}
            </div>
            <div
              style={{
                fontSize: "14px",
                fontWeight: 700,
                color: "#FFFFFF",
                marginTop: "2px",
              }}
            >
              {item.value}
            </div>
          </div>
        ))}
      </div>
    </RevealCard>
  );
}
