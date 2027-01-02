"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  Check,
  ImagePlus,
  LayoutTemplate,
  Plus,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { BrochureCanvas } from "@/components/brochure/BrochureCanvas";
import { usePageLoading } from "@/components/loading/GlobalLoadingProvider";
import { ScrollReveal } from "@/components/motion";
import { TEMPLATE_REGISTRY } from "@/components/brochure/templates/registry";
import { resolveBrochureLogoUrl } from "@/components/brochure/templates/shared";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import { exportBrochureElementToPng } from "@/lib/brochure/export-png";
import {
  BROCHURE_MANIFESTS,
  BROCHURE_MANIFEST_LIST,
  BROCHURE_PRESET_THEMES,
} from "@/lib/brochure/manifests";
import {
  DEFAULT_LOGO_BADGE_COLOR,
  HERO_FOCUS_OPTIONS,
  type BrochureState,
  type BrochureTemplateId,
  type BrochureThemeId,
  type HeroFocus,
} from "@/lib/brochure/schema";
import { getHighResUrl, getLogoAssetUrl } from "@/lib/cloudinary-urls";
import { useDraftUploads } from "@/lib/draft-uploads";
import { formatPriceOverrideInput, formatRupiah } from "@/lib/format";
import {
  compressImageForUpload,
  prepareLogoForUpload,
  requestCloudinarySignature,
  uploadToCloudinaryDirect,
} from "@/lib/image-upload";
import type { PublicBrochureProject } from "@/lib/public-brochure";

export interface StudioGalleryPhoto {
  id: string;
  url: string;
  thumbnailUrl: string;
  highResUrl: string;
  isCover: boolean;
  unitListingId: string | null;
}

interface BrochureStudioProps {
  project: PublicBrochureProject;
  galleryPhotos: StudioGalleryPhoto[];
  brochure: BrochureState;
  onChangeBrochure: (next: BrochureState) => void;
  onSaveBrochure: () => Promise<void>;
  saving: boolean;
  dirty: boolean;
  savedVersion?: number;
  canvasRef: React.RefObject<HTMLDivElement | null>;
}

type StudioTab = "template" | "assets" | "content";
type AssetSlotTarget =
  | { kind: "hero" }
  | { kind: "logo" }
  | { kind: "gallery"; index: number };

const HERO_FOCUS_LABEL: Record<HeroFocus, string> = {
  top: "Atas",
  center: "Tengah",
  bottom: "Bawah",
};

export function BrochureStudio({
  project,
  galleryPhotos,
  brochure,
  onChangeBrochure,
  onSaveBrochure,
  saving,
  dirty,
  savedVersion = 0,
  canvasRef,
}: BrochureStudioProps) {
  const draftUploads = useDraftUploads();
  const draftUrlToPublicIdRef = useRef<Map<string, string>>(new Map());
  const [activeTab, setActiveTab] = useState<StudioTab>("template");
  const [mobilePane, setMobilePane] = useState<"editor" | "preview">("editor");
  const [pickerSlot, setPickerSlot] = useState<AssetSlotTarget | null>(null);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const [newHighlight, setNewHighlight] = useState("");
  const [exportingPng, setExportingPng] = useState(false);
  usePageLoading(exportingPng, "Mengekspor brosur PNG HD...");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingUploadSlotRef = useRef<AssetSlotTarget | null>(null);

  useEffect(() => {
    if (savedVersion > 0) {
      draftUploads.commit();
      draftUrlToPublicIdRef.current.clear();
    }
  }, [savedVersion, draftUploads]);

  const manifest =
    BROCHURE_MANIFESTS[brochure.templateId] ?? BROCHURE_MANIFESTS.teal_glass;

  function updateConfig(
    updater: (prev: BrochureState["config"]) => BrochureState["config"]
  ) {
    onChangeBrochure({
      ...brochure,
      config: updater(brochure.config),
    });
  }

  function handleSelectTemplate(templateId: BrochureTemplateId) {
    onChangeBrochure({ ...brochure, templateId });
  }

  function handleSelectTheme(themeId: BrochureThemeId) {
    onChangeBrochure({ ...brochure, themeId });
  }

  function slotKey(slot: AssetSlotTarget): string {
    return slot.kind === "gallery" ? `gallery-${slot.index}` : slot.kind;
  }

  function isUrlUsedInConfig(
    url: string,
    config: BrochureState["config"]
  ): boolean {
    if (config.brand.logoUrl === url) return true;
    if (config.assets.heroPhotoUrl === url) return true;
    if (config.assets.floorplanUrl === url) return true;
    return config.assets.galleryItems.some((item) => item.url === url);
  }

  function discardUnusedDraftUrl(
    removedUrl: string | null | undefined,
    nextConfig: BrochureState["config"]
  ) {
    if (!removedUrl) return;
    const publicId = draftUrlToPublicIdRef.current.get(removedUrl);
    if (!publicId) return;
    if (!isUrlUsedInConfig(removedUrl, nextConfig)) {
      draftUrlToPublicIdRef.current.delete(removedUrl);
      void draftUploads.discard(publicId);
    }
  }

  function applyAssetToSlot(slot: AssetSlotTarget, url: string) {
    const prevConfig = brochure.config;
    const removedUrl =
      slot.kind === "hero"
        ? prevConfig.assets.heroPhotoUrl
        : slot.kind === "logo"
          ? prevConfig.brand.logoUrl
          : (prevConfig.assets.galleryItems[slot.index]?.url ?? null);

    let nextConfig = prevConfig;
    if (slot.kind === "hero") {
      nextConfig = {
        ...prevConfig,
        assets: { ...prevConfig.assets, heroPhotoUrl: url },
      };
    } else if (slot.kind === "logo") {
      nextConfig = {
        ...prevConfig,
        brand: { ...prevConfig.brand, logoUrl: url },
      };
    } else {
      const nextItems = [...prevConfig.assets.galleryItems];
      while (nextItems.length < slot.index) {
        nextItems.push({ url: "", label: null });
      }
      nextItems[slot.index] = {
        url,
        label: nextItems[slot.index]?.label ?? null,
      };
      nextConfig = {
        ...prevConfig,
        assets: { ...prevConfig.assets, galleryItems: nextItems.slice(0, 5) },
      };
    }

    onChangeBrochure({ ...brochure, config: nextConfig });
    if (removedUrl && removedUrl !== url) {
      discardUnusedDraftUrl(removedUrl, nextConfig);
    }
    setPickerSlot(null);
  }

  function handleRemoveGallerySlot(index: number) {
    const prevConfig = brochure.config;
    const removedUrl = prevConfig.assets.galleryItems[index]?.url ?? null;
    const nextConfig: BrochureState["config"] = {
      ...prevConfig,
      assets: {
        ...prevConfig.assets,
        galleryItems: prevConfig.assets.galleryItems.filter(
          (_, i) => i !== index
        ),
      },
    };
    onChangeBrochure({ ...brochure, config: nextConfig });
    discardUnusedDraftUrl(removedUrl, nextConfig);
  }

  function handleGalleryLabelChange(index: number, label: string) {
    updateConfig((prev) => {
      const item = prev.assets.galleryItems[index];
      if (!item) return prev;
      const nextItems = [...prev.assets.galleryItems];
      nextItems[index] = { ...item, label: label || null };
      return {
        ...prev,
        assets: { ...prev.assets, galleryItems: nextItems },
      };
    });
  }

  function triggerUploadForSlot(slot: AssetSlotTarget) {
    pendingUploadSlotRef.current = slot;
    setUploadErr(null);
    fileInputRef.current?.click();
  }

  async function handleFileUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    const targetSlot = pendingUploadSlotRef.current;
    if (!file || !targetSlot) return;

    setUploadingKey(slotKey(targetSlot));
    setUploadErr(null);
    try {
      const isLogo = targetSlot.kind === "logo";
      const compressed = isLogo
        ? await prepareLogoForUpload(file)
        : await compressImageForUpload(file);
      const signed = await requestCloudinarySignature("data-properti/brosur");
      const uploaded = await uploadToCloudinaryDirect(compressed, signed);
      const resolvedUrl = isLogo
        ? getLogoAssetUrl(uploaded.secure_url)
        : getHighResUrl(uploaded.secure_url);
      draftUrlToPublicIdRef.current.set(resolvedUrl, uploaded.public_id);
      draftUploads.track(uploaded.public_id);
      applyAssetToSlot(targetSlot, resolvedUrl);
    } catch (err) {
      setUploadErr(
        err instanceof Error
          ? err.message
          : "Gagal mengunggah aset gambar ke Cloudinary."
      );
    } finally {
      setUploadingKey(null);
    }
  }

  function handleAddHighlight() {
    const trimmed = newHighlight.trim();
    const limit = Math.max(1, manifest.maxFeatures);
    if (!trimmed || brochure.config.highlights.length >= limit) return;
    updateConfig((prev) => ({
      ...prev,
      highlights: [...prev.highlights, trimmed],
    }));
    setNewHighlight("");
  }

  function handleUpdateBenefit(
    idx: number,
    field: "title" | "text",
    value: string
  ) {
    updateConfig((prev) => {
      const next = [0, 1, 2].map((i) => ({
        title: prev.benefits[i]?.title ?? null,
        text: prev.benefits[i]?.text ?? null,
      }));
      next[idx] = { ...next[idx], [field]: value || null };
      return { ...prev, benefits: next };
    });
  }

  function handleToggleUnit(unitId: string) {
    const allIds = project.units.map((u) => u.id);
    const current = brochure.config.selectedUnitIds ?? allIds;
    const exists = current.includes(unitId);
    const next = exists
      ? current.filter((id) => id !== unitId)
      : [...current, unitId];
    updateConfig((prev) => ({
      ...prev,
      selectedUnitIds: next.length === allIds.length ? null : next,
    }));
  }

  async function handleDownloadPng() {
    if (!canvasRef.current || exportingPng) return;
    setExportingPng(true);
    setUploadErr(null);
    try {
      await exportBrochureElementToPng(
        canvasRef.current,
        brochure.config.titleOverride || project.name
      );
    } catch {
      setUploadErr(
        "Gagal mengekspor gambar PNG. Pastikan seluruh gambar sudah selesai dimuat."
      );
    } finally {
      setExportingPng(false);
    }
  }

  const descriptionValue =
    brochure.config.descriptionOverride !== null
      ? brochure.config.descriptionOverride
      : (project.description ?? "");

  return (
    <div className="dp-brochure-studio">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={handleFileUpload}
      />

      {/* Mobile Mode Switcher */}
      <ScrollReveal className="no-print mb-3 grid grid-cols-2 gap-2 lg:hidden">
        <button
          type="button"
          onClick={() => setMobilePane("editor")}
          aria-pressed={mobilePane === "editor"}
          className={`vk-btn ${mobilePane === "editor" ? "vk-btn--primary" : ""}`}
        >
          <SlidersHorizontal aria-hidden="true" />
          <span>Atur Brosur</span>
        </button>
        <button
          type="button"
          onClick={() => setMobilePane("preview")}
          aria-pressed={mobilePane === "preview"}
          className={`vk-btn ${mobilePane === "preview" ? "vk-btn--primary" : ""}`}
        >
          <LayoutTemplate aria-hidden="true" />
          <span>Pratinjau</span>
        </button>
      </ScrollReveal>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
        {/* Panel Editor Kiri */}
        <ScrollReveal
          as="section"
          aria-label="Pengaturan Studio Brosur"
          className={`no-print bento-tile lg:col-span-5 ${
            mobilePane === "preview" ? "hidden lg:flex" : "flex"
          }`}
        >
          {/* Tab Switcher */}
          <div
            role="tablist"
            aria-label="Tahap penyusunan brosur"
            className="grid grid-cols-3 gap-1 rounded-xl p-1"
            style={{
              background: "var(--vk-color-surface-alt)",
              border: "1px solid var(--vk-color-border)",
            }}
          >
            {(
              [
                { id: "template", label: "1. Template" },
                { id: "assets", label: "2. Aset" },
                { id: "content", label: "3. Konten" },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className="min-h-[38px] lg:min-h-[32px] cursor-pointer rounded-lg px-2 text-xs font-semibold transition-colors"
                  style={{
                    background: active ? "var(--vk-color-bg)" : "transparent",
                    color: active
                      ? "var(--vk-color-text)"
                      : "var(--vk-color-muted)",
                    boxShadow: active ? "var(--vk-shadow-1)" : "none",
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {uploadErr ? (
            <div className="bento-banner bento-banner--err" role="alert">
              <span>{uploadErr}</span>
            </div>
          ) : null}

          {/* TAB 1: 10 Template + Tema & Warna Custom */}
          {activeTab === "template" ? (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <span className="bento-label">
                  Pilih Model Template ({BROCHURE_MANIFEST_LIST.length} Desain A4)
                </span>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                  {BROCHURE_MANIFEST_LIST.map((tpl) => {
                    const selected = brochure.templateId === tpl.id;
                    const photoCount = 1 + tpl.gallerySlotCount;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => handleSelectTemplate(tpl.id)}
                        aria-pressed={selected}
                        className="flex cursor-pointer items-start gap-2.5 rounded-xl p-2.5 text-left transition-colors"
                        style={{
                          background: selected
                            ? "var(--vk-color-primary-soft)"
                            : "var(--vk-color-surface-alt)",
                          border: selected
                            ? "1.5px solid var(--vk-color-primary)"
                            : "1px solid var(--vk-color-border)",
                        }}
                      >
                        {(() => {
                          const Mini = TEMPLATE_REGISTRY[tpl.id].MiniPreview;
                          return <Mini />;
                        })()}
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold leading-snug">
                            {tpl.name}
                          </div>
                          <div className="mt-1 flex flex-wrap gap-1">
                            <span className="bento-badge">
                              {photoCount} Foto
                            </span>
                          </div>
                          <p className="bento-muted mt-1 text-[11px] leading-snug">
                            {tpl.subtitle}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                className="flex flex-col gap-2.5 pt-3"
                style={{ borderTop: "1px solid var(--vk-color-border)" }}
              >
                <span className="bento-label">Tema Warna</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {BROCHURE_PRESET_THEMES.map((th) => {
                    const selected = brochure.themeId === th.id;
                    const swatchPrimary =
                      th.palette?.primary ?? manifest.defaultPalette.primary;
                    const swatchAccent =
                      th.palette?.accent ?? manifest.defaultPalette.accent;
                    return (
                      <button
                        key={th.id}
                        type="button"
                        onClick={() => handleSelectTheme(th.id)}
                        aria-pressed={selected}
                        className="flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl px-2.5 py-1.5 text-left"
                        style={{
                          background: selected
                            ? "var(--vk-color-primary-soft)"
                            : "var(--vk-color-bg)",
                          border: selected
                            ? "1.5px solid var(--vk-color-primary)"
                            : "1px solid var(--vk-color-border)",
                        }}
                      >
                        <span
                          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border"
                          style={{
                            background: swatchPrimary,
                            borderColor: swatchAccent,
                          }}
                        >
                          {selected ? (
                            <Check
                              size={11}
                              style={{ color: "#FFFFFF" }}
                              aria-hidden="true"
                            />
                          ) : null}
                        </span>
                        <span className="text-[11.5px] font-semibold leading-tight">
                          {th.name}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Custom Color Override */}
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2 rounded-xl p-2.5"
                  style={{
                    background: "var(--vk-color-surface-alt)",
                    border: "1px solid var(--vk-color-border)",
                  }}
                >
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium">
                      <input
                        type="color"
                        value={
                          brochure.config.customColors.primary ??
                          manifest.defaultPalette.primary
                        }
                        onChange={(e) =>
                          updateConfig((p) => ({
                            ...p,
                            customColors: {
                              ...p.customColors,
                              primary: e.target.value,
                            },
                          }))
                        }
                        className="h-7 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
                      />
                      <span>Warna Utama</span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium">
                      <input
                        type="color"
                        value={
                          brochure.config.customColors.accent ??
                          manifest.defaultPalette.accent
                        }
                        onChange={(e) =>
                          updateConfig((p) => ({
                            ...p,
                            customColors: {
                              ...p.customColors,
                              accent: e.target.value,
                            },
                          }))
                        }
                        className="h-7 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
                      />
                      <span>Warna Aksen</span>
                    </label>
                  </div>

                  {brochure.config.customColors.primary ||
                  brochure.config.customColors.accent ? (
                    <button
                      type="button"
                      onClick={() =>
                        updateConfig((p) => ({
                          ...p,
                          customColors: { primary: null, accent: null },
                        }))
                      }
                      className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold underline"
                      style={{ color: "var(--vk-color-primary-text)" }}
                    >
                      <RotateCcw size={12} aria-hidden="true" />
                      <span>Reset Warna</span>
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          {/* TAB 2: Aset & Gambar Dinamis Mengikuti Template */}
          {activeTab === "assets" ? (
            <div className="flex flex-col gap-4">
              {/* Konteks Template Aktif */}
              <div
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs"
                style={{
                  background: "var(--vk-color-surface-alt)",
                  border: "1px solid var(--vk-color-border)",
                }}
              >
                <span className="font-semibold" style={{ color: "var(--vk-color-text)" }}>
                  Template Aktif: {manifest.name}
                </span>
                <span className="bento-muted">
                  1 Foto Utama + {manifest.gallerySlotCount} Foto Pendukung
                </span>
              </div>

              {/* Brand & Logo Custom */}
              <div
                className="flex flex-col gap-2.5 rounded-xl p-3"
                style={{
                  background: "var(--vk-color-surface-alt)",
                  border: "1px solid var(--vk-color-border)",
                }}
              >
                <span className="bento-label">Identitas Brand &amp; Logo Custom (PNG Transparan)</span>
                <div className="flex flex-wrap items-center gap-2">
                  <div
                    className="flex h-12 min-w-[48px] max-w-[120px] items-center justify-center overflow-hidden rounded-[10px] px-1.5"
                    style={
                      brochure.config.brand.logoBadgeEnabled ?? true
                        ? {
                            border: "1px solid rgba(0, 0, 0, 0.14)",
                            backgroundColor:
                              brochure.config.brand.logoBadgeColor ??
                              DEFAULT_LOGO_BADGE_COLOR,
                            boxShadow: "0 2px 6px rgba(0, 0, 0, 0.16)",
                          }
                        : {
                            border: "1px solid var(--vk-color-border)",
                            backgroundColor: "#f3f4f6",
                            backgroundImage:
                              "repeating-conic-gradient(#e5e7eb 0% 25%, #ffffff 0% 50%)",
                            backgroundSize: "10px 10px",
                          }
                    }
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={resolveBrochureLogoUrl(brochure.config.brand.logoUrl)}
                      alt={
                        brochure.config.brand.logoUrl
                          ? "Logo brosur kustom"
                          : "Logo default 4Dimensi Properti (Emas)"
                      }
                      style={{
                        height:
                          brochure.config.brand.logoBadgeEnabled ?? true
                            ? "30px"
                            : "36px",
                        width: "auto",
                        maxWidth: "100px",
                        objectFit: "contain",
                        background: "transparent",
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setPickerSlot({ kind: "logo" })}
                    className="vk-btn"
                  >
                    <ImagePlus aria-hidden="true" />
                    <span>Galeri</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerUploadForSlot({ kind: "logo" })}
                    disabled={uploadingKey !== null}
                    className="vk-btn"
                  >
                    <Upload aria-hidden="true" />
                    <span>
                      {uploadingKey === "logo" ? "Mengunggah..." : "Unggah Logo"}
                    </span>
                  </button>
                  {brochure.config.brand.logoUrl ? (
                    <button
                      type="button"
                      onClick={() => {
                        const prevLogoUrl = brochure.config.brand.logoUrl;
                        const nextConfig: BrochureState["config"] = {
                          ...brochure.config,
                          brand: {
                            ...brochure.config.brand,
                            logoUrl: null,
                            logoScale: 1,
                          },
                        };
                        onChangeBrochure({ ...brochure, config: nextConfig });
                        discardUnusedDraftUrl(prevLogoUrl, nextConfig);
                      }}
                      className="vk-btn"
                      aria-label="Kembalikan ke logo default emas"
                      title="Kembalikan ke logo default emas"
                    >
                      <Trash2 aria-hidden="true" />
                    </button>
                  ) : null}
                </div>

                <span className="bento-hint" style={{ margin: 0 }}>
                  {brochure.config.brand.logoUrl
                    ? "Logo kustom aktif. Klik ikon hapus untuk kembali ke logo default emas."
                    : "Logo default: 4Dimensi Emas (otomatis tampil di semua template)."}
                </span>

                <div
                  className="flex flex-col gap-2 rounded-lg p-2.5"
                  style={{
                    background: "var(--vk-color-bg)",
                    border: "1px solid var(--vk-color-border)",
                  }}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <label htmlFor="b-logo-scale" className="font-semibold">
                      Ukuran Logo ({Math.round((brochure.config.brand.logoScale ?? 1) * 100)}%)
                    </label>
                    {(brochure.config.brand.logoScale ?? 1) !== 1 ? (
                      <button
                        type="button"
                        onClick={() =>
                          updateConfig((p) => ({
                            ...p,
                            brand: { ...p.brand, logoScale: 1 },
                          }))
                        }
                        className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold underline"
                        style={{ color: "var(--vk-color-primary-text)" }}
                      >
                        <RotateCcw size={11} aria-hidden="true" />
                        <span>Reset 100%</span>
                      </button>
                    ) : null}
                  </div>
                  <input
                    id="b-logo-scale"
                    type="range"
                    min={0.5}
                    max={2.0}
                    step={0.05}
                    value={brochure.config.brand.logoScale ?? 1}
                    aria-label="Ukuran logo brosur"
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      updateConfig((p) => ({
                        ...p,
                        brand: {
                          ...p.brand,
                          logoScale: Number.isFinite(val) ? val : 1,
                        },
                      }));
                    }}
                    className="w-full cursor-pointer"
                    style={{ accentColor: "var(--vk-color-primary)" }}
                  />
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[0.75, 1, 1.35, 1.7].map((preset) => {
                      const current = brochure.config.brand.logoScale ?? 1;
                      const active = Math.abs(current - preset) < 0.03;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() =>
                            updateConfig((p) => ({
                              ...p,
                              brand: { ...p.brand, logoScale: preset },
                            }))
                          }
                          aria-pressed={active}
                          className="bento-chip"
                        >
                          {Math.round(preset * 100)}%
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Badge Logo (Kotak Membulat) */}
                {(() => {
                  const badgeEnabled =
                    brochure.config.brand.logoBadgeEnabled ?? true;
                  const badgeColor = (
                    brochure.config.brand.logoBadgeColor ??
                    DEFAULT_LOGO_BADGE_COLOR
                  ).toUpperCase();
                  const badgePresets = [
                    { hex: "#100F0E", label: "Gelap Default" },
                    { hex: "#182720", label: "Hijau Tua" },
                    { hex: "#14233C", label: "Navy" },
                    { hex: "#2D323E", label: "Slate" },
                    { hex: "#5A3E1B", label: "Perunggu" },
                    { hex: "#FFFFFF", label: "Putih" },
                  ] as const;

                  return (
                    <div
                      className="flex flex-col gap-2 rounded-lg p-2.5"
                      style={{
                        background: "var(--vk-color-bg)",
                        border: "1px solid var(--vk-color-border)",
                      }}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold">
                          Badge Logo (Kotak Membulat)
                        </span>
                        {badgeEnabled &&
                        badgeColor !== DEFAULT_LOGO_BADGE_COLOR.toUpperCase() ? (
                          <button
                            type="button"
                            onClick={() =>
                              updateConfig((p) => ({
                                ...p,
                                brand: {
                                  ...p.brand,
                                  logoBadgeColor: DEFAULT_LOGO_BADGE_COLOR,
                                },
                              }))
                            }
                            className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold underline"
                            style={{ color: "var(--vk-color-primary-text)" }}
                          >
                            <RotateCcw size={11} aria-hidden="true" />
                            <span>Reset Gelap</span>
                          </button>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            updateConfig((p) => ({
                              ...p,
                              brand: { ...p.brand, logoBadgeEnabled: true },
                            }))
                          }
                          aria-pressed={badgeEnabled}
                          className="bento-chip"
                        >
                          Aktif
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateConfig((p) => ({
                              ...p,
                              brand: { ...p.brand, logoBadgeEnabled: false },
                            }))
                          }
                          aria-pressed={!badgeEnabled}
                          className="bento-chip"
                        >
                          Tanpa Badge
                        </button>
                      </div>

                      {badgeEnabled ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {badgePresets.map((preset) => {
                              const selected =
                                badgeColor === preset.hex.toUpperCase();
                              return (
                                <button
                                  key={preset.hex}
                                  type="button"
                                  aria-label={`Warna badge ${preset.label}`}
                                  title={`${preset.label} (${preset.hex})`}
                                  aria-pressed={selected}
                                  onClick={() =>
                                    updateConfig((p) => ({
                                      ...p,
                                      brand: {
                                        ...p.brand,
                                        logoBadgeColor: preset.hex,
                                      },
                                    }))
                                  }
                                  className="h-6 w-6 cursor-pointer rounded-md transition-transform hover:scale-105"
                                  style={{
                                    backgroundColor: preset.hex,
                                    border:
                                      preset.hex === "#FFFFFF"
                                        ? "1px solid #C9C0B2"
                                        : "1px solid rgba(0, 0, 0, 0.16)",
                                    boxShadow: selected
                                      ? "0 0 0 2px var(--vk-color-bg), 0 0 0 4px var(--vk-color-primary)"
                                      : "none",
                                  }}
                                />
                              );
                            })}
                          </div>
                          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs">
                            <input
                              type="color"
                              value={badgeColor}
                              aria-label="Pilih warna badge logo"
                              onChange={(e) => {
                                const nextHex = e.target.value.toUpperCase();
                                updateConfig((p) => ({
                                  ...p,
                                  brand: {
                                    ...p.brand,
                                    logoBadgeColor: nextHex,
                                  },
                                }));
                              }}
                              className="h-6 w-8 cursor-pointer rounded border border-black/15 bg-transparent p-0"
                            />
                            <span
                              className="font-mono text-[11px]"
                              style={{ color: "var(--vk-color-muted)" }}
                            >
                              {badgeColor}
                            </span>
                          </label>
                        </div>
                      ) : null}
                    </div>
                  );
                })()}

                <div
                  className={`grid grid-cols-1 gap-2 ${
                    manifest.contentFields.hasBrandTagline ? "sm:grid-cols-2" : ""
                  }`}
                >
                  <div className="bento-field">
                    <label className="bento-hint" htmlFor="b-brand-name">
                      Nama Brand / Developer
                    </label>
                    <input
                      id="b-brand-name"
                      className="bento-input"
                      placeholder={project.developerName || "4Dimensi Properti"}
                      value={brochure.config.brand.brandName ?? ""}
                      onChange={(e) =>
                        updateConfig((p) => ({
                          ...p,
                          brand: {
                            ...p.brand,
                            brandName: e.target.value || null,
                          },
                        }))
                      }
                    />
                  </div>
                  {manifest.contentFields.hasBrandTagline ? (
                    <div className="bento-field">
                      <label className="bento-hint" htmlFor="b-brand-tag">
                        Subjudul Logo (Opsional)
                      </label>
                      <input
                        id="b-brand-tag"
                        className="bento-input"
                        placeholder="Contoh: Real Estate Resmi"
                        value={brochure.config.brand.brandTagline ?? ""}
                        onChange={(e) =>
                          updateConfig((p) => ({
                            ...p,
                            brand: {
                              ...p.brand,
                              brandTagline: e.target.value || null,
                            },
                          }))
                        }
                      />
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Foto Utama */}
              <div className="bento-field">
                <span className="bento-label">{manifest.heroSlotLabel}</span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPickerSlot({ kind: "hero" })}
                    className="vk-btn"
                  >
                    <ImagePlus aria-hidden="true" />
                    <span>Pilih dari Galeri</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerUploadForSlot({ kind: "hero" })}
                    disabled={uploadingKey !== null}
                    className="vk-btn"
                  >
                    <Upload aria-hidden="true" />
                    <span>
                      {uploadingKey === "hero" ? "Mengunggah..." : "Unggah Baru"}
                    </span>
                  </button>
                  {brochure.config.assets.heroPhotoUrl ? (
                    <button
                      type="button"
                      onClick={() => {
                        const prevHeroUrl = brochure.config.assets.heroPhotoUrl;
                        const nextConfig: BrochureState["config"] = {
                          ...brochure.config,
                          assets: {
                            ...brochure.config.assets,
                            heroPhotoUrl: null,
                          },
                        };
                        onChangeBrochure({ ...brochure, config: nextConfig });
                        discardUnusedDraftUrl(prevHeroUrl, nextConfig);
                      }}
                      className="vk-btn"
                      aria-label="Reset foto utama ke sampul proyek"
                    >
                      <Trash2 aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
                <div className="mt-1 flex items-center gap-1.5">
                  <span className="bento-hint">Fokus crop:</span>
                  {HERO_FOCUS_OPTIONS.map((focus) => (
                    <button
                      key={focus}
                      type="button"
                      onClick={() =>
                        updateConfig((p) => ({
                          ...p,
                          assets: { ...p.assets, heroFocus: focus },
                        }))
                      }
                      aria-pressed={brochure.config.assets.heroFocus === focus}
                      className="bento-chip"
                    >
                      {HERO_FOCUS_LABEL[focus]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Slot Foto Pendukung Mengikuti Template */}
              {manifest.gallerySlotCount > 0 ? (
                <div className="bento-field">
                  <span className="bento-label">
                    Slot Foto Pendukung ({manifest.gallerySlotCount} Slot untuk{" "}
                    {manifest.name})
                  </span>
                  <span className="bento-hint">
                    {manifest.gallerySlotDescription}
                  </span>

                  <div className="mt-1 flex flex-col gap-2">
                    {Array.from(
                      { length: manifest.gallerySlotCount },
                      (_, idx) => {
                        const item = brochure.config.assets.galleryItems[idx];
                        const isUploading = uploadingKey === `gallery-${idx}`;
                        const slotTitle =
                          manifest.gallerySlotLabels[idx] ||
                          `Slot Foto ${idx + 1}`;
                        return (
                          <div
                            key={idx}
                            className="flex flex-col gap-2 rounded-xl p-2.5"
                            style={{
                              background: "var(--vk-color-surface-alt)",
                              border: "1px solid var(--vk-color-border)",
                            }}
                          >
                            <span className="text-xs font-semibold">
                              {slotTitle}
                            </span>
                            <div className="flex items-center gap-2.5">
                              <div
                                className="h-14 w-20 shrink-0 overflow-hidden rounded-lg border"
                                style={{
                                  borderColor: "var(--vk-color-border)",
                                  background: "var(--vk-color-bg)",
                                }}
                              >
                                {item?.url ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={item.url}
                                    alt={slotTitle}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <div className="bento-muted flex h-full w-full items-center justify-center text-[10px]">
                                    Slot {idx + 1}
                                  </div>
                                )}
                              </div>

                              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPickerSlot({
                                      kind: "gallery",
                                      index: idx,
                                    })
                                  }
                                  className="vk-btn"
                                >
                                  <ImagePlus aria-hidden="true" />
                                  <span>Galeri</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    triggerUploadForSlot({
                                      kind: "gallery",
                                      index: idx,
                                    })
                                  }
                                  disabled={uploadingKey !== null}
                                  className="vk-btn"
                                >
                                  <Upload aria-hidden="true" />
                                  <span>
                                    {isUploading ? "Mengunggah..." : "Unggah"}
                                  </span>
                                </button>
                                {item?.url ? (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveGallerySlot(idx)}
                                    className="vk-btn"
                                    aria-label={`Kosongkan ${slotTitle}`}
                                  >
                                    <Trash2 aria-hidden="true" />
                                  </button>
                                ) : null}
                              </div>
                            </div>

                            {manifest.galleryLabelsSupported ? (
                              <input
                                className="bento-input"
                                disabled={!item?.url}
                                placeholder={
                                  item?.url
                                    ? manifest.defaultGalleryLabels[idx] ||
                                      `Label ruangan ${idx + 1}`
                                    : `Pilih/unggah foto dahulu untuk ubah label (${
                                        manifest.defaultGalleryLabels[idx] ||
                                        `Slot ${idx + 1}`
                                      })`
                                }
                                value={item?.label ?? ""}
                                onChange={(e) =>
                                  handleGalleryLabelChange(idx, e.target.value)
                                }
                              />
                            ) : null}
                          </div>
                        );
                      }
                    )}
                  </div>
                </div>
              ) : (
                <div
                  className="rounded-xl p-3 text-xs"
                  style={{
                    background: "var(--vk-color-surface-alt)",
                    border: "1px solid var(--vk-color-border)",
                  }}
                >
                  <span className="font-semibold">Slot Foto Pendukung: </span>
                  <span className="bento-muted">
                    {manifest.gallerySlotDescription}
                  </span>
                </div>
              )}
            </div>
          ) : null}

          {/* TAB 3: Konten & Pengaturan Dinamis Mengikuti Template */}
          {activeTab === "content" ? (
            <div className="flex flex-col gap-3.5">
              {/* Konteks Template Aktif */}
              <div
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs"
                style={{
                  background: "var(--vk-color-surface-alt)",
                  border: "1px solid var(--vk-color-border)",
                }}
              >
                <span className="font-semibold" style={{ color: "var(--vk-color-text)" }}>
                  Konten: {manifest.name}
                </span>
                <span className="bento-muted">
                  {manifest.maxFeatures > 0
                    ? `Maks. ${manifest.maxFeatures} Fitur`
                    : "3 Kolom Keunggulan"}
                </span>
              </div>

              <div className="bento-field">
                <label className="bento-label" htmlFor="b-title">
                  Judul Utama Brosur
                </label>
                <input
                  id="b-title"
                  className="bento-input"
                  placeholder={project.name}
                  value={brochure.config.titleOverride ?? ""}
                  onChange={(e) =>
                    updateConfig((p) => ({
                      ...p,
                      titleOverride: e.target.value || null,
                    }))
                  }
                />
              </div>

              {manifest.contentFields.hasTagline ? (
                <div className="bento-field">
                  <label className="bento-label" htmlFor="b-tagline">
                    {manifest.fieldLabels?.tagline ?? "Tagline / Kategori Atas"}
                  </label>
                  <input
                    id="b-tagline"
                    className="bento-input"
                    placeholder="Contoh: Hunian Modern Siap Huni"
                    value={brochure.config.tagline ?? ""}
                    onChange={(e) =>
                      updateConfig((p) => ({
                        ...p,
                        tagline: e.target.value || null,
                      }))
                    }
                  />
                </div>
              ) : null}

              {manifest.contentFields.hasSubheadline ? (
                <div className="bento-field">
                  <label className="bento-label" htmlFor="b-sub">
                    {manifest.fieldLabels?.subheadline ?? "Subjudul Hero"}
                  </label>
                  <input
                    id="b-sub"
                    className="bento-input"
                    placeholder={`${project.area}`}
                    value={brochure.config.subheadline ?? ""}
                    onChange={(e) =>
                      updateConfig((p) => ({
                        ...p,
                        subheadline: e.target.value || null,
                      }))
                    }
                  />
                </div>
              ) : null}

              {manifest.contentFields.hasPromoBadge ||
              manifest.contentFields.hasPillTag ? (
                <div
                  className={`grid grid-cols-1 gap-2 ${
                    manifest.contentFields.hasPromoBadge &&
                    manifest.contentFields.hasPillTag
                      ? "sm:grid-cols-2"
                      : ""
                  }`}
                >
                  {manifest.contentFields.hasPromoBadge ? (
                    <div className="bento-field">
                      <label className="bento-label" htmlFor="b-promo-badge">
                        {manifest.fieldLabels?.promoBadge ?? "Teks Badge Promo"}
                      </label>
                      <input
                        id="b-promo-badge"
                        className="bento-input"
                        placeholder="HARGA TERBAIK"
                        value={brochure.config.promoBadge ?? ""}
                        onChange={(e) =>
                          updateConfig((p) => ({
                            ...p,
                            promoBadge: e.target.value || null,
                          }))
                        }
                      />
                    </div>
                  ) : null}
                  {manifest.contentFields.hasPillTag ? (
                    <div className="bento-field">
                      <label className="bento-label" htmlFor="b-pill-tag">
                        {manifest.fieldLabels?.pillTag ?? "Label Pill Promo"}
                      </label>
                      <input
                        id="b-pill-tag"
                        className="bento-input"
                        placeholder="Contoh: 2026 / Komersil"
                        value={brochure.config.pillTag ?? ""}
                        onChange={(e) =>
                          updateConfig((p) => ({
                            ...p,
                            pillTag: e.target.value || null,
                          }))
                        }
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* Harga Custom (hanya tampil saat sakelar Harga aktif) */}
              {brochure.config.visibility.showPrice ? (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="bento-field">
                    <label className="bento-label" htmlFor="b-price-label">
                      Label Harga
                    </label>
                    <input
                      id="b-price-label"
                      className="bento-input"
                      placeholder="Harga Mulai"
                      value={brochure.config.priceLabel ?? ""}
                      onChange={(e) =>
                        updateConfig((p) => ({
                          ...p,
                          priceLabel: e.target.value || null,
                        }))
                      }
                    />
                  </div>
                  <div className="bento-field">
                    <label className="bento-label" htmlFor="b-price-override">
                      Nominal Harga Custom
                    </label>
                    <input
                      id="b-price-override"
                      className="bento-input bento-num"
                      inputMode="numeric"
                      placeholder="Contoh: 385.000.000"
                      value={brochure.config.priceOverride ?? ""}
                      onChange={(e) =>
                        updateConfig((p) => ({
                          ...p,
                          priceOverride:
                            formatPriceOverrideInput(e.target.value) || null,
                        }))
                      }
                    />
                  </div>
                </div>
              ) : null}

              {manifest.contentFields.hasCtaLabel ||
              (manifest.contentFields.hasPriceFallbackCta &&
                !brochure.config.visibility.showPrice) ? (
                <div className="bento-field">
                  <label className="bento-label" htmlFor="b-cta">
                    {manifest.contentFields.hasCtaLabel
                      ? (manifest.fieldLabels?.ctaLabel ??
                        "Teks Tombol / Banner CTA")
                      : "Teks Pengganti Harga"}
                  </label>
                  <input
                    id="b-cta"
                    className="bento-input"
                    placeholder="HUBUNGI KAMI"
                    value={brochure.config.ctaLabel ?? ""}
                    onChange={(e) =>
                      updateConfig((p) => ({
                        ...p,
                        ctaLabel: e.target.value || null,
                      }))
                    }
                  />
                </div>
              ) : null}

              {manifest.contentFields.hasCalloutText ? (
                <div className="bento-field">
                  <label className="bento-label" htmlFor="b-callout">
                    {manifest.fieldLabels?.calloutText ??
                      "Slogan / Callout Sorotan"}
                  </label>
                  <input
                    id="b-callout"
                    className="bento-input"
                    placeholder="Hunian Ideal Untuk Keluarga Masa Kini"
                    value={brochure.config.calloutText ?? ""}
                    onChange={(e) =>
                      updateConfig((p) => ({
                        ...p,
                        calloutText: e.target.value || null,
                      }))
                    }
                  />
                </div>
              ) : null}

              {/* Deskripsi Utama (hanya tampil saat sakelar Deskripsi aktif) */}
              {brochure.config.visibility.showDescription ? (
                <div className="bento-field">
                  <div className="flex items-center justify-between gap-2">
                    <label className="bento-label" htmlFor="b-desc">
                      Deskripsi Properti
                    </label>
                    {brochure.config.descriptionOverride !== null ? (
                      <button
                        type="button"
                        onClick={() =>
                          updateConfig((p) => ({
                            ...p,
                            descriptionOverride: null,
                          }))
                        }
                        className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold underline"
                        style={{ color: "var(--vk-color-primary-text)" }}
                      >
                        <RotateCcw size={12} aria-hidden="true" />
                        <span>Reset ke Master</span>
                      </button>
                    ) : null}
                  </div>
                  <textarea
                    id="b-desc"
                    className="bento-textarea whitespace-pre-wrap"
                    placeholder="Otomatis mengikuti deskripsi properti..."
                    value={descriptionValue}
                    onChange={(e) =>
                      updateConfig((p) => ({
                        ...p,
                        descriptionOverride: e.target.value,
                      }))
                    }
                  />
                </div>
              ) : null}

              {manifest.contentFields.hasSecondaryCopy ? (
                <div className="flex flex-col gap-2 rounded-xl p-3"
                  style={{
                    background: "var(--vk-color-surface-alt)",
                    border: "1px solid var(--vk-color-border)",
                  }}
                >
                  <div className="bento-field">
                    <label className="bento-label" htmlFor="b-sec-head">
                      {manifest.fieldLabels?.secondaryHeading ??
                        "Judul Blok Kedua"}
                    </label>
                    <input
                      id="b-sec-head"
                      className="bento-input"
                      placeholder="Keunggulan Kawasan"
                      value={brochure.config.secondaryHeading ?? ""}
                      onChange={(e) =>
                        updateConfig((p) => ({
                          ...p,
                          secondaryHeading: e.target.value || null,
                        }))
                      }
                    />
                  </div>
                  <div className="bento-field">
                    <label className="bento-label" htmlFor="b-sec-desc">
                      {manifest.fieldLabels?.secondaryDescription ??
                        "Teks Blok Kedua"}
                    </label>
                    <textarea
                      id="b-sec-desc"
                      className="bento-textarea whitespace-pre-wrap"
                      placeholder="Tambahan info lokasi, akses tol, atau fasilitas sekitar..."
                      value={brochure.config.secondaryDescription ?? ""}
                      onChange={(e) =>
                        updateConfig((p) => ({
                          ...p,
                          secondaryDescription: e.target.value,
                        }))
                      }
                    />
                  </div>
                </div>
              ) : null}

              {/* Poin Fitur/Spesifikasi (dinamis sesuai kapasitas template) */}
              {manifest.maxFeatures > 0 ? (
                <div className="bento-field">
                  <label className="bento-label" htmlFor="b-highlight">
                    {manifest.fieldLabels?.features ??
                      "Daftar Fitur / Spesifikasi"}{" "}
                    (Maksimal {manifest.maxFeatures})
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="b-highlight"
                      className="bento-input"
                      placeholder="Contoh: 3 Kamar Tidur · SHM Lengkap"
                      value={newHighlight}
                      onChange={(e) => setNewHighlight(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddHighlight();
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={handleAddHighlight}
                      disabled={
                        !newHighlight.trim() ||
                        brochure.config.highlights.length >=
                          manifest.maxFeatures
                      }
                      className="vk-btn shrink-0"
                    >
                      <Plus aria-hidden="true" />
                      <span>Tambah</span>
                    </button>
                  </div>
                  {brochure.config.highlights.length > manifest.maxFeatures ? (
                    <span className="bento-hint">
                      Template ini menampilkan {manifest.maxFeatures} poin
                      pertama dari {brochure.config.highlights.length} fitur
                      tersimpan.
                    </span>
                  ) : null}
                  {brochure.config.highlights.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {brochure.config.highlights.map((item, idx) => (
                        <span
                          key={`${item}-${idx}`}
                          className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium"
                          style={{
                            background: "var(--vk-color-surface-alt)",
                            border: "1px solid var(--vk-color-border)",
                          }}
                        >
                          <span>{item}</span>
                          <button
                            type="button"
                            onClick={() =>
                              updateConfig((p) => ({
                                ...p,
                                highlights: p.highlights.filter(
                                  (_, i) => i !== idx
                                ),
                              }))
                            }
                            aria-label={`Hapus fitur ${item}`}
                            className="cursor-pointer rounded-full p-0.5 hover:bg-black/10"
                          >
                            <X size={12} aria-hidden="true" />
                          </button>
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* 3 Kolom Benefit Khusus Template Geometris Navy Kuning */}
              {manifest.contentFields.hasBenefits ? (
                <div className="flex flex-col gap-2">
                  <span className="bento-label">3 Kolom Keunggulan (Blok Bawah)</span>
                  {[0, 1, 2].map((idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 gap-1.5 rounded-xl p-2.5"
                      style={{
                        background: "var(--vk-color-surface-alt)",
                        border: "1px solid var(--vk-color-border)",
                      }}
                    >
                      <input
                        className="bento-input"
                        placeholder={`Judul Kolom ${idx + 1}`}
                        value={brochure.config.benefits[idx]?.title ?? ""}
                        onChange={(e) =>
                          handleUpdateBenefit(idx, "title", e.target.value)
                        }
                      />
                      <input
                        className="bento-input"
                        placeholder={`Keterangan singkat kolom ${idx + 1}`}
                        value={brochure.config.benefits[idx]?.text ?? ""}
                        onChange={(e) =>
                          handleUpdateBenefit(idx, "text", e.target.value)
                        }
                      />
                    </div>
                  ))}
                </div>
              ) : null}

              {/* Kontak Custom */}
              <div
                className="flex flex-col gap-2.5 rounded-xl p-3"
                style={{
                  background: "var(--vk-color-surface-alt)",
                  border: "1px solid var(--vk-color-border)",
                }}
              >
                <span className="bento-label">Kontak Custom pada Brosur</span>
                <div
                  className={`grid grid-cols-1 gap-2 ${
                    manifest.contentFields.hasSalesName ? "sm:grid-cols-2" : ""
                  }`}
                >
                  {manifest.contentFields.hasSalesName ? (
                    <div className="bento-field">
                      <label className="bento-hint" htmlFor="b-sales-name">
                        Nama Sales / Agensi
                      </label>
                      <input
                        id="b-sales-name"
                        className="bento-input"
                        placeholder="Nama Anda"
                        value={brochure.config.contact.salesName ?? ""}
                        onChange={(e) =>
                          updateConfig((p) => ({
                            ...p,
                            contact: {
                              ...p.contact,
                              salesName: e.target.value || null,
                            },
                          }))
                        }
                      />
                    </div>
                  ) : null}
                  <div className="bento-field">
                    <label className="bento-hint" htmlFor="b-wa">
                      No HP / WhatsApp Utama
                    </label>
                    <input
                      id="b-wa"
                      className="bento-input"
                      type="tel"
                      placeholder="0812xxxxxxxx"
                      value={brochure.config.contact.whatsappNumber ?? ""}
                      onChange={(e) =>
                        updateConfig((p) => ({
                          ...p,
                          contact: {
                            ...p.contact,
                            whatsappNumber: e.target.value || null,
                          },
                        }))
                      }
                    />
                  </div>
                </div>

                {manifest.contentFields.hasSecondaryPhone ? (
                  <div className="bento-field">
                    <label className="bento-hint" htmlFor="b-wa2">
                      No HP / Telepon Kedua (Opsional)
                    </label>
                    <input
                      id="b-wa2"
                      className="bento-input"
                      type="tel"
                      placeholder="0813xxxxxxxx"
                      value={brochure.config.contact.secondaryPhone ?? ""}
                      onChange={(e) =>
                        updateConfig((p) => ({
                          ...p,
                          contact: {
                            ...p.contact,
                            secondaryPhone: e.target.value || null,
                          },
                        }))
                      }
                    />
                  </div>
                ) : null}

                {manifest.contentFields.hasEmail ||
                manifest.contentFields.hasWebsite ? (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {manifest.contentFields.hasEmail ? (
                      <div className="bento-field">
                        <label className="bento-hint" htmlFor="b-email">
                          Email Custom (Opsional)
                        </label>
                        <input
                          id="b-email"
                          className="bento-input"
                          type="email"
                          placeholder="sales@perusahaan.id"
                          value={brochure.config.contact.email ?? ""}
                          onChange={(e) =>
                            updateConfig((p) => ({
                              ...p,
                              contact: {
                                ...p.contact,
                                email: e.target.value || null,
                              },
                            }))
                          }
                        />
                      </div>
                    ) : null}

                    {manifest.contentFields.hasWebsite ? (
                      <div className="bento-field">
                        <label className="bento-hint" htmlFor="b-web">
                          Website / Instagram (Opsional)
                        </label>
                        <input
                          id="b-web"
                          className="bento-input"
                          placeholder="www.domainanda.com"
                          value={brochure.config.contact.website ?? ""}
                          onChange={(e) =>
                            updateConfig((p) => ({
                              ...p,
                              contact: {
                                ...p.contact,
                                website: e.target.value || null,
                              },
                            }))
                          }
                        />
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {/* Sakelar Visibilitas & Tabel Unit Opsional */}
              <div className="bento-field">
                <span className="bento-label">Tampilkan di Brosur</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { key: "showDescription", label: "Deskripsi" },
                      { key: "showPrice", label: "Harga" },
                      { key: "showDeveloper", label: "Nama Developer" },
                      { key: "showAddress", label: "Alamat" },
                      { key: "showMapsQr", label: "QR Google Maps" },
                      {
                        key: "showUnitTable",
                        label: "Tabel Unit & Pembayaran",
                      },
                    ] as const
                  ).map((item) => {
                    const active = brochure.config.visibility[item.key];
                    return (
                      <label
                        key={item.key}
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium"
                        style={{
                          background: "var(--vk-color-surface-alt)",
                          border: "1px solid var(--vk-color-border)",
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={(e) =>
                            updateConfig((p) => ({
                              ...p,
                              visibility: {
                                ...p.visibility,
                                [item.key]: e.target.checked,
                              },
                            }))
                          }
                        />
                        <span>{item.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {brochure.config.visibility.showUnitTable &&
              project.units.length > 0 ? (
                <div className="bento-field">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="bento-label">
                      Pilih Unit untuk Tabel ({project.units.length})
                    </span>
                    <div className="flex items-center gap-3 text-xs">
                      <label className="flex cursor-pointer items-center gap-1">
                        <input
                          type="checkbox"
                          checked={brochure.config.visibility.showStock}
                          onChange={(e) =>
                            updateConfig((p) => ({
                              ...p,
                              visibility: {
                                ...p.visibility,
                                showStock: e.target.checked,
                              },
                            }))
                          }
                        />
                        <span>Stok</span>
                      </label>
                      <label className="flex cursor-pointer items-center gap-1">
                        <input
                          type="checkbox"
                          checked={brochure.config.visibility.showPayments}
                          onChange={(e) =>
                            updateConfig((p) => ({
                              ...p,
                              visibility: {
                                ...p.visibility,
                                showPayments: e.target.checked,
                              },
                            }))
                          }
                        />
                        <span>Pembayaran</span>
                      </label>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    {project.units.map((unit) => {
                      const checked =
                        brochure.config.selectedUnitIds === null ||
                        brochure.config.selectedUnitIds.includes(unit.id);
                      return (
                        <label
                          key={unit.id}
                          className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs"
                          style={{
                            background: "var(--vk-color-surface-alt)",
                            border: "1px solid var(--vk-color-border)",
                          }}
                        >
                          <span className="flex items-center gap-2 font-medium">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleToggleUnit(unit.id)}
                            />
                            <span>
                              {unit.blockName ? `${unit.blockName} · ` : ""}
                              {unit.typeName}
                            </span>
                          </span>
                          <span className="bento-num">
                            {formatRupiah(unit.price)}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Aksi Simpan & Unduh PNG di Editor */}
          <div
            className="mt-2 flex flex-wrap items-center gap-2 pt-3"
            style={{ borderTop: "1px solid var(--vk-color-border)" }}
          >
            <button
              type="button"
              onClick={() => void onSaveBrochure()}
              disabled={saving}
              className="vk-btn vk-btn--primary flex-1"
            >
              <Save aria-hidden="true" />
              <span>
                {saving
                  ? "Menyimpan..."
                  : dirty
                    ? "Simpan Brosur"
                    : "Tersimpan"}
              </span>
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadPng()}
              disabled={exportingPng}
              className="vk-btn"
            >
              <span>{exportingPng ? "Mengekspor..." : "Unduh PNG HD"}</span>
            </button>
          </div>
        </ScrollReveal>

        {/* Panel Live Preview Kanan */}
        <section
          aria-label="Pratinjau Brosur"
          className={`dp-brochure-preview-pane lg:col-span-7 ${
            mobilePane === "editor"
              ? "max-lg:fixed max-lg:-left-[9999px] max-lg:top-0 max-lg:pointer-events-none max-lg:opacity-0 lg:block"
              : "block"
          }`}
        >
          <div className="lg:sticky lg:top-[60px]">
            <ScrollReveal>
              <BrochureCanvas
                project={project}
                brochure={brochure}
                canvasRef={canvasRef}
              />
            </ScrollReveal>
          </div>
        </section>
      </div>

      {/* Modal Picker Foto dari Galeri Proyek */}
      <AccessibleModal
        open={pickerSlot !== null}
        onClose={() => setPickerSlot(null)}
        title="Pilih Foto dari Galeri Properti"
      >
        {galleryPhotos.length === 0 ? (
          <div className="bento-state">
            <p className="bento-muted">
              Belum ada foto di galeri proyek ini. Anda dapat langsung
              mengunggah foto baru dari tombol Unggah.
            </p>
            {pickerSlot ? (
              <button
                type="button"
                onClick={() => {
                  const target = pickerSlot;
                  setPickerSlot(null);
                  triggerUploadForSlot(target);
                }}
                className="vk-btn vk-btn--primary"
              >
                <Upload aria-hidden="true" />
                <span>Unggah Foto Baru</span>
              </button>
            ) : null}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {galleryPhotos.map((photo) => (
              <button
                key={photo.id}
                type="button"
                onClick={() =>
                  pickerSlot && applyAssetToSlot(pickerSlot, photo.highResUrl)
                }
                className="group relative cursor-pointer overflow-hidden rounded-xl border p-0 text-left"
                style={{
                  aspectRatio: "4 / 3",
                  borderColor: "var(--vk-color-border)",
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.thumbnailUrl}
                  alt="Pilihan foto galeri properti"
                  className="h-full w-full object-cover transition-transform group-hover:scale-105"
                />
                {photo.isCover ? (
                  <span className="bento-badge bento-badge--ok absolute left-1.5 top-1.5">
                    Sampul
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        )}
      </AccessibleModal>
    </div>
  );
}
