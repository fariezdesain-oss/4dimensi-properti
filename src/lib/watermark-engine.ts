import {
  DEFAULT_WATERMARK_LOGO_URL,
  isCustomWatermarkLogo,
  shouldPreferLosslessOutput,
  WATERMARK_MAX_SCALE,
  WATERMARK_MIN_SCALE,
  type WatermarkAssetCategory,
  type WatermarkConfig,
} from "./watermark-config";

export const MAX_CLOUDINARY_UPLOAD_BYTES = Math.floor(9.5 * 1024 * 1024);

export interface WatermarkBox {
  x: number;
  y: number;
  width: number;
  height: number;
  rotationRad: number;
  opacityMultiplier: number;
}

export interface ExportAttempt {
  mime: "image/png" | "image/webp" | "image/jpeg";
  quality?: number;
  maxDimension?: number;
}

export interface WatermarkRenderResult {
  file: File;
  width: number;
  height: number;
  mimeType: string;
}

export type CanvasDrawableImage =
  | HTMLImageElement
  | HTMLCanvasElement
  | ImageBitmap;

export function createDeterministicHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

export function computeWatermarkLogoSize(
  canvasW: number,
  canvasH: number,
  logoW: number,
  logoH: number,
  scale: number
): { width: number; height: number } {
  const safeCanvasW = Math.max(1, canvasW);
  const safeCanvasH = Math.max(1, canvasH);
  const safeLogoW = Math.max(1, logoW);
  const safeLogoH = Math.max(1, logoH);
  const clampedScale = Math.min(
    WATERMARK_MAX_SCALE,
    Math.max(WATERMARK_MIN_SCALE, scale)
  );

  // Gunakan rata-rata geometris agar proporsi seimbang pada foto landscape, portrait, maupun siteplan lebar.
  const referenceDim = Math.sqrt(safeCanvasW * safeCanvasH);
  const targetMaxDim = Math.max(24, referenceDim * clampedScale);
  const logoAspect = safeLogoW / safeLogoH;

  let width: number;
  let height: number;
  if (logoAspect >= 1) {
    width = targetMaxDim;
    height = targetMaxDim / logoAspect;
  } else {
    height = targetMaxDim;
    width = targetMaxDim * logoAspect;
  }

  // Batasi agar tidak pernah melebihi 85% lebar/tinggi kanvas.
  const maxW = safeCanvasW * 0.85;
  const maxH = safeCanvasH * 0.85;
  if (width > maxW) {
    const ratio = maxW / width;
    width = maxW;
    height *= ratio;
  }
  if (height > maxH) {
    const ratio = maxH / height;
    height = maxH;
    width *= ratio;
  }

  return {
    width: Math.max(1, Math.round(width)),
    height: Math.max(1, Math.round(height)),
  };
}

export function computeSingleWatermarkBox(
  canvasW: number,
  canvasH: number,
  logoW: number,
  logoH: number,
  config: Pick<WatermarkConfig, "position" | "scale" | "marginPercent"> &
    Partial<Pick<WatermarkConfig, "customX" | "customY">>
): WatermarkBox {
  const size = computeWatermarkLogoSize(
    canvasW,
    canvasH,
    logoW,
    logoH,
    config.scale
  );

  // Jika user menyeret logo secara bebas di pratinjau, gunakan koordinat ternormalisasi agar konsisten di semua resolusi.
  if (
    typeof config.customX === "number" &&
    typeof config.customY === "number" &&
    Number.isFinite(config.customX) &&
    Number.isFinite(config.customY)
  ) {
    const rawX = config.customX * canvasW - size.width / 2;
    const rawY = config.customY * canvasH - size.height / 2;
    const clampedX = Math.max(0, Math.min(canvasW - size.width, rawX));
    const clampedY = Math.max(0, Math.min(canvasH - size.height, rawY));
    return {
      x: Math.round(clampedX),
      y: Math.round(clampedY),
      width: size.width,
      height: size.height,
      rotationRad: 0,
      opacityMultiplier: 1,
    };
  }

  const marginX = Math.max(
    4,
    Math.round(Math.min(canvasW, canvasH) * config.marginPercent)
  );
  const marginY = marginX;

  let x = (canvasW - size.width) / 2;
  let y = (canvasH - size.height) / 2;

  switch (config.position) {
    case "top-left":
      x = marginX;
      y = marginY;
      break;
    case "top-center":
      x = (canvasW - size.width) / 2;
      y = marginY;
      break;
    case "top-right":
      x = canvasW - size.width - marginX;
      y = marginY;
      break;
    case "center-left":
      x = marginX;
      y = (canvasH - size.height) / 2;
      break;
    case "center":
      x = (canvasW - size.width) / 2;
      y = (canvasH - size.height) / 2;
      break;
    case "center-right":
      x = canvasW - size.width - marginX;
      y = (canvasH - size.height) / 2;
      break;
    case "bottom-left":
      x = marginX;
      y = canvasH - size.height - marginY;
      break;
    case "bottom-center":
      x = (canvasW - size.width) / 2;
      y = canvasH - size.height - marginY;
      break;
    case "bottom-right":
      x = canvasW - size.width - marginX;
      y = canvasH - size.height - marginY;
      break;
    default:
      x = (canvasW - size.width) / 2;
      y = (canvasH - size.height) / 2;
      break;
  }

  return {
    x: Math.round(x),
    y: Math.round(y),
    width: size.width,
    height: size.height,
    rotationRad: 0,
    opacityMultiplier: 1,
  };
}

export function computeTilingWatermarkBoxes(
  canvasW: number,
  canvasH: number,
  logoW: number,
  logoH: number,
  config: Pick<
    WatermarkConfig,
    "scale" | "tileAngle" | "tileSpacing" | "antiTamperBlend"
  > &
    Partial<Pick<WatermarkConfig, "tileOffsetX" | "tileOffsetY">>
): WatermarkBox[] {
  const size = computeWatermarkLogoSize(
    canvasW,
    canvasH,
    logoW,
    logoH,
    config.scale
  );
  const clampedSpacing = Math.min(3.0, Math.max(0.8, config.tileSpacing));
  const stepX = Math.max(size.width * 1.15, size.width * clampedSpacing);
  const stepY = Math.max(size.height * 1.45, size.height * clampedSpacing * 1.25);

  const rawOffX = config.tileOffsetX ?? 0;
  const rawOffY = config.tileOffsetY ?? 0;
  const normOffX = ((rawOffX % 1) + 1) % 1;
  const normOffY = ((rawOffY % 1) + 1) % 1;
  const phaseX = normOffX * stepX;
  const phaseY = normOffY * stepY;

  const baseAngleRad = (config.tileAngle * Math.PI) / 180;
  const boxes: WatermarkBox[] = [];

  const padX = stepX * 2;
  const padY = stepY * 2;
  const cols = Math.ceil((canvasW + padX * 2) / stepX);
  const rows = Math.ceil((canvasH + padY * 2) / stepY);

  for (let row = 0; row <= rows; row += 1) {
    const rowOffset = row % 2 === 1 ? stepX * 0.5 : 0;
    for (let col = 0; col <= cols; col += 1) {
      const baseX = -padX + col * stepX + rowOffset + phaseX;
      const baseY = -padY + row * stepY + phaseY;

      let jitterX = 0;
      let jitterY = 0;
      let jitterAngleRad = 0;
      let opacityMultiplier = 1;

      if (config.antiTamperBlend) {
        const h1 = createDeterministicHash(`jx:${row}:${col}`);
        const h2 = createDeterministicHash(`jy:${row}:${col}`);
        const h3 = createDeterministicHash(`ja:${row}:${col}`);
        const h4 = createDeterministicHash(`jo:${row}:${col}`);
        // Pergeseran mikro dan rotasi halus (+-2 derajat) agar pola tidak kaku untuk penghapusan otomatis.
        jitterX = (h1 - 0.5) * size.width * 0.14;
        jitterY = (h2 - 0.5) * size.height * 0.14;
        jitterAngleRad = ((h3 - 0.5) * 4 * Math.PI) / 180;
        opacityMultiplier = 0.88 + h4 * 0.24;
      }

      const x = baseX + jitterX;
      const y = baseY + jitterY;
      const cx = x + size.width / 2;
      const cy = y + size.height / 2;
      const diag = Math.hypot(size.width, size.height) * 0.6;

      if (
        cx + diag < 0 ||
        cx - diag > canvasW ||
        cy + diag < 0 ||
        cy - diag > canvasH
      ) {
        continue;
      }

      boxes.push({
        x,
        y,
        width: size.width,
        height: size.height,
        rotationRad: baseAngleRad + jitterAngleRad,
        opacityMultiplier,
      });
    }
  }

  return boxes;
}

export function selectExportPlan(
  fileType: string,
  category?: WatermarkAssetCategory
): ExportAttempt[] {
  if (shouldPreferLosslessOutput(fileType, category)) {
    return [
      { mime: "image/png" },
      { mime: "image/webp", quality: 0.98 },
      { mime: "image/webp", quality: 0.95 },
      { mime: "image/jpeg", quality: 0.96 },
      { mime: "image/webp", quality: 0.94, maxDimension: 4096 },
      { mime: "image/jpeg", quality: 0.9, maxDimension: 4096 },
    ];
  }

  return [
    { mime: "image/webp", quality: 0.97 },
    { mime: "image/webp", quality: 0.95 },
    { mime: "image/jpeg", quality: 0.96 },
    { mime: "image/jpeg", quality: 0.92 },
    { mime: "image/webp", quality: 0.94, maxDimension: 4096 },
    { mime: "image/jpeg", quality: 0.9, maxDimension: 4096 },
  ];
}

function getDrawableSize(img: CanvasDrawableImage): {
  width: number;
  height: number;
} {
  if ("naturalWidth" in img && img.naturalWidth > 0) {
    return { width: img.naturalWidth, height: img.naturalHeight };
  }
  return { width: img.width, height: img.height };
}

/**
 * Progressive step-down scaling agar tepi logo tetap tajam bebas gerigi saat diperkecil jauh.
 */
function createScaledLogoCanvas(
  source: CanvasDrawableImage,
  targetW: number,
  targetH: number
): HTMLCanvasElement {
  const srcSize = getDrawableSize(source);
  const finalW = Math.max(1, Math.round(targetW));
  const finalH = Math.max(1, Math.round(targetH));

  let currentCanvas: HTMLCanvasElement = document.createElement("canvas");
  let currentW = Math.max(1, srcSize.width);
  let currentH = Math.max(1, srcSize.height);

  if (currentW <= finalW * 2 && currentH <= finalH * 2) {
    currentCanvas.width = finalW;
    currentCanvas.height = finalH;
    const ctx = currentCanvas.getContext("2d");
    if (ctx) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(source, 0, 0, finalW, finalH);
    }
    return currentCanvas;
  }

  currentCanvas.width = currentW;
  currentCanvas.height = currentH;
  const initCtx = currentCanvas.getContext("2d");
  if (initCtx) {
    initCtx.drawImage(source, 0, 0, currentW, currentH);
  }

  while (currentW * 0.5 > finalW && currentH * 0.5 > finalH) {
    const nextW = Math.max(finalW, Math.round(currentW * 0.5));
    const nextH = Math.max(finalH, Math.round(currentH * 0.5));
    const stepCanvas = document.createElement("canvas");
    stepCanvas.width = nextW;
    stepCanvas.height = nextH;
    const stepCtx = stepCanvas.getContext("2d");
    if (stepCtx) {
      stepCtx.imageSmoothingEnabled = true;
      stepCtx.imageSmoothingQuality = "high";
      stepCtx.drawImage(currentCanvas, 0, 0, currentW, currentH, 0, 0, nextW, nextH);
    }
    currentCanvas.width = 0;
    currentCanvas.height = 0;
    currentCanvas = stepCanvas;
    currentW = nextW;
    currentH = nextH;
  }

  const finalCanvas = document.createElement("canvas");
  finalCanvas.width = finalW;
  finalCanvas.height = finalH;
  const finalCtx = finalCanvas.getContext("2d");
  if (finalCtx) {
    finalCtx.imageSmoothingEnabled = true;
    finalCtx.imageSmoothingQuality = "high";
    finalCtx.drawImage(currentCanvas, 0, 0, currentW, currentH, 0, 0, finalW, finalH);
  }
  currentCanvas.width = 0;
  currentCanvas.height = 0;
  return finalCanvas;
}

function drawOpticalLogoPlacement(
  ctx: CanvasRenderingContext2D,
  logoCanvas: HTMLCanvasElement,
  box: WatermarkBox,
  baseOpacity: number,
  antiTamperBlend: boolean
) {
  const effectiveOpacity = Math.min(
    1,
    Math.max(0.02, baseOpacity * box.opacityMultiplier)
  );
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;

  ctx.save();
  ctx.translate(cx, cy);
  if (box.rotationRad !== 0) {
    ctx.rotate(box.rotationRad);
  }

  if (antiTamperBlend) {
    const blurBase = Math.max(1.5, Math.min(10, box.height * 0.045));

    // Lapisan 1: kontras tepi mikro agar terbaca di latar terang, gelap, maupun denah putih.
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = Math.min(0.45, effectiveOpacity * 0.48);
    ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
    ctx.shadowBlur = blurBase;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.max(1, blurBase * 0.25);
    ctx.drawImage(
      logoCanvas,
      -box.width / 2,
      -box.height / 2,
      box.width,
      box.height
    );
    ctx.restore();

    // Lapisan 2: modulasi luminansi non-linear (soft-light) agar menyatu ke tekstur asli.
    ctx.save();
    ctx.globalCompositeOperation = "soft-light";
    ctx.globalAlpha = Math.min(0.75, effectiveOpacity * 0.9);
    ctx.drawImage(
      logoCanvas,
      -box.width / 2,
      -box.height / 2,
      box.width,
      box.height
    );
    ctx.restore();
  }

  // Lapisan 3: logo utama yang tajam sesuai opacity pilihan user.
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = effectiveOpacity;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    logoCanvas,
    -box.width / 2,
    -box.height / 2,
    box.width,
    box.height
  );

  ctx.restore();
}

export function drawWatermarkOnContext(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  logoSource: CanvasDrawableImage,
  config: WatermarkConfig
) {
  const logoSize = getDrawableSize(logoSource);
  if (logoSize.width <= 0 || logoSize.height <= 0) return;

  // Jaring latar mikro (~4% opacity) untuk mode single bila securityWeave aktif.
  if (config.mode === "single" && config.securityWeave) {
    const weaveBoxes = computeTilingWatermarkBoxes(
      canvasW,
      canvasH,
      logoSize.width,
      logoSize.height,
      {
        scale: Math.max(0.08, Math.min(0.16, config.scale * 0.65)),
        tileAngle: -28,
        tileSpacing: 1.75,
        antiTamperBlend: true,
      }
    );
    const weaveW = weaveBoxes[0]?.width ?? Math.round(canvasW * 0.12);
    const weaveH = weaveBoxes[0]?.height ?? Math.round(canvasH * 0.12);
    const weaveLogoCanvas = createScaledLogoCanvas(logoSource, weaveW, weaveH);
    try {
      for (const box of weaveBoxes) {
        drawOpticalLogoPlacement(ctx, weaveLogoCanvas, box, 0.045, true);
      }
    } finally {
      weaveLogoCanvas.width = 0;
      weaveLogoCanvas.height = 0;
    }
  }

  const boxes =
    config.mode === "tiling"
      ? computeTilingWatermarkBoxes(
          canvasW,
          canvasH,
          logoSize.width,
          logoSize.height,
          config
        )
      : [
          computeSingleWatermarkBox(
            canvasW,
            canvasH,
            logoSize.width,
            logoSize.height,
            config
          ),
        ];

  if (boxes.length === 0) return;

  const mainLogoCanvas = createScaledLogoCanvas(
    logoSource,
    boxes[0].width,
    boxes[0].height
  );

  try {
    for (const box of boxes) {
      drawOpticalLogoPlacement(
        ctx,
        mainLogoCanvas,
        box,
        config.opacity,
        config.antiTamperBlend
      );
    }
  } finally {
    mainLogoCanvas.width = 0;
    mainLogoCanvas.height = 0;
  }
}

async function decodeImageFromBlob(blob: Blob): Promise<{
  source: CanvasDrawableImage;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(blob, {
        imageOrientation: "from-image",
      });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback ke HTMLImageElement bila opsi imageOrientation tidak didukung browser.
    }
  }

  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Gagal membaca file gambar."));
      el.src = objectUrl;
    });
    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

export async function loadWatermarkLogoBitmap(
  logoSrc: string
): Promise<{
  source: CanvasDrawableImage;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  const res = await fetch(logoSrc, { cache: "no-store" });
  if (!res.ok) {
    throw new Error("Gagal memuat file logo watermark dari server.");
  }
  const blob = await res.blob();
  return decodeImageFromBlob(blob);
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: string,
  quality?: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mime, quality);
  });
}

function replaceFileExtension(name: string, mime: string): string {
  const base = name.replace(/\.[^/.]+$/, "") || "gambar";
  if (mime === "image/png") return `${base}.png`;
  if (mime === "image/webp") return `${base}.webp`;
  return `${base}.jpg`;
}

export async function applyWatermarkToFile(
  file: File,
  config: WatermarkConfig,
  options?: {
    assetCategory?: WatermarkAssetCategory;
    logoSourceOverride?: CanvasDrawableImage;
    logoProxyUrl?: string;
    maxBytes?: number;
  }
): Promise<WatermarkRenderResult> {
  const maxBytes = options?.maxBytes ?? MAX_CLOUDINARY_UPLOAD_BYTES;
  const decodedBase = await decodeImageFromBlob(file);

  let logoCleanup: (() => void) | null = null;
  let logoSource: CanvasDrawableImage;

  try {
    if (options?.logoSourceOverride) {
      logoSource = options.logoSourceOverride;
    } else {
      const logoSrc =
        options?.logoProxyUrl ??
        (isCustomWatermarkLogo(config.logoUrl)
          ? `/api/settings/watermark/logo?v=${encodeURIComponent(config.updatedAt ?? "0")}`
          : DEFAULT_WATERMARK_LOGO_URL);
      const decodedLogo = await loadWatermarkLogoBitmap(logoSrc);
      logoSource = decodedLogo.source;
      logoCleanup = decodedLogo.cleanup;
    }

    const attempts = selectExportPlan(file.type, options?.assetCategory);
    let lastBlob: Blob | null = null;
    let lastMime: string = attempts[0]?.mime ?? "image/png";
    let lastWidth = decodedBase.width;
    let lastHeight = decodedBase.height;

    const canvas = document.createElement("canvas");
    try {
      const renderAtSize = (targetW: number, targetH: number) => {
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          throw new Error("Browser tidak mendukung kanvas 2D untuk watermark.");
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(decodedBase.source, 0, 0, targetW, targetH);
        drawWatermarkOnContext(ctx, targetW, targetH, logoSource, config);
      };

      // Render pertama selalu pada resolusi asli 100%.
      let renderedMaxDim = 0;
      renderAtSize(decodedBase.width, decodedBase.height);
      lastWidth = decodedBase.width;
      lastHeight = decodedBase.height;

      let currentWidth = lastWidth;
      let currentHeight = lastHeight;
      for (const attempt of attempts) {
        if (attempt.maxDimension && attempt.maxDimension !== renderedMaxDim) {
          const maxSide = Math.max(decodedBase.width, decodedBase.height);
          if (maxSide > attempt.maxDimension) {
            const ratio = attempt.maxDimension / maxSide;
            const scaledW = Math.max(1, Math.round(decodedBase.width * ratio));
            const scaledH = Math.max(1, Math.round(decodedBase.height * ratio));
            renderAtSize(scaledW, scaledH);
            renderedMaxDim = attempt.maxDimension;
            currentWidth = scaledW;
            currentHeight = scaledH;
          }
        }

        const blob = await canvasToBlob(canvas, attempt.mime, attempt.quality);
        if (!blob) continue;

        // Pastikan browser benar-benar menghasilkan mime yang diminta (mis. WebP di browser lama jatuh ke PNG).
        if (blob.type !== attempt.mime && attempt.mime !== "image/png") {
          continue;
        }

        lastBlob = blob;
        lastMime = blob.type || attempt.mime;
        lastWidth = currentWidth;
        lastHeight = currentHeight;

        if (blob.size <= maxBytes) {
          break;
        }
      }

      if (!lastBlob) {
        throw new Error("Gagal merender gambar berwatermark.");
      }

      const outputFile = new File(
        [lastBlob],
        replaceFileExtension(file.name, lastMime),
        { type: lastMime, lastModified: Date.now() }
      );

      return {
        file: outputFile,
        width: lastWidth,
        height: lastHeight,
        mimeType: lastMime,
      };
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  } finally {
    decodedBase.cleanup();
    logoCleanup?.();
  }
}
