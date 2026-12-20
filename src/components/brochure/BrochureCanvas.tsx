"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import QRCode from "qrcode";
import { TEMPLATE_REGISTRY } from "@/components/brochure/templates/registry";
import {
  BrochureLogoBadgeProvider,
  OptionalUnitTableSection,
} from "@/components/brochure/templates/shared";
import { resolveBrochurePalette } from "@/lib/brochure/manifests";
import {
  DEFAULT_LOGO_BADGE_COLOR,
  type BrochureState,
} from "@/lib/brochure/schema";
import type { PublicBrochureProject } from "@/lib/public-brochure";

export const BROCHURE_PAGE_WIDTH = 794;
export const BROCHURE_PAGE_HEIGHT = 1123;

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

interface BrochureCanvasProps {
  project: PublicBrochureProject;
  brochure: BrochureState;
  canvasRef?: RefObject<HTMLDivElement | null>;
  bare?: boolean;
}

export function BrochureCanvas({
  project,
  brochure,
  canvasRef,
  bare = false,
}: BrochureCanvasProps) {
  const { templateId, themeId, config } = brochure;
  const palette = resolveBrochurePalette(
    templateId,
    themeId,
    config.customColors
  );
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [scale, setScale] = useState(1);
  const [sheetHeight, setSheetHeight] = useState(BROCHURE_PAGE_HEIGHT);

  const frameRef = useRef<HTMLDivElement | null>(null);
  const localSheetRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = canvasRef ?? localSheetRef;

  useIsomorphicLayoutEffect(() => {
    const frame = frameRef.current;
    const sheet = sheetRef.current;
    if (!frame || !sheet) return;

    const measure = () => {
      const width = frame.clientWidth;
      if (width > 0) setScale(width / BROCHURE_PAGE_WIDTH);
      setSheetHeight(sheet.offsetHeight || BROCHURE_PAGE_HEIGHT);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    observer.observe(sheet);
    return () => observer.disconnect();
  }, [sheetRef]);

  useEffect(() => {
    let cancelled = false;
    if (!config.visibility.showMapsQr || !project.mapsUrl) {
      Promise.resolve().then(() => {
        if (!cancelled) setQrDataUrl(null);
      });
      return () => {
        cancelled = true;
      };
    }

    QRCode.toDataURL(project.mapsUrl, {
      width: 160,
      margin: 1,
      color: { dark: "#182720", light: "#FFFFFF" },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });

    return () => {
      cancelled = true;
    };
  }, [config.visibility.showMapsQr, project.mapsUrl]);

  const entry = TEMPLATE_REGISTRY[templateId] ?? TEMPLATE_REGISTRY.teal_glass;
  const TemplateComponent = entry.Template;
  const displayTitle = config.titleOverride || project.name;

  return (
    <article
      ref={frameRef}
      className="dp-brochure-frame mx-auto w-full"
      style={{
        maxWidth: `${BROCHURE_PAGE_WIDTH}px`,
        height: `${sheetHeight * scale}px`,
        position: "relative",
        overflow: "hidden",
        background: palette.bg,
        border: bare ? "none" : `1px solid ${palette.border}`,
        borderRadius: bare ? 0 : "12px",
        boxShadow: bare ? "none" : "0 10px 30px rgba(17, 24, 19, 0.14)",
      }}
      aria-label={`Pratinjau brosur ${displayTitle}`}
    >
      <div
        ref={sheetRef}
        className="dp-brochure-sheet"
        style={{
          width: `${BROCHURE_PAGE_WIDTH}px`,
          position: "absolute",
          left: 0,
          top: 0,
          transformOrigin: "top left",
          transform: `scale(${scale})`,
        }}
      >
        <div
          className="dp-brochure-page"
          style={{
            position: "relative",
            width: `${BROCHURE_PAGE_WIDTH}px`,
            height: `${BROCHURE_PAGE_HEIGHT}px`,
            overflow: "hidden",
            background: palette.bg,
            color: palette.text,
          }}
        >
          <BrochureLogoBadgeProvider
            enabled={config.brand.logoBadgeEnabled ?? true}
            color={config.brand.logoBadgeColor ?? DEFAULT_LOGO_BADGE_COLOR}
          >
            <TemplateComponent
              project={project}
              brochure={brochure}
              palette={palette}
              qrDataUrl={qrDataUrl}
            />
          </BrochureLogoBadgeProvider>
        </div>
        <OptionalUnitTableSection
          project={project}
          brochure={brochure}
          palette={palette}
        />
      </div>
    </article>
  );
}
