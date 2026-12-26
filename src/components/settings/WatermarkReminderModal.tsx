"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, ExternalLink, Stamp } from "lucide-react";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import {
  OFFLINE_MUTATION_MESSAGE,
  useOnlineStatus,
} from "@/lib/use-online-status";
import { emitRealtimeDataUpdate } from "@/lib/use-realtime-sync";
import {
  getCachedWatermarkConfig,
  setCachedWatermarkConfig,
} from "@/lib/watermark-client";
import {
  DEFAULT_WATERMARK_CONFIG,
  watermarkConfigSchema,
  type WatermarkConfig,
} from "@/lib/watermark-config";
import {
  buildQuickEnableWatermarkPayload,
  formatWatermarkDefaultSummary,
  shouldPromptWatermarkReminder,
} from "@/lib/watermark-reminder";

export interface UseWatermarkReminderOptions {
  autoPromptOnOpen?: boolean;
  contextLabel?: string;
  sessionKey?: string | number | boolean;
}

export interface WatermarkReminderModalProps {
  open: boolean;
  config: WatermarkConfig | null;
  contextLabel?: string;
  hasPendingUpload: boolean;
  enabling: boolean;
  errorMsg: string | null;
  onEnableNow: () => void;
  onContinueWithoutWatermark: () => void;
  onClose: () => void;
}

export function useWatermarkReminder(options?: UseWatermarkReminderOptions) {
  const autoPromptOnOpen = options?.autoPromptOnOpen ?? false;
  const contextLabel = options?.contextLabel;
  const sessionKey = options?.sessionKey;
  const isOnline = useOnlineStatus();

  const [open, setOpen] = useState(false);
  const [config, setConfig] = useState<WatermarkConfig | null>(null);
  const [enabling, setEnabling] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hasPendingUpload, setHasPendingUpload] = useState(false);

  const pendingActionRef = useRef<(() => void | Promise<void>) | null>(null);
  const dismissedThisVisitRef = useRef(false);
  const activatedThisVisitRef = useRef(false);

  useEffect(() => {
    dismissedThisVisitRef.current = false;
    activatedThisVisitRef.current = false;
    pendingActionRef.current = null;
  }, [sessionKey]);

  const flushPendingAction = useCallback(() => {
    const action = pendingActionRef.current;
    pendingActionRef.current = null;
    setHasPendingUpload(false);
    if (action) {
      void action();
    }
  }, []);

  useEffect(() => {
    if (!autoPromptOnOpen || !isOnline) return;
    let cancelled = false;

    void (async () => {
      const cfg = await getCachedWatermarkConfig(true);
      if (cancelled) return;
      if (cfg.enabled) {
        activatedThisVisitRef.current = true;
        return;
      }
      if (
        shouldPromptWatermarkReminder({
          enabled: cfg.enabled,
          alreadyDismissedInVisit:
            dismissedThisVisitRef.current || activatedThisVisitRef.current,
        })
      ) {
        setConfig(cfg);
        setErrorMsg(null);
        setHasPendingUpload(false);
        setOpen(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [autoPromptOnOpen, isOnline]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    const recheckWatermarkStatus = () => {
      void (async () => {
        const cfg = await getCachedWatermarkConfig(true);
        if (cancelled) return;
        setConfig(cfg);
        if (cfg.enabled) {
          activatedThisVisitRef.current = true;
          setErrorMsg(null);
          setOpen(false);
          flushPendingAction();
        }
      })();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        recheckWatermarkStatus();
      }
    };

    window.addEventListener("focus", recheckWatermarkStatus);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", recheckWatermarkStatus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [open, flushPendingAction]);

  const guardPhotoUpload = useCallback(
    async (action: () => void | Promise<void>) => {
      if (activatedThisVisitRef.current || dismissedThisVisitRef.current) {
        await action();
        return;
      }

      const cfg = await getCachedWatermarkConfig(true);
      if (cfg.enabled) {
        activatedThisVisitRef.current = true;
        await action();
        return;
      }

      pendingActionRef.current = action;
      setConfig(cfg);
      setErrorMsg(null);
      setHasPendingUpload(true);
      setOpen(true);
    },
    []
  );

  const handleEnableNow = useCallback(async () => {
    setErrorMsg(null);
    if (!isOnline) {
      setErrorMsg(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    setEnabling(true);
    try {
      const payload = buildQuickEnableWatermarkPayload(
        config ?? DEFAULT_WATERMARK_CONFIG
      );
      const res = await fetch("/api/settings/watermark", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => null)) as {
        watermark?: unknown;
        error?: string;
      } | null;

      if (!res.ok || !data?.watermark) {
        setErrorMsg(
          data?.error ??
            "Gagal mengaktifkan watermark akun Anda. Silakan coba lagi."
        );
        return;
      }

      const parsed = watermarkConfigSchema.safeParse(data.watermark);
      const nextConfig = parsed.success ? parsed.data : payload;
      setCachedWatermarkConfig(nextConfig);
      setConfig(nextConfig);
      activatedThisVisitRef.current = true;
      emitRealtimeDataUpdate();
      setOpen(false);
      flushPendingAction();
    } catch {
      setErrorMsg(
        "Koneksi terputus saat mengaktifkan watermark. Periksa sinyal lalu coba lagi."
      );
    } finally {
      setEnabling(false);
    }
  }, [config, flushPendingAction, isOnline]);

  const handleContinueWithoutWatermark = useCallback(() => {
    if (enabling) return;
    dismissedThisVisitRef.current = true;
    setErrorMsg(null);
    setOpen(false);
    flushPendingAction();
  }, [enabling, flushPendingAction]);

  const handleClose = useCallback(() => {
    if (enabling) return;
    pendingActionRef.current = null;
    setHasPendingUpload(false);
    setErrorMsg(null);
    setOpen(false);
  }, [enabling]);

  const modalProps: WatermarkReminderModalProps = {
    open,
    config,
    contextLabel,
    hasPendingUpload,
    enabling,
    errorMsg,
    onEnableNow: () => void handleEnableNow(),
    onContinueWithoutWatermark: handleContinueWithoutWatermark,
    onClose: handleClose,
  };

  return {
    guardPhotoUpload,
    modalProps,
  };
}

export function WatermarkReminderModal({
  open,
  config,
  contextLabel,
  hasPendingUpload,
  enabling,
  errorMsg,
  onEnableNow,
  onContinueWithoutWatermark,
  onClose,
}: WatermarkReminderModalProps) {
  const effectiveConfig = config ?? DEFAULT_WATERMARK_CONFIG;
  const summary = formatWatermarkDefaultSummary(effectiveConfig);

  return (
    <AccessibleModal
      open={open}
      onClose={onClose}
      title="Watermark Foto Belum Aktif"
      maxWidth="500px"
      compactMobile
      closeOnBackdropClick={false}
      footer={
        <div className="flex w-full flex-col gap-2">
          <button
            type="button"
            disabled={enabling}
            onClick={onEnableNow}
            className="vk-btn vk-btn--primary vk-btn--lg w-full justify-center !min-h-[44px]"
          >
            <Stamp size={16} className="shrink-0" aria-hidden="true" />
            <span>
              {enabling
                ? "Mengaktifkan..."
                : hasPendingUpload
                  ? "Aktifkan & Lanjut Unggah"
                  : "Aktifkan Watermark Sekarang"}
            </span>
          </button>
          <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
            <a
              href="/pengaturan/watermark"
              target="_blank"
              rel="noopener noreferrer"
              className="vk-btn vk-btn--lg w-full justify-center !min-h-[44px] !text-[13px]"
            >
              <ExternalLink size={15} className="shrink-0" aria-hidden="true" />
              <span>Atur Logo & Posisi</span>
            </a>
            <button
              type="button"
              disabled={enabling}
              onClick={onContinueWithoutWatermark}
              className="vk-btn vk-btn--lg w-full justify-center !min-h-[44px] !text-[13px]"
            >
              <span>Lanjut Tanpa Watermark</span>
            </button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="rounded-xl border border-[#D9B866] bg-[#FEF3C7] px-3 py-2.5 text-[#7C4A03] dark:border-amber-700/70 dark:bg-[#3B2A0C] dark:text-[#FDE68A] flex items-start gap-2.5">
          <AlertTriangle
            size={17}
            className="mt-0.5 shrink-0"
            aria-hidden="true"
          />
          <p className="m-0 text-[12.5px] sm:text-[13px] leading-relaxed">
            Watermark pada akun Anda saat ini masih nonaktif.
            {contextLabel ? ` Saat menggunakan ${contextLabel}, foto` : " Foto"}{" "}
            perumahan atau unit yang Anda unggah akan tampil polos tanpa logo
            jika belum diaktifkan.
          </p>
        </div>

        <div className="rounded-xl border border-[#E6E1D8] bg-[#FAF8F5] px-3 py-2.5 dark:border-white/12 dark:bg-white/[0.04] flex flex-col gap-1">
          <span
            className="text-[12px] font-semibold"
            style={{ color: "var(--vk-color-text)" }}
          >
            Pengaturan siap pakai untuk akun Anda:
          </span>
          <span
            className="text-[13px] font-medium"
            style={{ color: "var(--vk-color-primary-text)" }}
          >
            {summary}
          </span>
          <span
            className="text-[12px] leading-snug"
            style={{ color: "var(--vk-color-muted)" }}
          >
            Berlaku khusus untuk akun Anda dan dapat diubah kapan saja di
            Pengaturan Watermark. Membuka Atur Logo & Posisi di tab baru menjaga
            isian form ini tetap aman.
          </span>
        </div>

        {errorMsg ? (
          <div className="bento-banner bento-banner--err" role="alert">
            <span>{errorMsg}</span>
          </div>
        ) : null}
      </div>
    </AccessibleModal>
  );
}
