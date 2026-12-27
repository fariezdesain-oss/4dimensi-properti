import { Globe, Mail, MapPin } from "lucide-react";
import {
  BrochureHeroSlot,
  BrochureImg,
  BrochureLogoImg,
  BrochurePhoneLink,
  BrochureQrBadge,
  fitBrochureTitleFontSize,
  hexToRgba,
  resolveBrochureData,
  resolveBrochureLogoUrl,
  type BrochureTemplateProps,
} from "@/components/brochure/templates/shared";

function mixHex(hexA: string, hexB: string, weightB: number): string {
  const parse = (hex: string): [number, number, number] | null => {
    const clean = hex.trim().replace("#", "");
    if (/^[0-9a-fA-F]{6}$/.test(clean)) {
      return [
        parseInt(clean.slice(0, 2), 16),
        parseInt(clean.slice(2, 4), 16),
        parseInt(clean.slice(4, 6), 16),
      ];
    }
    if (/^[0-9a-fA-F]{3}$/.test(clean)) {
      return [
        parseInt(clean[0] + clean[0], 16),
        parseInt(clean[1] + clean[1], 16),
        parseInt(clean[2] + clean[2], 16),
      ];
    }
    return null;
  };
  const a = parse(hexA);
  const b = parse(hexB);
  if (!a || !b) return hexA;
  const w = Math.max(0, Math.min(1, weightB));
  const r = Math.round(a[0] + (b[0] - a[0]) * w);
  const g = Math.round(a[1] + (b[1] - a[1]) * w);
  const bl = Math.round(a[2] + (b[2] - a[2]) * w);
  return `#${[r, g, bl].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

// Exact isometric triangle lattice solved from reference image copy 6.png
const ISO_DX = 36.12;
const ISO_DY = (ISO_DX * 2) / Math.sqrt(3);
const ISO_ORIGIN_X = 3.03;
const ISO_ORIGIN_Y = 21.0;

function isoX(col: number): number {
  return +(ISO_ORIGIN_X + col * ISO_DX).toFixed(1);
}

function isoY(col: number, row: number): number {
  return +(
    ISO_ORIGIN_Y +
    row * ISO_DY +
    (Math.abs(col) % 2 === 1 ? ISO_DY / 2 : 0)
  ).toFixed(1);
}

function isoTrianglePoints(col: number, row: number, dir: "R" | "L"): string {
  const even = Math.abs(col) % 2 === 0;
  if (even) {
    if (dir === "R") {
      return `${isoX(col)},${isoY(col, row)} ${isoX(col)},${isoY(col, row + 1)} ${isoX(col + 1)},${isoY(col + 1, row)}`;
    }
    return `${isoX(col)},${isoY(col, row)} ${isoX(col + 1)},${isoY(col + 1, row - 1)} ${isoX(col + 1)},${isoY(col + 1, row)}`;
  }
  if (dir === "L") {
    return `${isoX(col)},${isoY(col, row)} ${isoX(col + 1)},${isoY(col + 1, row)} ${isoX(col + 1)},${isoY(col + 1, row + 1)}`;
  }
  return `${isoX(col)},${isoY(col, row)} ${isoX(col)},${isoY(col, row + 1)} ${isoX(col + 1)},${isoY(col + 1, row + 1)}`;
}

type MosaicTone =
  | "accent"
  | "light"
  | "pale"
  | "mint"
  | "dark"
  | "whiteSolid"
  | "whiteSoft";

interface IsoCell {
  c: number;
  r: number;
  d: "R" | "L";
  tone: MosaicTone;
  opacity?: number;
}

const TOP_SEAM_TRIANGLES: IsoCell[] = [
  // Solid white triangular bites cutting cleanly into the hero photo above the 30deg seam
  { c: 1, r: 4, d: "L", tone: "whiteSolid" },
  { c: 2, r: 5, d: "L", tone: "whiteSolid" },
  { c: 4, r: 6, d: "L", tone: "whiteSolid" },
  { c: 6, r: 6, d: "R", tone: "whiteSolid" },
  { c: 7, r: 7, d: "L", tone: "whiteSolid" },
  // Left-edge 3px bleed (clipped cleanly at x=0) so no photo slit peeks at x=0..3
  { c: -1, r: 1, d: "L", tone: "mint", opacity: 0.72 },
  { c: -1, r: 2, d: "L", tone: "mint", opacity: 0.78 },
  { c: -1, r: 4, d: "L", tone: "light" },
  // Exact 69 lime cells solved on lattice (3.03, 21.0, 36.12, 41.708)
  { c: 0, r: 1, d: "L", tone: "mint" },
  { c: 0, r: 1, d: "R", tone: "mint" },
  { c: 0, r: 2, d: "L", tone: "pale" },
  { c: 0, r: 2, d: "R", tone: "mint" },
  { c: 0, r: 3, d: "L", tone: "accent" },
  { c: 0, r: 4, d: "L", tone: "light" },
  { c: 0, r: 4, d: "R", tone: "light" },
  { c: 1, r: 1, d: "L", tone: "pale" },
  { c: 1, r: 2, d: "R", tone: "accent" },
  { c: 1, r: 3, d: "L", tone: "pale" },
  { c: 1, r: 3, d: "R", tone: "pale" },
  { c: 2, r: 2, d: "R", tone: "accent" },
  { c: 2, r: 3, d: "R", tone: "accent" },
  { c: 2, r: 4, d: "L", tone: "dark" },
  { c: 2, r: 4, d: "R", tone: "accent" },
  { c: 2, r: 6, d: "R", tone: "light" },
  { c: 3, r: 3, d: "L", tone: "accent" },
  { c: 3, r: 4, d: "L", tone: "accent" },
  { c: 3, r: 4, d: "R", tone: "dark" },
  { c: 3, r: 5, d: "L", tone: "pale" },
  { c: 4, r: 3, d: "R", tone: "accent" },
  { c: 4, r: 4, d: "R", tone: "light" },
  { c: 4, r: 5, d: "L", tone: "accent" },
  { c: 4, r: 5, d: "R", tone: "accent" },
  { c: 4, r: 6, d: "R", tone: "pale" },
  { c: 4, r: 9, d: "L", tone: "dark" },
  { c: 5, r: 4, d: "L", tone: "mint" },
  { c: 5, r: 4, d: "R", tone: "accent" },
  { c: 5, r: 5, d: "R", tone: "accent" },
  { c: 5, r: 6, d: "R", tone: "accent" },
  { c: 5, r: 7, d: "L", tone: "accent" },
  { c: 6, r: 3, d: "R", tone: "accent" },
  { c: 6, r: 5, d: "L", tone: "accent" },
  { c: 6, r: 5, d: "R", tone: "accent" },
  { c: 6, r: 7, d: "L", tone: "dark" },
  { c: 6, r: 7, d: "R", tone: "dark" },
  { c: 7, r: 6, d: "R", tone: "light" },
  { c: 7, r: 8, d: "L", tone: "accent" },
  { c: 7, r: 8, d: "R", tone: "accent" },
  { c: 7, r: 10, d: "L", tone: "light" },
  { c: 8, r: 5, d: "R", tone: "accent" },
  { c: 8, r: 7, d: "L", tone: "accent" },
  { c: 8, r: 7, d: "R", tone: "light" },
  { c: 8, r: 8, d: "L", tone: "accent" },
  { c: 8, r: 10, d: "L", tone: "accent" },
  { c: 8, r: 11, d: "R", tone: "light" },
  { c: 9, r: 5, d: "L", tone: "accent" },
  { c: 9, r: 6, d: "L", tone: "mint" },
  { c: 9, r: 6, d: "R", tone: "accent" },
  { c: 9, r: 7, d: "L", tone: "mint" },
  { c: 9, r: 7, d: "R", tone: "mint" },
  { c: 9, r: 8, d: "L", tone: "accent" },
  { c: 9, r: 8, d: "R", tone: "dark" },
  { c: 9, r: 9, d: "L", tone: "accent" },
  { c: 9, r: 10, d: "L", tone: "pale" },
  { c: 9, r: 10, d: "R", tone: "accent" },
  { c: 10, r: 6, d: "R", tone: "mint" },
  { c: 10, r: 7, d: "R", tone: "light" },
  { c: 10, r: 8, d: "L", tone: "dark" },
  { c: 10, r: 8, d: "R", tone: "accent" },
  { c: 10, r: 9, d: "L", tone: "light" },
  { c: 11, r: 5, d: "R", tone: "accent" },
  { c: 11, r: 7, d: "R", tone: "accent" },
  { c: 11, r: 8, d: "L", tone: "accent" },
  { c: 11, r: 8, d: "R", tone: "accent" },
  { c: 12, r: 7, d: "R", tone: "accent" },
  { c: 12, r: 8, d: "R", tone: "dark" },
  { c: 12, r: 10, d: "L", tone: "accent" },
  { c: 13, r: 8, d: "R", tone: "light" },
  // Crisp translucent white crystal triangles over the hero photo
  { c: 10, r: 2, d: "L", tone: "whiteSoft", opacity: 0.45 },
  { c: 9, r: 4, d: "R", tone: "whiteSoft", opacity: 0.38 },
  { c: 18, r: 6, d: "R", tone: "whiteSoft", opacity: 0.48 },
  { c: 20, r: 8, d: "L", tone: "whiteSoft", opacity: 0.42 },
];

const BOTTOM_GALLERY_TRIANGLES: IsoCell[] = [
  // All 40 lime cells solved on exact lattice including (21,15,R) over photo edge
  { c: 15, r: 15, d: "L", tone: "light" },
  { c: 16, r: 15, d: "L", tone: "accent" },
  { c: 16, r: 17, d: "R", tone: "accent" },
  { c: 16, r: 18, d: "L", tone: "accent" },
  { c: 17, r: 14, d: "R", tone: "light" },
  { c: 17, r: 15, d: "L", tone: "light" },
  { c: 18, r: 14, d: "R", tone: "dark" },
  { c: 18, r: 15, d: "R", tone: "accent" },
  { c: 18, r: 16, d: "L", tone: "light" },
  { c: 18, r: 17, d: "L", tone: "pale" },
  { c: 18, r: 17, d: "R", tone: "pale" },
  { c: 18, r: 18, d: "L", tone: "accent" },
  { c: 18, r: 18, d: "R", tone: "pale" },
  { c: 19, r: 15, d: "R", tone: "light" },
  { c: 19, r: 16, d: "L", tone: "accent" },
  { c: 19, r: 16, d: "R", tone: "pale" },
  { c: 19, r: 17, d: "L", tone: "accent" },
  { c: 19, r: 18, d: "L", tone: "pale" },
  { c: 19, r: 19, d: "L", tone: "dark" },
  { c: 19, r: 21, d: "L", tone: "pale" },
  { c: 20, r: 16, d: "R", tone: "accent" },
  { c: 20, r: 17, d: "L", tone: "accent" },
  { c: 20, r: 17, d: "R", tone: "dark" },
  { c: 20, r: 18, d: "L", tone: "dark" },
  { c: 20, r: 19, d: "R", tone: "dark" },
  { c: 20, r: 20, d: "L", tone: "light" },
  { c: 20, r: 22, d: "R", tone: "accent" },
  { c: 20, r: 23, d: "L", tone: "dark" },
  { c: 21, r: 15, d: "R", tone: "light" },
  { c: 21, r: 17, d: "R", tone: "accent" },
  { c: 21, r: 18, d: "L", tone: "dark" },
  { c: 21, r: 19, d: "L", tone: "light" },
  { c: 21, r: 20, d: "L", tone: "light" },
  { c: 21, r: 20, d: "R", tone: "pale" },
  { c: 21, r: 21, d: "R", tone: "accent" },
  { c: 21, r: 22, d: "L", tone: "light" },
  { c: 21, r: 22, d: "R", tone: "dark" },
  { c: 21, r: 23, d: "L", tone: "light" },
  { c: 21, r: 23, d: "R", tone: "accent" },
  { c: 21, r: 24, d: "L", tone: "dark" },
];

function splitDisplayTitle(title: string): {
  line1: string;
  accentWord: string;
  line2Rest: string;
} {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) {
    return { line1: title.trim(), accentWord: "", line2Rest: "" };
  }
  if (words.length === 2) {
    return { line1: words[0], accentWord: words[1], line2Rest: "" };
  }
  const mid = Math.ceil(words.length / 2);
  return {
    line1: words.slice(0, mid).join(" "),
    accentWord: words[mid] ?? "",
    line2Rest: words.slice(mid + 1).join(" "),
  };
}

function splitBrandTwoWeight(name: string): { lead: string; rest: string | null } {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) {
    return { lead: name.trim(), rest: null };
  }
  return { lead: words[0], rest: words.slice(1).join(" ") };
}

function SolidLimePhoneSvg({ color }: { color: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={20}
      height={20}
      style={{ width: "20px", height: "20px", flexShrink: 0 }}
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.61 21 3 13.39 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.58a1 1 0 0 1-.25 1.01l-2.2 2.2z"
        fill={color}
      />
    </svg>
  );
}

function IsometricWireframeBackground({ strokeColor }: { strokeColor: string }) {
  const vx = (c: number) => +(ISO_ORIGIN_X + c * ISO_DX).toFixed(1);
  const vy = (c: number, r: number) =>
    +(
      ISO_ORIGIN_Y +
      r * ISO_DY +
      (Math.abs(c) % 2 === 1 ? ISO_DY / 2 : 0)
    ).toFixed(1);

  const edges: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  const pushEdge = (c1: number, r1: number, c2: number, r2: number) => {
    edges.push({
      x1: vx(c1),
      y1: vy(c1, r1),
      x2: vx(c2),
      y2: vy(c2, r2),
    });
  };

  for (let c = 0; c <= 22; c++) {
    for (let r = 4; r <= 26; r++) {
      const inLeftMargin =
        c <= 4 &&
        ((c === 0 && r >= 5 && r <= 15) ||
          (c === 1 && r >= 6 && r <= 14) ||
          (c === 2 && r >= 7 && r <= 12) ||
          (c === 3 && r >= 8 && r <= 10));

      const inLowerRightTower =
        c >= 14 &&
        c <= 19 &&
        ((c === 14 && r >= 15 && r <= 21) ||
          (c === 15 && r >= 15 && r <= 22) ||
          (c === 16 && r >= 15 && r <= 23) ||
          (c === 17 && r >= 16 && r <= 22) ||
          (c === 18 && r >= 17 && r <= 21));

      const inBottomBlueprint = r >= 25 && r <= 26;

      if (!inLeftMargin && !inLowerRightTower && !inBottomBlueprint) continue;

      if ((c + r) % 3 !== 1) {
        pushEdge(c, r, c, r + 1);
      }

      if (c < 22) {
        const even = c % 2 === 0;
        const rUp = even ? r - 1 : r;
        const rDn = even ? r : r + 1;
        if ((c * 2 + r) % 3 !== 0) {
          pushEdge(c, r, c + 1, rUp);
        }
        if ((c + r * 2) % 3 !== 0) {
          pushEdge(c, r, c + 1, rDn);
        }
      }
    }
  }

  return (
    <svg
      viewBox="0 0 794 1123"
      width={794}
      height={1123}
      className="pointer-events-none absolute inset-0"
      style={{ height: "1123px", width: "794px" }}
      aria-hidden="true"
    >
      <defs>
        <filter
          id="limeWhiteShadow"
          x="-20%"
          y="-20%"
          width="150%"
          height="150%"
        >
          <feDropShadow
            dx="2"
            dy="4"
            stdDeviation="6"
            floodColor="#000000"
            floodOpacity="0.06"
          />
        </filter>
        <filter
          id="limeFloatTriShadow"
          x="-30%"
          y="-30%"
          width="170%"
          height="170%"
        >
          <feDropShadow
            dx="0"
            dy="6"
            stdDeviation="8"
            floodColor="#000000"
            floodOpacity="0.08"
          />
        </filter>
        <linearGradient id="limeBlueprintFade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
          <stop offset="16%" stopColor="#FFFFFF" stopOpacity="0.52" />
          <stop offset="25%" stopColor="#FFFFFF" stopOpacity="0" />
          <stop offset="58%" stopColor="#FFFFFF" stopOpacity="0" />
          <stop offset="68%" stopColor="#FFFFFF" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.95" />
        </linearGradient>
        <mask id="limeBlueprintMask">
          <rect width="794" height="1123" fill="url(#limeBlueprintFade)" />
          <rect
            x="0"
            y="1060"
            width="794"
            height="63"
            fill="#FFFFFF"
            fillOpacity="0.56"
          />
        </mask>
      </defs>

      {/* Connected interlocking isometric cube blueprint lines */}
      <g
        mask="url(#limeBlueprintMask)"
        stroke={strokeColor}
        strokeWidth="0.9"
        strokeLinecap="round"
        fill="none"
      >
        {edges.map((ln, idx) => (
          <line key={idx} x1={ln.x1} y1={ln.y1} x2={ln.x2} y2={ln.y2} />
        ))}
      </g>

      {/* Steep 64deg embossed white diagonal bevels along left edge */}
      <polygon
        points="0,240 116,296 0,564"
        fill="#FFFFFF"
        fillOpacity="0.94"
        filter="url(#limeWhiteShadow)"
      />
      <polygon
        points="0,564 78,610 0,884"
        fill="#FFFFFF"
        fillOpacity="0.86"
        filter="url(#limeWhiteShadow)"
      />

      {/* Subtle embossed white corner bevels below the bottom lime baseline */}
      <polygon
        points="0,1123 195,1060 160,1123"
        fill="#FFFFFF"
        fillOpacity="0.94"
        filter="url(#limeWhiteShadow)"
      />
      <polygon
        points="732,1060 794,1060 794,1123 702,1123"
        fill="#FFFFFF"
        fillOpacity="0.94"
        filter="url(#limeWhiteShadow)"
      />

      {/* Floating crisp white equilateral triangle 1 (snapped to 2x lattice vertices) */}
      <polygon
        points={`${isoX(10)},${isoY(10, 12)} ${isoX(12)},${isoY(12, 11)} ${isoX(12)},${isoY(12, 13)}`}
        fill="#FFFFFF"
        filter="url(#limeFloatTriShadow)"
      />

      {/* Floating crisp white equilateral triangle 2 (snapped to 2x lattice vertices) */}
      <polygon
        points={`${isoX(14)},${isoY(14, 20)} ${isoX(16)},${isoY(16, 19)} ${isoX(16)},${isoY(16, 21)}`}
        fill="#FFFFFF"
        filter="url(#limeFloatTriShadow)"
      />
    </svg>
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
  const hasContactChannel = Boolean(data.website || data.email);
  const hasAddress = Boolean(config.visibility.showAddress && data.addressText);
  const footerColCount = 1 + (hasContactChannel ? 1 : 0) + (hasAddress ? 1 : 0);
  const galleryUrl = data.galleryItems[0]?.url;
  const secondaryPhotoSrc = galleryUrl || data.heroSrc;

  // Crisp 5-tier 3D faceted lime palette matching image copy 6.png (scales with custom themes)
  const isDefaultLime = palette.accent.toLowerCase() === "#8ed42b";
  const midLime = isDefaultLime ? "#A2DC41" : mixHex(palette.accent, "#FFFFFF", 0.08);
  const lightLime = isDefaultLime ? "#C2EB53" : mixHex(palette.accent, "#F2FF78", 0.38);
  const paleLime = isDefaultLime ? "#D6FE5F" : mixHex(palette.accent, "#F7FF9C", 0.64);
  const mintLime = isDefaultLime ? "#CEEFA0" : mixHex(palette.accent, "#FFFFFF", 0.52);
  const darkLime = isDefaultLime ? "#7EB62C" : palette.secondary;
  const wireStroke = hexToRgba(palette.muted, 0.17);

  const toneFill = (tone: MosaicTone): string => {
    if (tone === "accent") return midLime;
    if (tone === "light") return lightLime;
    if (tone === "pale") return paleLime;
    if (tone === "mint") return mintLime;
    if (tone === "dark") return darkLime;
    if (tone === "whiteSolid") return palette.bg;
    return "#FFFFFF";
  };

  const brandSplit = splitBrandTwoWeight(data.brandName);
  const titleParts = splitDisplayTitle(data.displayTitle);
  const titleFontPx = fitBrochureTitleFontSize({
    text: data.displayTitle,
    maxWidthPx: 406,
    maxHeightPx: 124,
    maxFontPx: 60,
    minFontPx: 15,
    lineHeight: 1.08,
    charWidthRatio: 0.68,
  });

  const featureRowCount = Math.max(1, Math.ceil(features.length / 2));
  const featureRowGap = featureRowCount <= 2 ? 12 : 8;
  const featureMaxRowHeightPx = Math.floor(
    (126 - featureRowGap * (featureRowCount - 1)) / featureRowCount
  );
  const featureFontPx = features.reduce(
    (minPx, item) =>
      Math.min(
        minPx,
        fitBrochureTitleFontSize({
          text: item,
          maxWidthPx: 210,
          maxHeightPx: featureMaxRowHeightPx,
          maxFontPx: 15.5,
          minFontPx: 12.5,
          lineHeight: 1.22,
          charWidthRatio: 0.56,
        })
      ),
    15.5
  );

  const priceLength = data.priceText.length;
  const priceFontPx =
    priceLength <= 9 ? 48 : priceLength <= 13 ? 36 : priceLength <= 17 ? 29 : 24;

  return (
    <div
      className="relative overflow-hidden select-none"
      style={{
        height: "1123px",
        width: "794px",
        background: palette.bg,
        color: palette.text,
        fontFamily: 'var(--font-poppins), "Poppins", sans-serif',
      }}
    >
      {/* Connected Isometric Cube Blueprint + 64deg White Bevels + 2 Floating White Triangles */}
      <IsometricWireframeBackground strokeColor={wireStroke} />

      {/* Lower-Right Interior Accent Photo snapped EXACTLY to solved lattice vertices (17,14)->(18,14)->(22,14)->(22,18)->(21,17)->(21,16) */}
      <div
        className="absolute right-0 z-0 overflow-hidden"
        style={{
          top: "604.9px",
          width: "177px",
          height: "167px",
          background: "linear-gradient(135deg, #2D322E 0%, #4E564F 100%)",
          clipPath:
            "polygon(0.1px 20.8px, 36.2px 0px, 177px 0px, 177px 166.8px, 144.5px 145.9px, 144.5px 104.2px)",
        }}
      >
        {secondaryPhotoSrc ? (
          <div
            className="h-full w-full"
            style={
              galleryUrl
                ? undefined
                : { transform: "scale(1.22)", transformOrigin: "80% 72%" }
            }
          >
            <BrochureImg
              src={secondaryPhotoSrc}
              alt={`Interior ${data.displayTitle}`}
              objectPosition={galleryUrl ? "center center" : "right bottom"}
              className="h-full w-full object-cover"
            />
          </div>
        ) : null}
      </div>

      {/* Bottom-Right Lime Mosaic hugging photo edge & cascading down right border past y=1057 */}
      <svg
        viewBox="0 0 794 1123"
        width={794}
        height={1123}
        className="pointer-events-none absolute inset-0 z-10"
        style={{ height: "1123px", width: "794px" }}
        aria-hidden="true"
      >
        {BOTTOM_GALLERY_TRIANGLES.map((cell, idx) => (
          <polygon
            key={`btm-${idx}`}
            points={isoTrianglePoints(cell.c, cell.r, cell.d)}
            fill={toneFill(cell.tone)}
            fillOpacity={cell.opacity ?? 1}
          />
        ))}
      </svg>

      {/* Exact 30deg Hero Photo Polygon snapped to lattice: (0,186.1) -> (13,10)=(472.6,458.9) -> (18,8)=(653.2,354.7) -> (794,436.0) */}
      <div
        className="absolute left-0 top-0 z-0 overflow-hidden"
        style={{
          width: "794px",
          height: "476px",
          clipPath:
            "polygon(0px 0px, 794px 0px, 794px 436px, 653.2px 354.7px, 472.6px 458.9px, 0px 186.1px)",
        }}
      >
        <BrochureHeroSlot
          src={data.heroSrc}
          alt={`Foto utama ${data.displayTitle}`}
          objectPosition={data.heroObjPos}
          project={project}
          className="h-full w-full object-cover"
        />

        {/* Soft sky readability vignette behind top-right white brand lockup */}
        <div
          className="pointer-events-none absolute right-0 top-0"
          style={{
            width: "360px",
            height: "220px",
            background:
              "radial-gradient(ellipse at 100% 0%, rgba(12, 20, 15, 0.56) 0%, rgba(12, 20, 15, 0.2) 45%, rgba(12, 20, 15, 0) 76%)",
          }}
        />
      </div>

      {/* Traced Lime Seam Mosaic + Top-Left 64deg Frosted White Crystal Glass Veil OVER Top-Left Corner */}
      <svg
        viewBox="0 0 794 540"
        width={794}
        height={540}
        className="pointer-events-none absolute left-0 top-0 z-10"
        style={{ height: "540px", width: "794px" }}
        aria-hidden="true"
      >
        {TOP_SEAM_TRIANGLES.map((cell, idx) => (
          <polygon
            key={`top-${idx}`}
            points={isoTrianglePoints(cell.c, cell.r, cell.d)}
            fill={toneFill(cell.tone)}
            fillOpacity={cell.opacity ?? 1}
          />
        ))}
        {/* Frosted 64deg white crystal glass ribbon draping smoothly over the top-left corner */}
        <polygon points="0,0 112,0 0,238" fill="rgba(255, 255, 255, 0.54)" />
      </svg>

      {/* Top-Right Pure-White Brand Lockup (right: 54px, top: 66px) */}
      <div
        className="absolute z-20 flex flex-col items-center text-center"
        style={{
          right: "54px",
          top: "66px",
          maxWidth: "240px",
          padding: "0 4px",
          textShadow: "0 1px 12px rgba(0, 0, 0, 0.52)",
          color: "#FFFFFF",
        }}
      >
        <BrochureLogoImg
          src={resolveBrochureLogoUrl(config.brand.logoUrl)}
          alt={`Logo ${data.brandName}`}
          baseHeight={44}
          maxWidth={148}
          maxHeight={80}
          scale={config.brand.logoScale ?? 1}
          style={{ marginBottom: "4px" }}
        />

        <div
          className="uppercase"
          style={{
            marginTop: "3px",
            fontSize: "15px",
            letterSpacing: "0.04em",
            lineHeight: 1.14,
            whiteSpace: "nowrap",
            color: "#FFFFFF",
          }}
        >
          <span style={{ fontWeight: 700 }}>{brandSplit.lead}</span>
          {brandSplit.rest ? (
            <span style={{ fontWeight: 400 }}> {brandSplit.rest}</span>
          ) : null}
        </div>
        {data.brandTagline ? (
          <div
            className="uppercase"
            style={{
              marginTop: "2px",
              fontSize: "11.5px",
              fontWeight: 400,
              letterSpacing: "0.14em",
              lineHeight: 1.15,
              whiteSpace: "nowrap",
              color: "#FFFFFF",
            }}
          >
            {data.brandTagline}
          </div>
        ) : null}
      </div>

      {/* Exact Compound White Isometric Price Hexagon snapped to lattice (13,10)->(18,8)->(22,10)->(22,14)->(20,15)->(18,14)->(13,16) */}
      <div
        className="absolute z-20"
        style={{
          left: "472.6px",
          top: "354.7px",
          width: "321.4px",
          height: "355px",
        }}
      >
        <div
          className="relative h-full w-full"
          style={{
            background: palette.bg,
            clipPath:
              "polygon(180.6px 0px, 321.4px 81.3px, 321.4px 252.3px, 252.8px 291.9px, 180.6px 250.2px, 0px 354.4px, 0px 104.2px)",
          }}
        >
          {/* Subtle 3D crystalline facets & equilateral wireframe inside hexagon */}
          <svg
            viewBox="0 0 321.4 355"
            width={322}
            height={355}
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            <polygon
              points="180.6,0 321.4,81.3 180.6,166.8"
              fill="#F4F6F7"
              fillOpacity="0.72"
            />
            <polygon
              points="0,250.2 180.6,166.8 180.6,250.2 0,354.4"
              fill="#F4F6F7"
              fillOpacity="0.58"
            />
            <g stroke="rgba(165, 175, 182, 0.17)" strokeWidth="1" fill="none">
              <line x1="180.6" y1="0" x2="180.6" y2="250.2" />
              <line x1="90.3" y1="52.1" x2="90.3" y2="302.3" />
              <line x1="252.8" y1="41.7" x2="252.8" y2="291.9" />
              <line x1="0" y1="104.2" x2="252.8" y2="291.9" />
              <line x1="321.4" y1="81.3" x2="0" y2="266.8" />
              <line x1="0" y1="180" x2="180.6" y2="83.4" />
              <line x1="180.6" y1="83.4" x2="321.4" y2="166.8" />
            </g>
          </svg>

          {/* Centered Price Pocket (aligned with REAL ESTATE / $150.000 landmark) */}
          <div
            className="absolute text-center"
            style={{
              left: "16px",
              right: "18px",
              top: "98px",
            }}
          >
            {config.visibility.showPrice ? (
              <>
                <div
                  className="uppercase"
                  style={{
                    fontSize: "25px",
                    fontWeight: 400,
                    letterSpacing: "0.015em",
                    lineHeight: 1.18,
                    color: palette.primary,
                  }}
                >
                  {data.priceLabel}
                </div>
                <div
                  className="tabular-nums"
                  style={{
                    marginTop: "6px",
                    fontSize: `${priceFontPx}px`,
                    fontWeight: 800,
                    lineHeight: 1.04,
                    color: palette.accent,
                  }}
                >
                  {data.priceText}
                </div>
              </>
            ) : (
              <>
                <div
                  className="uppercase"
                  style={{
                    fontSize: "14px",
                    fontWeight: 500,
                    letterSpacing: "0.06em",
                    color: palette.muted,
                  }}
                >
                  {data.tagline}
                </div>
                <div
                  className="uppercase"
                  style={{
                    marginTop: "6px",
                    fontSize: "22px",
                    fontWeight: 700,
                    lineHeight: 1.15,
                    color: palette.accent,
                  }}
                >
                  {data.ctaLabel || "HUBUNGI KAMI"}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Left Editorial Column (left: 76px, top: 544px -> lime divider locked at y=746px) */}
      <main
        className="absolute z-20"
        style={{
          left: "76px",
          top: "544px",
          width: "412px",
        }}
      >
        {data.tagline ? (
          <div
            className="truncate uppercase"
            style={{
              fontSize: "34px",
              fontWeight: 400,
              letterSpacing: "0.015em",
              lineHeight: 1.12,
              color: palette.primary,
            }}
          >
            {data.tagline}
          </div>
        ) : null}

        <h1
          className="break-words uppercase"
          style={{
            marginTop: "6px",
            fontSize: `${titleFontPx}px`,
            fontWeight: 800,
            lineHeight: 1.07,
            letterSpacing: "-0.015em",
            color: palette.primary,
          }}
        >
          <span className="block">{titleParts.line1}</span>
          {titleParts.accentWord ? (
            <span className="block">
              <span style={{ color: palette.accent }}>
                {titleParts.accentWord}
              </span>
              {titleParts.line2Rest ? ` ${titleParts.line2Rest}` : null}
            </span>
          ) : null}
        </h1>

        {/* Horizontal Lime Divider Bar (locked at y=746px) */}
        <div
          style={{
            margin: "10px 0 12px",
            height: "2px",
            width: "400px",
            background: palette.accent,
          }}
        />

        {config.visibility.showDescription ? (
          <p
            className="line-clamp-3 whitespace-pre-wrap break-words"
            style={{
              fontSize: "15px",
              fontWeight: 400,
              lineHeight: 1.48,
              color: palette.text,
              maxWidth: "400px",
            }}
          >
            {data.displayDescription}
          </p>
        ) : null}

        {/* FITUR PROPERTI + 2x3 Grid with Lime Right Triangles */}
        <section style={{ marginTop: "14px" }} aria-label="Fitur Properti">
          <h2
            className="uppercase"
            style={{
              fontSize: "15px",
              fontWeight: 700,
              letterSpacing: "0.02em",
              lineHeight: 1.2,
              color: palette.accent,
            }}
          >
            FITUR PROPERTI
          </h2>

          <ul
            style={{
              marginTop: "10px",
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              columnGap: "20px",
              rowGap: `${featureRowGap}px`,
              width: "468px",
              maxWidth: "468px",
            }}
          >
            {features.map((item, idx) => (
              <li
                key={`${item}-${idx}`}
                className="flex min-w-0 items-start"
                style={{
                  gap: "8px",
                  fontSize: `${featureFontPx}px`,
                  fontWeight: 400,
                  lineHeight: 1.22,
                  color: palette.text,
                }}
              >
                <svg
                  viewBox="0 0 8 10"
                  width={7}
                  height={9}
                  className="mt-[4px]"
                  style={{ width: "7px", height: "9px", flexShrink: 0 }}
                  aria-hidden="true"
                >
                  <polygon points="0,0.5 7.5,5 0,9.5" fill={palette.accent} />
                </svg>
                <span className="min-w-0 flex-1 break-words">{item}</span>
              </li>
            ))}
          </ul>
        </section>
      </main>

      {/* Bottom 3-Column Lime Contact Strip (bottom: 78px, left: 76px, right: 68px) */}
      <footer
        className="absolute z-20 flex items-center justify-between gap-4"
        style={{
          bottom: "78px",
          left: "76px",
          right: "68px",
        }}
      >
        <div
          className="grid flex-1 items-center"
          style={{
            gap: "16px",
            gridTemplateColumns: `repeat(${footerColCount}, minmax(0, 1fr))`,
          }}
        >
          {/* Col 1: Phone (Solid Filled Handset) */}
          <div className="flex min-w-0 items-center" style={{ gap: "10px" }}>
            <SolidLimePhoneSvg color={palette.accent} />
            <div className="min-w-0">
              <div
                style={{
                  fontSize: "10px",
                  fontWeight: 400,
                  lineHeight: 1.22,
                  color: palette.accent,
                }}
              >
                Hubungi Kami
              </div>
              <span
                style={{
                  fontSize: "11.5px",
                  fontWeight: 700,
                  lineHeight: 1.25,
                }}
              >
                <BrochurePhoneLink
                  phone={data.phonePrimary}
                  waHref={data.waHref}
                  color={palette.secondary}
                  className="block truncate tabular-nums"
                />
              </span>
              {data.phoneSecondary ? (
                <div
                  className="truncate tabular-nums"
                  style={{
                    fontSize: "10px",
                    fontWeight: 500,
                    lineHeight: 1.22,
                    color: palette.secondary,
                  }}
                >
                  {data.phoneSecondary}
                </div>
              ) : null}
            </div>
          </div>

          {/* Col 2: Website & Email (Thin Stroke Globe/Mail) */}
          {hasContactChannel ? (
            <div className="flex min-w-0 items-center" style={{ gap: "10px" }}>
              {data.website ? (
                <Globe
                  size={25}
                  strokeWidth={1.45}
                  style={{ color: palette.accent, flexShrink: 0 }}
                  aria-hidden="true"
                />
              ) : (
                <Mail
                  size={25}
                  strokeWidth={1.45}
                  style={{ color: palette.accent, flexShrink: 0 }}
                  aria-hidden="true"
                />
              )}
              <div className="min-w-0">
                <div
                  style={{
                    fontSize: "10px",
                    fontWeight: 400,
                    lineHeight: 1.22,
                    color: palette.accent,
                  }}
                >
                  Info Lengkap:
                </div>
                <div
                  className="truncate"
                  style={{
                    fontSize: "11.5px",
                    fontWeight: 700,
                    lineHeight: 1.25,
                    color: palette.secondary,
                  }}
                >
                  {data.website || data.email}
                </div>
                {data.website && data.email ? (
                  <div
                    className="truncate"
                    style={{
                      fontSize: "10px",
                      fontWeight: 500,
                      lineHeight: 1.22,
                      color: palette.secondary,
                    }}
                  >
                    {data.email}
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* Col 3: Address (Thin Stroke MapPin) */}
          {hasAddress ? (
            <div className="flex min-w-0 items-center" style={{ gap: "10px" }}>
              <MapPin
                size={25}
                strokeWidth={1.45}
                style={{ color: palette.accent, flexShrink: 0 }}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <div
                  className="line-clamp-2"
                  style={{
                    fontSize: "10.5px",
                    fontWeight: 500,
                    lineHeight: 1.32,
                    color: palette.secondary,
                  }}
                >
                  {data.addressText}
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {hasQr ? (
          <BrochureQrBadge
            qrDataUrl={qrDataUrl}
            mapsUrl={project.mapsUrl}
            projectName={project.name}
            size={40}
          />
        ) : null}
      </footer>

      {/* Thin Lime Baseline Stopping at x=726 Cleanly Left of Right Mosaic Cascade */}
      <div
        className="pointer-events-none absolute z-20"
        style={{
          bottom: "65px",
          left: "76px",
          right: "68px",
          height: "1.8px",
          background: palette.accent,
        }}
      />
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

      {/* Connected isometric blueprint wireframes */}
      <g stroke="#E5E7EB" strokeWidth="0.6" fill="none">
        <path d="M8 42 L16 37 L24 42 L24 51 L16 56 L8 51 Z M16 37 V46 M8 51 L16 46 L24 51" />
        <path d="M62 78 L70 73 L78 78 L78 87 L70 92 L62 87 Z M70 92 L78 87 L86 92 L86 101 L78 106 L70 101 Z" />
      </g>

      {/* Full top-width diagonally clipped hero */}
      <polygon points="0,0 100,0 100,55 82,45 59,58 0,24" fill="#475569" />

      {/* Top-right pure white brand mark */}
      <path d="M75 11 L83 7 L91 11" stroke="#FFFFFF" strokeWidth="1.2" fill="none" />
      <rect x="76" y="13" width="14" height="1.8" rx="0.6" fill="#FFFFFF" />

      {/* Luminous lime isometric triangle prism seam */}
      <polygon points="0,17 9,12 9,22" fill="#D5F766" />
      <polygon points="9,12 18,17 9,22" fill="#8ED42B" />
      <polygon points="9,22 18,17 18,27" fill="#6BB320" />
      <polygon points="18,17 27,22 18,27" fill="#8ED42B" />
      <polygon points="18,27 27,22 27,32" fill="#B4EC3C" />
      <polygon points="27,22 36,27 27,32" fill="#6BB320" />
      <polygon points="27,32 36,27 36,37" fill="#8ED42B" />
      <polygon points="36,27 45,32 36,37" fill="#B4EC3C" />
      <polygon points="36,37 45,32 45,42" fill="#8ED42B" />
      <polygon points="45,32 54,37 45,42" fill="#6BB320" />
      <polygon points="45,42 54,37 54,47" fill="#B4EC3C" />
      <polygon points="54,37 63,42 54,47" fill="#8ED42B" />

      {/* Bottom-right gallery peek & cascading lime triangles */}
      <polygon points="78,74 100,72 100,104 72,88" fill="#94A3B8" />
      <polygon points="72,80 80,85 72,90" fill="#B4EC3C" />
      <polygon points="80,85 89,90 80,95" fill="#8ED42B" />
      <polygon points="80,95 89,90 89,100" fill="#6BB320" />
      <polygon points="89,100 98,95 98,105" fill="#8ED42B" />
      <polygon points="89,110 98,105 98,115" fill="#6BB320" />
      <polygon points="92,120 100,115 100,125" fill="#8ED42B" />
      <polygon points="95,127 100,124 100,135" fill="#8ED42B" />

      {/* Compound notched white hexagon flush to right edge */}
      <polygon
        points="82,45 100,55 100,76 91,82 82,76 59,89 59,58"
        fill="#FFFFFF"
      />
      <rect x="67" y="59" width="24" height="2.2" rx="0.8" fill="#111410" />
      <rect x="64" y="63.5" width="30" height="4.2" rx="1" fill="#8ED42B" />

      {/* Left editorial headline, divider, copy & 2x3 specs */}
      <rect x="9" y="69" width="24" height="2.4" rx="0.8" fill="#111410" fillOpacity="0.65" />
      <rect x="9" y="74" width="36" height="4.4" rx="1" fill="#111410" />
      <rect x="9" y="80" width="22" height="4.4" rx="1" fill="#8ED42B" />
      <rect x="33" y="80" width="14" height="4.4" rx="1" fill="#111410" />
      <rect x="9" y="87" width="44" height="1" fill="#8ED42B" />
      <rect x="9" y="91" width="42" height="1.6" rx="0.6" fill="#3B4239" fillOpacity="0.65" />
      <rect x="9" y="94.5" width="38" height="1.6" rx="0.6" fill="#3B4239" fillOpacity="0.65" />

      <rect x="9" y="101" width="24" height="2" rx="0.6" fill="#8ED42B" />
      <polygon points="9,106 11.5,107.5 9,109" fill="#8ED42B" />
      <rect x="13" y="106.5" width="15" height="1.6" rx="0.6" fill="#151914" />
      <polygon points="32,106 34.5,107.5 32,109" fill="#8ED42B" />
      <rect x="36" y="106.5" width="14" height="1.6" rx="0.6" fill="#151914" />
      <polygon points="9,112 11.5,113.5 9,115" fill="#8ED42B" />
      <rect x="13" y="112.5" width="13" height="1.6" rx="0.6" fill="#151914" />
      <polygon points="32,112 34.5,113.5 32,115" fill="#8ED42B" />
      <rect x="36" y="112.5" width="15" height="1.6" rx="0.6" fill="#151914" />

      {/* Bottom 3-column bare lime contact strip & thin lime baseline */}
      <circle cx="11" cy="128" r="1.5" fill="#8ED42B" />
      <rect x="14" y="127" width="16" height="1.6" rx="0.6" fill="#6BB320" />
      <circle cx="40" cy="128" r="1.5" fill="#8ED42B" />
      <rect x="43" y="127" width="18" height="1.6" rx="0.6" fill="#6BB320" />
      <circle cx="70" cy="128" r="1.5" fill="#8ED42B" />
      <rect x="73" y="127" width="16" height="1.6" rx="0.6" fill="#6BB320" />

      <rect x="9" y="133" width="82" height="0.9" fill="#8ED42B" />
    </svg>
  );
}
