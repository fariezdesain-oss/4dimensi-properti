"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Download, Move, RotateCcw, Upload } from "lucide-react";
import {
  DEFAULT_WATERMARK_LOGO_URL,
  isCustomWatermarkLogo,
  WATERMARK_MAX_SCALE,
  WATERMARK_MIN_SCALE,
  type WatermarkConfig,
} from "@/lib/watermark-config";
import {
  applyWatermarkToFile,
  computeSingleWatermarkBox,
  computeWatermarkLogoSize,
  drawWatermarkOnContext,
  loadWatermarkLogoBitmap,
  type CanvasDrawableImage,
} from "@/lib/watermark-engine";

type PreviewSampleId = "exterior" | "interior" | "floorplan" | "custom";
type ResizeCorner = "nw" | "ne" | "sw" | "se";

const PREVIEW_W = 960;
const PREVIEW_H = 600;
const SNAP_THRESHOLD = 0.015;

const SAMPLE_OPTIONS: Array<{
  id: Exclude<PreviewSampleId, "custom">;
  label: string;
  src: string;
  fit: "cover" | "contain";
  bg: string;
}> = [
  {
    id: "exterior",
    label: "Foto Cerah",
    src: "/images/watermark-preview/exterior.jpg",
    fit: "cover",
    bg: "#DCE8EE",
  },
  {
    id: "interior",
    label: "Foto Gelap",
    src: "/images/watermark-preview/interior.jpg",
    fit: "cover",
    bg: "#171412",
  },
  {
    id: "floorplan",
    label: "Denah 3D",
    src: "/images/watermark-preview/floorplan.jpg",
    fit: "contain",
    bg: "#FFFFFF",
  },
];

interface ContentRect {
  dx: number;
  dy: number;
  drawW: number;
  drawH: number;
}

function getFittedRect(
  srcW: number,
  srcH: number,
  destW: number,
  destH: number,
  fit: "cover" | "contain"
): ContentRect {
  const safeSrcW = Math.max(1, srcW);
  const safeSrcH = Math.max(1, srcH);
  if (fit === "cover") {
    return { dx: 0, dy: 0, drawW: destW, drawH: destH };
  }
  const scale = Math.min(destW / safeSrcW, destH / safeSrcH);
  const drawW = safeSrcW * scale;
  const drawH = safeSrcH * scale;
  return {
    dx: (destW - drawW) / 2,
    dy: (destH - drawH) / 2,
    drawW,
    drawH,
  };
}

function drawImageFitted(
  ctx: CanvasRenderingContext2D,
  img: CanvasDrawableImage,
  srcW: number,
  srcH: number,
  destW: number,
  destH: number,
  fit: "cover" | "contain",
  bg: string
): ContentRect {
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, destW, destH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  if (fit === "cover") {
    const scale = Math.max(destW / srcW, destH / srcH);
    const drawW = srcW * scale;
    const drawH = srcH * scale;
    const dx = (destW - drawW) / 2;
    const dy = (destH - drawH) / 2;
    ctx.drawImage(img, dx, dy, drawW, drawH);
    return { dx: 0, dy: 0, drawW: destW, drawH: destH };
  }

  const rect = getFittedRect(srcW, srcH, destW, destH, "contain");
  ctx.drawImage(img, rect.dx, rect.dy, rect.drawW, rect.drawH);
  return rect;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function wrapUnit(value: number): number {
  return ((value % 1) + 1) % 1;
}

interface WatermarkPreviewCanvasProps {
  config: WatermarkConfig;
  logoVersion: number;
  localLogoPreviewUrl?: string | null;
  onChangeConfig?: (patch: Partial<WatermarkConfig>) => void;
}

type DragSession =
  | {
      kind: "move-single";
      pointerId: number;
      startClientX: number;
      startClientY: number;
      startCenterX: number;
      startCenterY: number;
      boxW: number;
      boxH: number;
      rect: ContentRect;
    }
  | {
      kind: "resize-single";
      pointerId: number;
      corner: ResizeCorner;
      centerCanvasX: number;
      centerCanvasY: number;
      startDist: number;
      startScale: number;
    }
  | {
      kind: "move-tiling";
      pointerId: number;
      startClientX: number;
      startClientY: number;
      startOffsetX: number;
      startOffsetY: number;
      stepX: number;
      stepY: number;
    };

const CORNER_CURSORS: Record<ResizeCorner, string> = {
  nw: "cursor-nwse-resize",
  ne: "cursor-nesw-resize",
  sw: "cursor-nesw-resize",
  se: "cursor-nwse-resize",
};

const CORNER_POSITIONS: Record<ResizeCorner, string> = {
  nw: "-top-4 -left-4",
  ne: "-top-4 -right-4",
  sw: "-bottom-4 -left-4",
  se: "-bottom-4 -right-4",
};

export function WatermarkPreviewCanvas({
  config,
  logoVersion,
  localLogoPreviewUrl = null,
  onChangeConfig,
}: WatermarkPreviewCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragRef = useRef<DragSession | null>(null);

  const [sample, setSample] = useState<PreviewSampleId>("exterior");
  const [customFile, setCustomFile] = useState<File | null>(null);
  const [customBitmap, setCustomBitmap] = useState<{
    source: CanvasDrawableImage;
    width: number;
    height: number;
    cleanup: () => void;
  } | null>(null);
  const [sampleImage, setSampleImage] = useState<{
    id: Exclude<PreviewSampleId, "custom">;
    img: HTMLImageElement;
  } | null>(null);
  const [sampleErrorId, setSampleErrorId] = useState<
    Exclude<PreviewSampleId, "custom"> | null
  >(null);
  const [logoBitmap, setLogoBitmap] = useState<{
    source: CanvasDrawableImage;
    width: number;
    height: number;
    cleanup: () => void;
  } | null>(null);
  const [logoLoadError, setLogoLoadError] = useState<string | null>(null);
  const [logoLoading, setLogoLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportMsg, setExportMsg] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [snapGuide, setSnapGuide] = useState<{ x: boolean; y: boolean }>({
    x: false,
    y: false,
  });

  const sampleLoading =
    sample !== "custom" &&
    sampleImage?.id !== sample &&
    sampleErrorId !== sample;

  useEffect(() => {
    if (sample === "custom") return;

    const activeOption =
      SAMPLE_OPTIONS.find((item) => item.id === sample) ?? SAMPLE_OPTIONS[0];
    let cancelled = false;

    const img = new Image();
    img.onload = () => {
      if (!cancelled) {
        setSampleImage({ id: activeOption.id, img });
        setSampleErrorId((prev) => (prev === activeOption.id ? null : prev));
      }
    };
    img.onerror = () => {
      if (!cancelled) {
        setSampleErrorId(activeOption.id);
      }
    };
    img.src = activeOption.src;

    return () => {
      cancelled = true;
    };
  }, [sample]);

  useEffect(() => {
    let cancelled = false;
    let currentCleanup: (() => void) | null = null;

    async function loadLogo() {
      const targetSrc = localLogoPreviewUrl
        ? localLogoPreviewUrl
        : isCustomWatermarkLogo(config.logoUrl)
          ? `/api/settings/watermark/logo?v=${logoVersion}`
          : DEFAULT_WATERMARK_LOGO_URL;

      setLogoLoading(true);
      setLogoLoadError(null);
      try {
        const loaded = await loadWatermarkLogoBitmap(targetSrc);
        if (cancelled) {
          loaded.cleanup();
          return;
        }
        currentCleanup = loaded.cleanup;
        setLogoBitmap({
          source: loaded.source,
          width: loaded.width,
          height: loaded.height,
          cleanup: loaded.cleanup,
        });
      } catch {
        if (!cancelled) {
          setLogoBitmap(null);
          setLogoLoadError(
            "Pratinjau logo belum dapat dimuat. Pastikan koneksi aktif."
          );
        }
      } finally {
        if (!cancelled) setLogoLoading(false);
      }
    }

    void loadLogo();
    return () => {
      cancelled = true;
      currentCleanup?.();
    };
  }, [config.logoUrl, logoVersion, localLogoPreviewUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = PREVIEW_W;
    canvas.height = PREVIEW_H;

    if (sample === "custom" && customBitmap) {
      const rect = drawImageFitted(
        ctx,
        customBitmap.source,
        customBitmap.width,
        customBitmap.height,
        PREVIEW_W,
        PREVIEW_H,
        "contain",
        "#171412"
      );

      if (logoBitmap) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(rect.dx, rect.dy, rect.drawW, rect.drawH);
        ctx.clip();
        ctx.translate(rect.dx, rect.dy);
        drawWatermarkOnContext(
          ctx,
          rect.drawW,
          rect.drawH,
          logoBitmap.source,
          config
        );
        ctx.restore();
      }
    } else {
      const activeSampleId = sample === "custom" ? "exterior" : sample;
      const activeOption =
        SAMPLE_OPTIONS.find((item) => item.id === activeSampleId) ??
        SAMPLE_OPTIONS[0];

      if (sampleImage && sampleImage.id === activeOption.id) {
        const rect = drawImageFitted(
          ctx,
          sampleImage.img,
          sampleImage.img.naturalWidth || sampleImage.img.width,
          sampleImage.img.naturalHeight || sampleImage.img.height,
          PREVIEW_W,
          PREVIEW_H,
          activeOption.fit,
          activeOption.bg
        );
        if (logoBitmap) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(rect.dx, rect.dy, rect.drawW, rect.drawH);
          ctx.clip();
          ctx.translate(rect.dx, rect.dy);
          drawWatermarkOnContext(
            ctx,
            rect.drawW,
            rect.drawH,
            logoBitmap.source,
            config
          );
          ctx.restore();
        }
      } else {
        ctx.fillStyle = activeOption.bg;
        ctx.fillRect(0, 0, PREVIEW_W, PREVIEW_H);
      }
    }
  }, [config, sample, sampleImage, customBitmap, logoBitmap]);

  useEffect(() => {
    return () => {
      customBitmap?.cleanup();
    };
  }, [customBitmap]);

  // Hitung area gambar aktif di dalam kanvas untuk overlay drag/resize yang selalu presisi.
  let activeRect: ContentRect | null = null;
  if (sample === "custom" && customBitmap) {
    activeRect = getFittedRect(
      customBitmap.width,
      customBitmap.height,
      PREVIEW_W,
      PREVIEW_H,
      "contain"
    );
  } else {
    const activeSampleId = sample === "custom" ? "exterior" : sample;
    const activeOption =
      SAMPLE_OPTIONS.find((item) => item.id === activeSampleId) ??
      SAMPLE_OPTIONS[0];
    if (sampleImage && sampleImage.id === activeOption.id) {
      activeRect = getFittedRect(
        sampleImage.img.naturalWidth || sampleImage.img.width,
        sampleImage.img.naturalHeight || sampleImage.img.height,
        PREVIEW_W,
        PREVIEW_H,
        activeOption.fit
      );
    }
  }

  const singleBox =
    activeRect && logoBitmap && config.mode === "single"
      ? computeSingleWatermarkBox(
          activeRect.drawW,
          activeRect.drawH,
          logoBitmap.width,
          logoBitmap.height,
          config
        )
      : null;

  const canInteract = Boolean(onChangeConfig && logoBitmap && activeRect);

  function clientToCanvasPoint(clientX: number, clientY: number) {
    const el = stageRef.current;
    if (!el) return { x: 0, y: 0, scaleX: 1, scaleY: 1 };
    const bounds = el.getBoundingClientRect();
    const scaleX = PREVIEW_W / Math.max(1, bounds.width);
    const scaleY = PREVIEW_H / Math.max(1, bounds.height);
    return {
      x: (clientX - bounds.left) * scaleX,
      y: (clientY - bounds.top) * scaleY,
      scaleX,
      scaleY,
    };
  }

  function handleSingleBodyPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!onChangeConfig || !activeRect || !singleBox) return;
    if (event.button !== 0 && event.pointerType === "mouse") return;
    event.preventDefault();
    event.stopPropagation();

    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);

    dragRef.current = {
      kind: "move-single",
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startCenterX: singleBox.x + singleBox.width / 2,
      startCenterY: singleBox.y + singleBox.height / 2,
      boxW: singleBox.width,
      boxH: singleBox.height,
      rect: activeRect,
    };
  }

  function handleResizePointerDown(
    corner: ResizeCorner,
    event: ReactPointerEvent<HTMLButtonElement>
  ) {
    if (!onChangeConfig || !activeRect || !singleBox) return;
    if (event.button !== 0 && event.pointerType === "mouse") return;
    event.preventDefault();
    event.stopPropagation();

    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);

    const centerCanvasX = activeRect.dx + singleBox.x + singleBox.width / 2;
    const centerCanvasY = activeRect.dy + singleBox.y + singleBox.height / 2;
    const pt = clientToCanvasPoint(event.clientX, event.clientY);
    const startDist = Math.max(
      10,
      Math.hypot(pt.x - centerCanvasX, pt.y - centerCanvasY)
    );

    dragRef.current = {
      kind: "resize-single",
      pointerId: event.pointerId,
      corner,
      centerCanvasX,
      centerCanvasY,
      startDist,
      startScale: config.scale,
    };
  }

  function handleTilingPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!onChangeConfig || !activeRect || !logoBitmap || config.mode !== "tiling") {
      return;
    }
    if (event.button !== 0 && event.pointerType === "mouse") return;
    event.preventDefault();

    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);

    const size = computeWatermarkLogoSize(
      activeRect.drawW,
      activeRect.drawH,
      logoBitmap.width,
      logoBitmap.height,
      config.scale
    );
    const clampedSpacing = Math.min(3.0, Math.max(0.8, config.tileSpacing));
    const stepX = Math.max(size.width * 1.15, size.width * clampedSpacing);
    const stepY = Math.max(
      size.height * 1.45,
      size.height * clampedSpacing * 1.25
    );

    dragRef.current = {
      kind: "move-tiling",
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startOffsetX: config.tileOffsetX ?? 0,
      startOffsetY: config.tileOffsetY ?? 0,
      stepX,
      stepY,
    };
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLElement>) {
    const session = dragRef.current;
    if (!session || session.pointerId !== event.pointerId || !onChangeConfig) {
      return;
    }
    event.preventDefault();

    const el = stageRef.current;
    if (!el) return;
    const bounds = el.getBoundingClientRect();
    const scaleX = PREVIEW_W / Math.max(1, bounds.width);
    const scaleY = PREVIEW_H / Math.max(1, bounds.height);

    if (session.kind === "move-single") {
      const dxCanvas = (event.clientX - session.startClientX) * scaleX;
      const dyCanvas = (event.clientY - session.startClientY) * scaleY;
      const minCX = session.boxW / 2;
      const maxCX = Math.max(minCX, session.rect.drawW - session.boxW / 2);
      const minCY = session.boxH / 2;
      const maxCY = Math.max(minCY, session.rect.drawH - session.boxH / 2);

      const nextCX = clamp(session.startCenterX + dxCanvas, minCX, maxCX);
      const nextCY = clamp(session.startCenterY + dyCanvas, minCY, maxCY);

      let normX = nextCX / Math.max(1, session.rect.drawW);
      let normY = nextCY / Math.max(1, session.rect.drawH);

      const snappedX = Math.abs(normX - 0.5) <= SNAP_THRESHOLD;
      const snappedY = Math.abs(normY - 0.5) <= SNAP_THRESHOLD;
      if (snappedX) normX = 0.5;
      if (snappedY) normY = 0.5;

      setSnapGuide({ x: snappedX, y: snappedY });
      onChangeConfig({
        customX: Math.round(normX * 1000) / 1000,
        customY: Math.round(normY * 1000) / 1000,
      });
      return;
    }

    if (session.kind === "resize-single") {
      const pt = clientToCanvasPoint(event.clientX, event.clientY);
      const currentDist = Math.max(
        6,
        Math.hypot(pt.x - session.centerCanvasX, pt.y - session.centerCanvasY)
      );
      const nextScale = clamp(
        session.startScale * (currentDist / session.startDist),
        WATERMARK_MIN_SCALE,
        WATERMARK_MAX_SCALE
      );
      onChangeConfig({
        scale: Math.round(nextScale * 1000) / 1000,
      });
      return;
    }

    if (session.kind === "move-tiling") {
      const dxCanvas = (event.clientX - session.startClientX) * scaleX;
      const dyCanvas = (event.clientY - session.startClientY) * scaleY;
      onChangeConfig({
        tileOffsetX:
          Math.round(wrapUnit(session.startOffsetX + dxCanvas / session.stepX) * 1000) /
          1000,
        tileOffsetY:
          Math.round(wrapUnit(session.startOffsetY + dyCanvas / session.stepY) * 1000) /
          1000,
      });
    }
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLElement>) {
    const session = dragRef.current;
    if (!session || session.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    dragRef.current = null;
    setIsDragging(false);
    setSnapGuide({ x: false, y: false });
  }

  function handleSingleKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (!onChangeConfig || !activeRect || !singleBox) return;
    const step = event.shiftKey ? 0.05 : 0.01;
    const curX =
      config.customX ??
      (singleBox.x + singleBox.width / 2) / Math.max(1, activeRect.drawW);
    const curY =
      config.customY ??
      (singleBox.y + singleBox.height / 2) / Math.max(1, activeRect.drawH);

    if (event.key === "ArrowLeft") {
      event.preventDefault();
      onChangeConfig({
        customX: Math.round(clamp(curX - step, 0, 1) * 1000) / 1000,
        customY: Math.round(curY * 1000) / 1000,
      });
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      onChangeConfig({
        customX: Math.round(clamp(curX + step, 0, 1) * 1000) / 1000,
        customY: Math.round(curY * 1000) / 1000,
      });
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      onChangeConfig({
        customX: Math.round(curX * 1000) / 1000,
        customY: Math.round(clamp(curY - step, 0, 1) * 1000) / 1000,
      });
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      onChangeConfig({
        customX: Math.round(curX * 1000) / 1000,
        customY: Math.round(clamp(curY + step, 0, 1) * 1000) / 1000,
      });
    } else if (event.key === "+" || event.key === "=") {
      event.preventDefault();
      onChangeConfig({
        scale:
          Math.round(
            clamp(config.scale + 0.02, WATERMARK_MIN_SCALE, WATERMARK_MAX_SCALE) *
              1000
          ) / 1000,
      });
    } else if (event.key === "-" || event.key === "_") {
      event.preventDefault();
      onChangeConfig({
        scale:
          Math.round(
            clamp(config.scale - 0.02, WATERMARK_MIN_SCALE, WATERMARK_MAX_SCALE) *
              1000
          ) / 1000,
      });
    }
  }

  async function handleCustomFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setExportMsg(null);
    if (!file.type.startsWith("image/")) {
      setExportMsg("Pilih file gambar JPG, PNG, atau WebP untuk pengujian.");
      return;
    }

    try {
      if (typeof createImageBitmap === "function") {
        const bitmap = await createImageBitmap(file, {
          imageOrientation: "from-image",
        });
        setCustomBitmap((prev) => {
          prev?.cleanup();
          return {
            source: bitmap,
            width: bitmap.width,
            height: bitmap.height,
            cleanup: () => bitmap.close(),
          };
        });
      } else {
        const objectUrl = URL.createObjectURL(file);
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error("Gagal memuat foto uji."));
          el.src = objectUrl;
        });
        setCustomBitmap((prev) => {
          prev?.cleanup();
          return {
            source: img,
            width: img.naturalWidth || img.width,
            height: img.naturalHeight || img.height,
            cleanup: () => URL.revokeObjectURL(objectUrl),
          };
        });
      }
      setCustomFile(file);
      setSample("custom");
    } catch {
      setExportMsg("File foto uji tidak dapat dibaca oleh browser.");
    }
  }

  async function handleDownloadTestResult() {
    if (!customFile || !logoBitmap) return;
    setExporting(true);
    setExportMsg(null);
    try {
      const rendered = await applyWatermarkToFile(customFile, config, {
        logoSourceOverride: logoBitmap.source,
      });
      const url = URL.createObjectURL(rendered.file);
      const link = document.createElement("a");
      link.href = url;
      link.download = `uji-watermark-${rendered.file.name}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      setExportMsg(
        `Hasil uji resolusi asli (${rendered.width}x${rendered.height} px, ${Math.max(
          1,
          Math.round(rendered.file.size / 1024)
        )} KB) diunduh.`
      );
    } catch {
      setExportMsg("Gagal mengekspor hasil uji watermark.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="flex flex-col gap-1.5 lg:gap-3">
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:flex-wrap lg:justify-between lg:overflow-visible lg:pb-0">
        <div
          className="flex shrink-0 items-center gap-1.5 lg:flex-wrap"
          role="group"
          aria-label="Pilih latar simulasi pratinjau"
        >
          {SAMPLE_OPTIONS.map((item) => {
            const active = sample === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSample(item.id)}
                className={`vk-btn shrink-0 !min-h-[32px] !px-2.5 !text-[11.5px] lg:!min-h-[40px] lg:!px-3 lg:!text-[13px] ${
                  active ? "vk-btn--primary" : ""
                }`}
              >
                <span>{item.label}</span>
              </button>
            );
          })}
          {customFile ? (
            <button
              type="button"
              aria-pressed={sample === "custom"}
              onClick={() => setSample("custom")}
              className={`vk-btn shrink-0 !min-h-[32px] !px-2.5 !text-[11.5px] lg:!min-h-[40px] lg:!px-3 lg:!text-[13px] ${
                sample === "custom" ? "vk-btn--primary" : ""
              }`}
            >
              <span>Foto Anda</span>
            </button>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 lg:flex-wrap">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => void handleCustomFileSelect(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="vk-btn shrink-0 !min-h-[32px] !px-2.5 !text-[11.5px] lg:!min-h-[40px] lg:!px-3 lg:!text-[13px]"
          >
            <Upload size={14} aria-hidden="true" />
            <span className="lg:hidden">Uji Foto</span>
            <span className="hidden lg:inline">Uji Foto Sendiri</span>
          </button>
          {customFile && logoBitmap ? (
            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleDownloadTestResult()}
              className="vk-btn vk-btn--ink shrink-0 !min-h-[32px] !px-2.5 !text-[11.5px] lg:hidden"
            >
              <Download size={14} aria-hidden="true" />
              <span>{exporting ? "..." : "Unduh"}</span>
            </button>
          ) : null}
          {canInteract &&
          config.mode === "tiling" &&
          ((config.tileOffsetX ?? 0) !== 0 || (config.tileOffsetY ?? 0) !== 0) ? (
            <button
              type="button"
              onClick={() =>
                onChangeConfig?.({ tileOffsetX: 0, tileOffsetY: 0 })
              }
              className="vk-btn shrink-0 !min-h-[32px] !px-2.5 !text-[11.5px] lg:hidden"
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>Reset Pola</span>
            </button>
          ) : null}
          {customFile ? (
            <button
              type="button"
              onClick={() => {
                setCustomFile(null);
                setCustomBitmap((prev) => {
                  prev?.cleanup();
                  return null;
                });
                setSample("exterior");
                setExportMsg(null);
              }}
              className="vk-btn shrink-0 !min-h-[32px] !px-2 !text-[11.5px] lg:!min-h-[40px] lg:!px-2.5 lg:!text-[13px]"
              aria-label="Hapus foto uji lokal"
            >
              <RotateCcw size={14} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      <div
        ref={stageRef}
        className="relative mx-auto w-full max-w-[min(100%,calc(25vh*1.6))] sm:max-w-[min(100%,calc(30vh*1.6))] lg:max-w-none aspect-[16/10] overflow-hidden rounded-xl border select-none"
        style={{
          borderColor: "var(--vk-color-border)",
          backgroundColor: "var(--vk-color-surface-alt)",
        }}
      >
        <canvas
          ref={canvasRef}
          width={PREVIEW_W}
          height={PREVIEW_H}
          role="img"
          aria-label="Pratinjau langsung hasil penerapan watermark pada gambar"
          className="h-full w-full block object-contain pointer-events-none"
        />

        {/* Garis bantu tengah saat logo diseret tepat ke sumbu horizontal/vertikal */}
        {isDragging && activeRect && snapGuide.x ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute border-l-2 border-dashed border-[#0F5132]"
            style={{
              left: `${((activeRect.dx + activeRect.drawW / 2) / PREVIEW_W) * 100}%`,
              top: `${(activeRect.dy / PREVIEW_H) * 100}%`,
              height: `${(activeRect.drawH / PREVIEW_H) * 100}%`,
            }}
          />
        ) : null}
        {isDragging && activeRect && snapGuide.y ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute border-t-2 border-dashed border-[#0F5132]"
            style={{
              top: `${((activeRect.dy + activeRect.drawH / 2) / PREVIEW_H) * 100}%`,
              left: `${(activeRect.dx / PREVIEW_W) * 100}%`,
              width: `${(activeRect.drawW / PREVIEW_W) * 100}%`,
            }}
          />
        ) : null}

        {/* Overlay geser pola untuk Mode Tiling */}
        {canInteract && config.mode === "tiling" && activeRect ? (
          <div
            onPointerDown={handleTilingPointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            aria-label="Area seret untuk menggeser pola watermark tiling"
            className={`absolute touch-none ${
              isDragging ? "cursor-grabbing" : "cursor-grab"
            }`}
            style={{
              left: `${(activeRect.dx / PREVIEW_W) * 100}%`,
              top: `${(activeRect.dy / PREVIEW_H) * 100}%`,
              width: `${(activeRect.drawW / PREVIEW_W) * 100}%`,
              height: `${(activeRect.drawH / PREVIEW_H) * 100}%`,
            }}
          />
        ) : null}

        {/* Overlay kotak geser & 4 titik sudut ubah ukuran untuk Mode Single */}
        {canInteract && config.mode === "single" && activeRect && singleBox ? (
          <div
            role="group"
            tabIndex={0}
            aria-label="Logo watermark. Seret untuk menggeser, tarik titik sudut untuk mengubah ukuran, atau gunakan tombol panah serta plus dan minus."
            onKeyDown={handleSingleKeyDown}
            onPointerDown={handleSingleBodyPointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`absolute touch-none rounded-md border-2 border-dashed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5132] ${
              isDragging
                ? "border-[#0F5132] bg-[#0F5132]/10 cursor-grabbing"
                : "border-[#0F5132]/85 hover:border-[#0F5132] hover:bg-[#0F5132]/5 cursor-grab"
            }`}
            style={{
              left: `${((activeRect.dx + singleBox.x) / PREVIEW_W) * 100}%`,
              top: `${((activeRect.dy + singleBox.y) / PREVIEW_H) * 100}%`,
              width: `${(singleBox.width / PREVIEW_W) * 100}%`,
              height: `${(singleBox.height / PREVIEW_H) * 100}%`,
              boxShadow: "0 0 0 1px rgba(255,255,255,0.65)",
            }}
          >
            {(["nw", "ne", "sw", "se"] as const).map((corner) => (
              <button
                key={corner}
                type="button"
                tabIndex={-1}
                aria-label={`Ubah ukuran logo dari sudut ${corner.toUpperCase()}`}
                onPointerDown={(e) => handleResizePointerDown(corner, e)}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className={`absolute ${CORNER_POSITIONS[corner]} flex h-8 w-8 items-center justify-center touch-none bg-transparent border-0 p-0 ${CORNER_CURSORS[corner]}`}
              >
                <span
                  aria-hidden="true"
                  className="block h-3.5 w-3.5 rounded-full border-2 border-[#0F5132] bg-white shadow-sm"
                />
              </button>
            ))}
          </div>
        ) : null}

        {logoLoading || sampleLoading ? (
          <div
            className="absolute inset-0 flex items-center justify-center bg-black/35 text-white text-[13px] font-semibold pointer-events-none"
            role="status"
          >
            {logoLoading
              ? "Memuat logo watermark..."
              : "Memuat gambar pratinjau 3D..."}
          </div>
        ) : null}
      </div>

      <div className="hidden lg:flex flex-wrap items-center justify-between gap-2">
        <p
          className="bento-hint !text-[12.5px] inline-flex items-center gap-1.5"
          style={{ margin: 0 }}
        >
          {canInteract ? (
            <>
              <Move size={13} className="shrink-0" aria-hidden="true" />
              <span>
                {config.mode === "single"
                  ? "Seret logo untuk menggeser bebas, tarik titik sudut untuk memperbesar atau memperkecil."
                  : "Seret area pratinjau untuk menggeser posisi pola watermark tiling."}
              </span>
            </>
          ) : customFile ? (
            <span>
              Foto uji lokal: {customFile.name} (tidak diunggah ke server).
            </span>
          ) : (
            <span>
              Pratinjau menggunakan mesin komposit yang sama persis dengan
              proses upload.
            </span>
          )}
        </p>

        <div className="flex flex-wrap items-center gap-1.5">
          {canInteract &&
          config.mode === "tiling" &&
          ((config.tileOffsetX ?? 0) !== 0 || (config.tileOffsetY ?? 0) !== 0) ? (
            <button
              type="button"
              onClick={() =>
                onChangeConfig?.({ tileOffsetX: 0, tileOffsetY: 0 })
              }
              className="vk-btn !min-h-[36px] !px-2.5 !text-[12.5px]"
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>Reset Posisi Pola</span>
            </button>
          ) : null}
          {customFile && logoBitmap ? (
            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleDownloadTestResult()}
              className="vk-btn vk-btn--ink !min-h-[40px] !px-3 !text-[13px]"
            >
              <Download size={15} aria-hidden="true" />
              <span>{exporting ? "Memproses..." : "Unduh Hasil Uji"}</span>
            </button>
          ) : null}
        </div>
      </div>

      {logoLoadError ? (
        <div
          className="bento-banner bento-banner--err !py-1.5 !px-2.5 !text-[11.5px] lg:!text-[13px]"
          role="alert"
        >
          <span>{logoLoadError}</span>
        </div>
      ) : null}

      {exportMsg ? (
        <div
          className="bento-banner bento-banner--ok !py-1.5 !px-2.5 !text-[11.5px] lg:!text-[13px]"
          role="status"
        >
          <span>{exportMsg}</span>
        </div>
      ) : null}
    </div>
  );
}
