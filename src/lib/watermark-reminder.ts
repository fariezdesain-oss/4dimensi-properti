import {
  isCustomWatermarkLogo,
  WATERMARK_POSITION_LABELS,
  type WatermarkConfig,
} from "./watermark-config";

export function shouldPromptWatermarkReminder(params: {
  enabled: boolean;
  alreadyDismissedInVisit: boolean;
}): boolean {
  return !params.enabled && !params.alreadyDismissedInVisit;
}

export function buildQuickEnableWatermarkPayload(
  current: WatermarkConfig
): WatermarkConfig {
  return {
    ...current,
    enabled: true,
  };
}

export function formatWatermarkDefaultSummary(config: WatermarkConfig): string {
  const logoLabel = isCustomWatermarkLogo(config.logoUrl)
    ? "Logo pribadi Anda"
    : "Logo bawaan 4Dimensi Properti";
  const opacityPct = Math.round(config.opacity * 100);
  const scalePct = Math.round(config.scale * 100);

  if (config.mode === "tiling") {
    return `${logoLabel} · Mode Tiling · Opacity ${opacityPct}% · Ukuran ${scalePct}%`;
  }

  const posLabel = WATERMARK_POSITION_LABELS[config.position] ?? "Tengah";
  return `${logoLabel} · Posisi ${posLabel} · Opacity ${opacityPct}% · Ukuran ${scalePct}%`;
}
