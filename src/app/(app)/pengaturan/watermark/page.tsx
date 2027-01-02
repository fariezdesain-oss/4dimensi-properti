"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { RotateCcw, Save, ShieldCheck, Trash2, Upload } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { usePageLoading } from "@/components/loading/GlobalLoadingProvider";
import { ScrollReveal } from "@/components/motion";
import { RetroactiveWatermarkPanel } from "@/components/settings/RetroactiveWatermarkPanel";
import { WatermarkPreviewCanvas } from "@/components/settings/WatermarkPreviewCanvas";
import { useDraftUploads } from "@/lib/draft-uploads";
import {
  prepareLogoForUpload,
  requestCloudinarySignature,
  uploadToCloudinaryDirect,
} from "@/lib/image-upload";
import {
  OFFLINE_MUTATION_MESSAGE,
  useOnlineStatus,
} from "@/lib/use-online-status";
import { emitRealtimeDataUpdate } from "@/lib/use-realtime-sync";
import { setCachedWatermarkConfig } from "@/lib/watermark-client";
import {
  DEFAULT_WATERMARK_CONFIG,
  isCustomWatermarkLogo,
  resolveWatermarkLogoUrl,
  WATERMARK_CLOUDINARY_FOLDER,
  WATERMARK_POSITION_LABELS,
  WATERMARK_POSITIONS,
  type WatermarkConfig,
  type WatermarkPosition,
} from "@/lib/watermark-config";

const CHECKERBOARD_STYLE = {
  backgroundImage:
    "linear-gradient(45deg, rgba(128,128,128,0.16) 25%, transparent 25%), linear-gradient(-45deg, rgba(128,128,128,0.16) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(128,128,128,0.16) 75%), linear-gradient(-45deg, transparent 75%, rgba(128,128,128,0.16) 75%)",
  backgroundSize: "16px 16px",
  backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0",
} as const;

export default function PengaturanWatermarkPage() {
  const isOnline = useOnlineStatus();
  const draftUploads = useDraftUploads();
  const draftLogoPublicIdRef = useRef<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const [config, setConfig] = useState<WatermarkConfig>({
    ...DEFAULT_WATERMARK_CONFIG,
  });
  const [logoVersion, setLogoVersion] = useState(1);
  const [loading, setLoading] = useState(true);
  usePageLoading(loading, "Memuat pengaturan watermark...");
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [togglingEnabled, setTogglingEnabled] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [localLogoPreviewUrl, setLocalLogoPreviewUrl] = useState<string | null>(
    null
  );
  const [savedConfigSnapshot, setSavedConfigSnapshot] = useState<string>("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setLoadErr(null);
      try {
        const res = await fetch("/api/settings/watermark", {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          watermark?: WatermarkConfig;
          error?: string;
        };
        if (!res.ok || !data.watermark) {
          if (!cancelled) {
            setLoadErr(
              data.error ?? "Gagal memuat pengaturan watermark dari server."
            );
          }
          return;
        }
        if (!cancelled) {
          setConfig(data.watermark);
          setSavedConfigSnapshot(JSON.stringify(data.watermark));
          setCachedWatermarkConfig(data.watermark);
          setLogoVersion((v) => v + 1);
        }
      } catch {
        if (!cancelled) {
          setLoadErr(
            "Tidak dapat terhubung ke server saat memuat pengaturan watermark."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (localLogoPreviewUrl) {
        URL.revokeObjectURL(localLogoPreviewUrl);
      }
    };
  }, [localLogoPreviewUrl]);

  async function handleLogoSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setStatusMsg(null);
    setErrorMsg(null);

    if (!isOnline) {
      setErrorMsg(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    setUploadingLogo(true);
    try {
      const prepared = await prepareLogoForUpload(file);
      const signed = await requestCloudinarySignature(
        WATERMARK_CLOUDINARY_FOLDER
      );
      const uploaded = await uploadToCloudinaryDirect(prepared, signed);
      draftUploads.replace(draftLogoPublicIdRef.current, uploaded.public_id);
      draftLogoPublicIdRef.current = uploaded.public_id;

      if (localLogoPreviewUrl) {
        URL.revokeObjectURL(localLogoPreviewUrl);
      }
      const nextLocalUrl = URL.createObjectURL(prepared);
      setLocalLogoPreviewUrl(nextLocalUrl);

      setConfig((prev) => ({
        ...prev,
        logoUrl: uploaded.secure_url,
        logoPublicId: uploaded.public_id,
      }));
      setStatusMsg(
        "Logo berhasil diunggah. Tekan Simpan Pengaturan Watermark untuk menerapkan."
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Gagal mengunggah logo watermark. Coba ulangi."
      );
    } finally {
      setUploadingLogo(false);
    }
  }

  function handleRemoveLogo() {
    setStatusMsg(null);
    setErrorMsg(null);
    if (draftLogoPublicIdRef.current) {
      void draftUploads.discard(draftLogoPublicIdRef.current);
      draftLogoPublicIdRef.current = null;
    }
    if (localLogoPreviewUrl) {
      URL.revokeObjectURL(localLogoPreviewUrl);
      setLocalLogoPreviewUrl(null);
    }
    setConfig((prev) => ({
      ...prev,
      logoUrl: null,
      logoPublicId: null,
    }));
    setStatusMsg(
      "Kembali ke logo emas default program. Tekan Simpan Pengaturan Watermark untuk menyimpan perubahan."
    );
  }

  function handleResetDefaults() {
    setStatusMsg(null);
    setErrorMsg(null);
    setConfig((prev) => ({
      ...DEFAULT_WATERMARK_CONFIG,
      enabled: prev.enabled,
      logoUrl: prev.logoUrl,
      logoPublicId: prev.logoPublicId,
    }));
    setStatusMsg(
      "Nilai posisi, opacity, ukuran, dan mode dikembalikan ke bawaan. Tekan Simpan untuk menerapkan."
    );
  }

  async function persistWatermarkConfig(
    nextPayload: WatermarkConfig,
    source: "toggle" | "save"
  ): Promise<boolean> {
    setStatusMsg(null);
    setErrorMsg(null);

    if (!isOnline) {
      setErrorMsg(OFFLINE_MUTATION_MESSAGE);
      return false;
    }

    if (source === "toggle") {
      setTogglingEnabled(true);
    } else {
      setSaving(true);
    }

    try {
      const res = await fetch("/api/settings/watermark", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextPayload),
      });
      const data = (await res.json()) as {
        watermark?: WatermarkConfig;
        error?: string;
      };
      if (!res.ok || !data.watermark) {
        setErrorMsg(
          data.error ?? "Gagal menyimpan pengaturan watermark. Coba lagi."
        );
        return false;
      }

      draftUploads.commit();
      draftLogoPublicIdRef.current = null;
      setConfig(data.watermark);
      setSavedConfigSnapshot(JSON.stringify(data.watermark));
      setCachedWatermarkConfig(data.watermark);
      if (localLogoPreviewUrl) {
        URL.revokeObjectURL(localLogoPreviewUrl);
        setLocalLogoPreviewUrl(null);
      }
      setLogoVersion((v) => v + 1);
      emitRealtimeDataUpdate();
      if (source === "toggle") {
        setStatusMsg(
          data.watermark.enabled
            ? "Watermark otomatis aktif untuk akun Anda."
            : "Watermark otomatis dinonaktifkan untuk akun Anda."
        );
      } else {
        setStatusMsg(
          `Pengaturan watermark disimpan dan langsung aktif (Mode ${
            data.watermark.mode === "tiling" ? "Tiling" : "Single"
          }).`
        );
      }
      return true;
    } catch {
      setErrorMsg(
        "Koneksi terputus saat menyimpan pengaturan watermark. Perubahan Anda masih aman."
      );
      return false;
    } finally {
      if (source === "toggle") {
        setTogglingEnabled(false);
      } else {
        setSaving(false);
      }
    }
  }

  async function handleToggleEnabled() {
    if (saving || togglingEnabled || uploadingLogo) return;
    const previousEnabled = config.enabled;
    const nextEnabled = !previousEnabled;
    setConfig((prev) => ({ ...prev, enabled: nextEnabled }));
    const ok = await persistWatermarkConfig(
      { ...config, enabled: nextEnabled },
      "toggle"
    );
    if (!ok) {
      setConfig((prev) => ({ ...prev, enabled: previousEnabled }));
    }
  }

  async function handleSave() {
    await persistWatermarkConfig({ ...config, enabled: true }, "save");
  }

  const hasCustomLogo =
    Boolean(localLogoPreviewUrl) || isCustomWatermarkLogo(config.logoUrl);
  const displayedLogoPreview =
    localLogoPreviewUrl ?? resolveWatermarkLogoUrl(config.logoUrl);

  return (
    <AppShell
      title="Pengaturan Watermark"
      subtitle="Atur logo, posisi, ukuran, opacity, dan mode watermark khusus untuk akun Anda (tidak memengaruhi akun sales lain)"
      backHref="/pengaturan"
    >
      {loading ? (
        <ScrollReveal
          as="section"
          className="bento-tile"
          data-state="loading"
          role="status"
        >
          <h2 className="bento-tile-title">Memuat Pengaturan Watermark</h2>
          <p className="bento-muted">
            Mengambil konfigurasi logo dan gaya watermark pribadi akun Anda...
          </p>
        </ScrollReveal>
      ) : null}

      {!loading && loadErr ? (
        <ScrollReveal
          as="section"
          className="bento-tile bento-tile--warm"
          data-state="error"
          role="alert"
        >
          <h2 className="bento-tile-title">Gagal Memuat Pengaturan</h2>
          <p className="bento-muted">{loadErr}</p>
          <div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="vk-btn vk-btn--lg"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </ScrollReveal>
      ) : null}

      {!loading && !loadErr ? (
        <div className="flex flex-col gap-4 pb-20 lg:pb-6">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
          <section className="bento-tile sticky top-[56px] z-10 !p-2 sm:!p-3 lg:!p-4 !gap-1.5 lg:!gap-3 shadow-md lg:top-[68px] lg:col-span-7 lg:self-start lg:shadow-none">
            <ScrollReveal y={0} className="flex flex-col gap-1.5 lg:gap-3">
            <div className="bento-tile-head hidden lg:flex flex-wrap items-center gap-2">
              <div>
                <h2 className="bento-tile-title !text-[15px] lg:!text-[17px]">
                  Pratinjau Langsung
                </h2>
                <p className="hidden lg:block bento-muted !text-[13px]">
                  Uji tampilan pada foto cerah, interior gelap, atau denah putih
                  sebelum menyimpan.
                </p>
              </div>
              <span
                className={`bento-badge shrink-0 ${
                  config.enabled ? "bento-badge--ok" : "bento-badge--warn"
                }`}
              >
                {config.enabled ? "Aktif" : "Nonaktif"}
              </span>
            </div>

            <WatermarkPreviewCanvas
              config={config}
              logoVersion={logoVersion}
              localLogoPreviewUrl={localLogoPreviewUrl}
              onChangeConfig={(patch) =>
                setConfig((prev) => ({ ...prev, ...patch }))
              }
            />

            <div
              className="hidden lg:flex rounded-xl border p-3 items-start gap-2.5"
              style={{
                borderColor: "var(--vk-color-border)",
                backgroundColor: "var(--vk-color-surface-alt)",
              }}
            >
              <ShieldCheck
                size={18}
                className="shrink-0 mt-0.5"
                style={{ color: "var(--vk-color-primary-text)" }}
                aria-hidden="true"
              />
              <div className="text-[12.5px] leading-relaxed bento-muted" style={{ margin: 0 }}>
                Watermark ditanam permanen ke piksel gambar sebelum diunggah ke
                Cloudinary. Siteplan, denah, dan file PNG diproses lossless pada
                resolusi asli agar teks kavling dan garis tetap tajam. Foto
                profil, logo watermark, dan aset logo brosur dikecualikan.
              </div>
            </div>
            </ScrollReveal>
          </section>

          <ScrollReveal
            as="section"
            interactive
            hoverY={-2}
            className="bento-tile lg:col-span-5"
          >
            <div className="flex flex-col gap-4">
              <div
                className="flex items-center justify-between gap-3 rounded-xl border p-3"
                style={{
                  borderColor: "var(--vk-color-border)",
                  backgroundColor: "var(--vk-color-surface-alt)",
                }}
              >
                <div>
                  <span
                    className="block font-semibold text-[14px]"
                    style={{ color: "var(--vk-color-text)" }}
                  >
                    Aktifkan Watermark Otomatis
                  </span>
                  <span className="bento-hint !text-[12px]" style={{ margin: 0 }}>
                    Berlaku otomatis untuk seluruh upload foto, siteplan, dan
                    denah baru pada akun Anda.
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={config.enabled}
                  aria-label="Aktifkan watermark otomatis"
                  disabled={saving || togglingEnabled || uploadingLogo}
                  onClick={() => void handleToggleEnabled()}
                  className="relative inline-flex h-[32px] w-[56px] shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  style={{
                    borderColor: config.enabled
                      ? "var(--vk-color-primary)"
                      : "var(--vk-color-border)",
                    backgroundColor: config.enabled
                      ? "var(--vk-color-primary)"
                      : "var(--vk-color-surface)",
                  }}
                >
                  <span
                    aria-hidden="true"
                    className={`inline-block h-[24px] w-[24px] rounded-full bg-white shadow transition-transform ${
                      config.enabled ? "translate-x-[27px]" : "translate-x-[3px]"
                    }`}
                  />
                </button>
              </div>

              <div className="bento-field">
                <span className="bento-label">Logo Watermark</span>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/webp,image/jpeg"
                  onChange={(e) => void handleLogoSelect(e)}
                  className="hidden"
                />
                <div className="flex flex-col gap-2.5">
                  <div
                    className="flex h-[96px] w-full items-center justify-center rounded-xl border p-3 overflow-hidden"
                    style={{
                      borderColor: "var(--vk-color-border)",
                      ...CHECKERBOARD_STYLE,
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={displayedLogoPreview}
                      alt={
                        hasCustomLogo
                          ? "Pratinjau logo watermark kustom"
                          : "Logo default emas 4Dimensi Properti"
                      }
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                  <p className="bento-hint !text-[12px]" style={{ margin: 0 }}>
                    {hasCustomLogo
                      ? "Logo kustom aktif. Klik Pakai Logo Emas Default untuk kembali ke logo bawaan program."
                      : "Logo default program (emas) aktif."}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={uploadingLogo}
                      onClick={() => logoInputRef.current?.click()}
                      className="vk-btn vk-btn--lg flex-1"
                    >
                      <Upload size={16} aria-hidden="true" />
                      <span>
                        {uploadingLogo
                          ? "Mengunggah..."
                          : hasCustomLogo
                            ? "Ganti Logo"
                            : "Unggah Logo Kustom"}
                      </span>
                    </button>
                    {hasCustomLogo ? (
                      <button
                        type="button"
                        disabled={uploadingLogo}
                        onClick={handleRemoveLogo}
                        className="vk-btn vk-btn--lg"
                        aria-label="Pakai logo emas default"
                      >
                        <Trash2 size={16} aria-hidden="true" />
                        <span>Pakai Logo Emas Default</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="bento-field">
                <span className="bento-label">Mode Watermark</span>
                <div
                  className="grid grid-cols-2 gap-2"
                  role="radiogroup"
                  aria-label="Pilih mode watermark"
                >
                  {(
                    [
                      {
                        id: "single",
                        label: "Mode Single",
                        desc: "1 logo di posisi pilihan",
                      },
                      {
                        id: "tiling",
                        label: "Mode Tiling",
                        desc: "Pola berulang penuh",
                      },
                    ] as const
                  ).map((item) => {
                    const active = config.mode === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() =>
                          setConfig((prev) => ({ ...prev, mode: item.id }))
                        }
                        className="flex min-h-[56px] flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition cursor-pointer"
                        style={{
                          borderColor: active
                            ? "var(--vk-color-primary)"
                            : "var(--vk-color-border)",
                          backgroundColor: active
                            ? "var(--vk-color-primary-soft)"
                            : "var(--vk-color-surface)",
                          color: active
                            ? "var(--vk-color-primary-text)"
                            : "var(--vk-color-text)",
                        }}
                      >
                        <span className="font-semibold text-[13.5px]">
                          {item.label}
                        </span>
                        <span
                          className="text-[11.5px]"
                          style={{ color: "var(--vk-color-muted)" }}
                        >
                          {item.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
                <div className="bento-field">
                  <div className="flex items-center justify-between gap-2">
                    <label className="bento-label" htmlFor="wm-opacity">
                      Opacity (Transparansi)
                    </label>
                    <span className="bento-num text-[13px]">
                      {Math.round(config.opacity * 100)}%
                    </span>
                  </div>
                  <input
                    id="wm-opacity"
                    type="range"
                    min={5}
                    max={100}
                    step={1}
                    value={Math.round(config.opacity * 100)}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        opacity: Number(e.target.value) / 100,
                      }))
                    }
                    className="w-full min-h-[32px] cursor-pointer accent-[#0F5132]"
                  />
                </div>

                <div className="bento-field">
                  <div className="flex items-center justify-between gap-2">
                    <label className="bento-label" htmlFor="wm-scale">
                      Ukuran Logo
                    </label>
                    <span className="bento-num text-[13px]">
                      {Math.round(config.scale * 100)}%
                    </span>
                  </div>
                  <input
                    id="wm-scale"
                    type="range"
                    min={5}
                    max={80}
                    step={1}
                    value={Math.round(config.scale * 100)}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        scale: Number(e.target.value) / 100,
                      }))
                    }
                    className="w-full min-h-[32px] cursor-pointer accent-[#0F5132]"
                  />
                </div>
              </div>

              {config.mode === "single" ? (
                <div className="flex flex-col gap-3">
                  <div className="bento-field">
                    <div className="flex items-center justify-between gap-2">
                      <span className="bento-label">
                        Posisi Logo (
                        {config.customX !== null && config.customY !== null
                          ? "Kustom"
                          : WATERMARK_POSITION_LABELS[config.position]}
                        )
                      </span>
                      {config.customX !== null && config.customY !== null ? (
                        <button
                          type="button"
                          onClick={() =>
                            setConfig((prev) => ({
                              ...prev,
                              customX: null,
                              customY: null,
                            }))
                          }
                          className="text-[12px] font-semibold underline cursor-pointer"
                          style={{ color: "var(--vk-color-primary-text)" }}
                        >
                          Reset ke Preset
                        </button>
                      ) : null}
                    </div>
                    <div
                      className="grid grid-cols-3 gap-1.5"
                      role="radiogroup"
                      aria-label="Pilih posisi watermark mode single"
                    >
                      {WATERMARK_POSITIONS.map((pos: WatermarkPosition) => {
                        const active =
                          config.customX === null &&
                          config.customY === null &&
                          config.position === pos;
                        return (
                          <button
                            key={pos}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            aria-label={WATERMARK_POSITION_LABELS[pos]}
                            onClick={() =>
                              setConfig((prev) => ({
                                ...prev,
                                position: pos,
                                customX: null,
                                customY: null,
                              }))
                            }
                            className="flex min-h-[44px] items-center justify-center rounded-lg border px-1.5 text-[11.5px] font-semibold transition cursor-pointer"
                            style={{
                              borderColor: active
                                ? "var(--vk-color-primary)"
                                : "var(--vk-color-border)",
                              backgroundColor: active
                                ? "var(--vk-color-primary)"
                                : "var(--vk-color-surface)",
                              color: active
                                ? "var(--vk-color-primary-contrast)"
                                : "var(--vk-color-text)",
                            }}
                          >
                            {WATERMARK_POSITION_LABELS[pos]}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="bento-field">
                    <div className="flex items-center justify-between gap-2">
                      <label className="bento-label" htmlFor="wm-margin">
                        Jarak dari Tepi
                      </label>
                      <span className="bento-num text-[13px]">
                        {Math.round(config.marginPercent * 100)}%
                      </span>
                    </div>
                    <input
                      id="wm-margin"
                      type="range"
                      min={1}
                      max={12}
                      step={1}
                      value={Math.round(config.marginPercent * 100)}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          marginPercent: Number(e.target.value) / 100,
                          customX: null,
                          customY: null,
                        }))
                      }
                      className="w-full min-h-[32px] cursor-pointer accent-[#0F5132]"
                    />
                  </div>

                  <label
                    htmlFor="wm-weave"
                    className="flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer"
                    style={{
                      borderColor: "var(--vk-color-border)",
                      backgroundColor: "var(--vk-color-surface-alt)",
                    }}
                  >
                    <input
                      id="wm-weave"
                      type="checkbox"
                      checked={config.securityWeave}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          securityWeave: e.target.checked,
                        }))
                      }
                      className="mt-0.5 h-5 w-5 shrink-0 accent-[#0F5132] cursor-pointer"
                    />
                    <span className="flex flex-col gap-0.5">
                      <span className="font-semibold text-[13px]">
                        Pengaman Latar Mikro
                      </span>
                      <span className="bento-hint !text-[11.5px]" style={{ margin: 0 }}>
                        Tambahkan jejak tiling ultra-halus (~4%) agar gambar
                        tetap terlindungi meski bagian sudut logo utama dipotong.
                      </span>
                    </span>
                  </label>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
                  <div className="bento-field">
                    <div className="flex items-center justify-between gap-2">
                      <label className="bento-label" htmlFor="wm-angle">
                        Sudut Kemiringan
                      </label>
                      <span className="bento-num text-[13px]">
                        {config.tileAngle}°
                      </span>
                    </div>
                    <input
                      id="wm-angle"
                      type="range"
                      min={-45}
                      max={45}
                      step={1}
                      value={config.tileAngle}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          tileAngle: Number(e.target.value),
                        }))
                      }
                      className="w-full min-h-[32px] cursor-pointer accent-[#0F5132]"
                    />
                  </div>

                  <div className="bento-field">
                    <div className="flex items-center justify-between gap-2">
                      <label className="bento-label" htmlFor="wm-spacing">
                        Jarak Antar Logo
                      </label>
                      <span className="bento-num text-[13px]">
                        {config.tileSpacing.toFixed(1)}x
                      </span>
                    </div>
                    <input
                      id="wm-spacing"
                      type="range"
                      min={0.8}
                      max={3.0}
                      step={0.1}
                      value={config.tileSpacing}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          tileSpacing: Number(e.target.value),
                        }))
                      }
                      className="w-full min-h-[32px] cursor-pointer accent-[#0F5132]"
                    />
                  </div>
                </div>
              )}

              <label
                htmlFor="wm-antitamper"
                className="flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer"
                style={{
                  borderColor: "var(--vk-color-border)",
                  backgroundColor: "var(--vk-color-surface-alt)",
                }}
              >
                <input
                  id="wm-antitamper"
                  type="checkbox"
                  checked={config.antiTamperBlend}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      antiTamperBlend: e.target.checked,
                    }))
                  }
                  className="mt-0.5 h-5 w-5 shrink-0 accent-[#0F5132] cursor-pointer"
                />
                <span className="flex flex-col gap-0.5">
                  <span className="font-semibold text-[13px]">
                    Komposit Optik Anti-Hapus
                  </span>
                  <span className="bento-hint !text-[11.5px]" style={{ margin: 0 }}>
                    Memadukan bayangan kontras mikro, lapisan soft-light
                    non-linear, dan pergeseran halus pada tiling agar watermark
                    sulit dihapus skrip otomatis.
                  </span>
                </span>
              </label>

              {statusMsg ? (
                <div className="bento-banner bento-banner--ok" role="status">
                  <span>{statusMsg}</span>
                </div>
              ) : null}

              {errorMsg ? (
                <div className="bento-banner bento-banner--err" role="alert">
                  <span>{errorMsg}</span>
                </div>
              ) : null}

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  disabled={saving || togglingEnabled || uploadingLogo}
                  onClick={() => void handleSave()}
                  className="vk-btn vk-btn--primary vk-btn--lg flex-1"
                >
                  <Save size={16} aria-hidden="true" />
                  <span>
                    {saving ? "Menyimpan..." : "Simpan Pengaturan Watermark"}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={saving || togglingEnabled || uploadingLogo}
                  onClick={handleResetDefaults}
                  className="vk-btn vk-btn--lg"
                >
                  <RotateCcw size={16} aria-hidden="true" />
                  <span>Reset</span>
                </button>
              </div>

              <div
                className="flex lg:hidden rounded-xl border p-3 items-start gap-2.5"
                style={{
                  borderColor: "var(--vk-color-border)",
                  backgroundColor: "var(--vk-color-surface-alt)",
                }}
              >
                <ShieldCheck
                  size={18}
                  className="shrink-0 mt-0.5"
                  style={{ color: "var(--vk-color-primary-text)" }}
                  aria-hidden="true"
                />
                <div className="text-[12.5px] leading-relaxed bento-muted" style={{ margin: 0 }}>
                  Watermark ditanam permanen ke piksel gambar sebelum diunggah ke
                  Cloudinary. Siteplan, denah, dan file PNG diproses lossless pada
                  resolusi asli agar teks kavling dan garis tetap tajam. Foto
                  profil, logo watermark, dan aset logo brosur dikecualikan.
                </div>
              </div>
            </div>
          </ScrollReveal>
          </div>

          <ScrollReveal as="section" interactive hoverY={-2} className="bento-tile">
            <RetroactiveWatermarkPanel
              showHeader
              watermarkConfig={config}
              hasUnsavedWatermarkChanges={
                Boolean(savedConfigSnapshot) &&
                JSON.stringify(config) !== savedConfigSnapshot
              }
            />
          </ScrollReveal>
        </div>
      ) : null}
    </AppShell>
  );
}
