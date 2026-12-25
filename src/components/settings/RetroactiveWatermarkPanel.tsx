"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Stamp,
  X,
} from "lucide-react";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import { discardDraftUploads } from "@/lib/draft-uploads";
import {
  requestCloudinarySignature,
  uploadToCloudinaryDirect,
} from "@/lib/image-upload";
import type {
  RetroactiveWatermarkAsset,
  WatermarkAssetGroup,
} from "@/lib/retroactive-watermark";
import {
  OFFLINE_MUTATION_MESSAGE,
  useOnlineStatus,
} from "@/lib/use-online-status";
import { emitRealtimeDataUpdate } from "@/lib/use-realtime-sync";
import {
  DEFAULT_WATERMARK_CONFIG,
  WATERMARK_POSITION_LABELS,
  type WatermarkConfig,
} from "@/lib/watermark-config";
import { applyWatermarkToFile } from "@/lib/watermark-engine";

interface ProjectChoice {
  id: string;
  name: string;
  area: string;
}

export interface RetroactiveWatermarkPanelProps {
  /** Jika diisi, pemilih perumahan disembunyikan dan panel langsung mengunci perumahan ini. */
  projectId?: string;
  projectName?: string;
  /** Konfigurasi tersimpan dari parent (halaman Pengaturan Watermark) bila tersedia. */
  watermarkConfig?: WatermarkConfig | null;
  /** True bila ada perubahan watermark di halaman Pengaturan yang belum disimpan. */
  hasUnsavedWatermarkChanges?: boolean;
  /** Dipanggil setelah minimal 1 foto berhasil diperbarui. */
  onCompleted?: (updatedCount: number) => void;
  /** Memberi tahu parent saat proses batch sedang berjalan agar modal tidak ditutup paksa. */
  onProcessingChange?: (processing: boolean) => void;
  /** Tampilkan judul section internal (true saat embedded di halaman Pengaturan). */
  showHeader?: boolean;
}

const GROUP_META: Array<{
  key: WatermarkAssetGroup;
  title: string;
  hint: string;
}> = [
  {
    key: "cover_gallery",
    title: "Sampul & Galeri",
    hint: "Foto sampul dan galeri utama perumahan.",
  },
  {
    key: "siteplan",
    title: "Siteplan",
    hint: "Diproses lossless (PNG) agar teks kavling tetap tajam.",
  },
  {
    key: "unit_photo",
    title: "Foto Unit",
    hint: "Foto pustaka unit dan foto unit lama.",
  },
  {
    key: "floor_plan",
    title: "Denah",
    hint: "Diproses lossless (PNG) agar ukuran ruangan tetap jelas.",
  },
];

function filenameFromAsset(
  asset: RetroactiveWatermarkAsset,
  contentType: string,
  extHeader: string | null
): string {
  const safeBase =
    asset.label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "foto-properti";
  const ext =
    extHeader && /^[a-z0-9]+$/i.test(extHeader)
      ? extHeader.toLowerCase()
      : contentType === "image/png"
        ? "png"
        : contentType === "image/webp"
          ? "webp"
          : "jpg";
  return `${safeBase}.${ext}`;
}

export function RetroactiveWatermarkPanel({
  projectId: lockedProjectId,
  projectName: lockedProjectName,
  watermarkConfig: providedConfig,
  hasUnsavedWatermarkChanges = false,
  onCompleted,
  onProcessingChange,
  showHeader = false,
}: RetroactiveWatermarkPanelProps) {
  const isOnline = useOnlineStatus();
  const cancelRequestedRef = useRef(false);

  const [projectsList, setProjectsList] = useState<ProjectChoice[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(!lockedProjectId);
  const [selectedProjectId, setSelectedProjectId] = useState(
    lockedProjectId ?? ""
  );

  const [loadedConfig, setLoadedConfig] = useState<WatermarkConfig | null>(
    providedConfig ?? null
  );
  const [loadingConfig, setLoadingConfig] = useState(providedConfig === undefined);

  const [assets, setAssets] = useState<RetroactiveWatermarkAsset[]>([]);
  const [fetchedProjectName, setFetchedProjectName] = useState(
    lockedProjectName ?? ""
  );
  const [loadingAssets, setLoadingAssets] = useState(false);
  const [assetsError, setAssetsError] = useState<string | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState<{
    current: number;
    total: number;
    label: string;
    step: string;
  } | null>(null);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    onProcessingChange?.(processing);
  }, [processing, onProcessingChange]);

  useEffect(() => {
    return () => {
      cancelRequestedRef.current = true;
      onProcessingChange?.(false);
    };
  }, [onProcessingChange]);

  const effectiveProjectId = lockedProjectId ?? selectedProjectId;
  const activeProjectName = lockedProjectId
    ? (lockedProjectName || fetchedProjectName)
    : fetchedProjectName;

  const activeConfig = useMemo(
    () =>
      providedConfig !== undefined
        ? (providedConfig ?? DEFAULT_WATERMARK_CONFIG)
        : (loadedConfig ?? DEFAULT_WATERMARK_CONFIG),
    [providedConfig, loadedConfig]
  );

  useEffect(() => {
    if (providedConfig !== undefined) {
      return;
    }

    let cancelled = false;
    async function fetchConfig() {
      setLoadingConfig(true);
      try {
        const res = await fetch("/api/settings/watermark", {
          cache: "no-store",
        });
        const data = (await res.json()) as { watermark?: WatermarkConfig };
        if (!cancelled && res.ok && data.watermark) {
          setLoadedConfig(data.watermark);
        }
      } catch {
        // Fallback default ditangani state activeConfig
      } finally {
        if (!cancelled) setLoadingConfig(false);
      }
    }

    void fetchConfig();
    return () => {
      cancelled = true;
    };
  }, [providedConfig]);

  useEffect(() => {
    if (lockedProjectId) return;

    let cancelled = false;
    async function fetchProjects() {
      setLoadingProjects(true);
      try {
        const res = await fetch("/api/projects", { cache: "no-store" });
        const data = (await res.json()) as {
          projects?: Array<{ id: string; name: string; area: string }>;
        };
        if (!cancelled && res.ok && Array.isArray(data.projects)) {
          setProjectsList(data.projects);
          setSelectedProjectId((prev) =>
            prev && data.projects!.some((p) => p.id === prev)
              ? prev
              : (data.projects![0]?.id ?? "")
          );
        }
      } catch {
        if (!cancelled) {
          setAssetsError("Gagal memuat daftar perumahan.");
        }
      } finally {
        if (!cancelled) setLoadingProjects(false);
      }
    }

    void fetchProjects();
    return () => {
      cancelled = true;
    };
  }, [lockedProjectId]);

  const loadAssets = useCallback(
    async (targetProjectId: string) => {
      if (!targetProjectId) {
        setAssets([]);
        setSelectedIds(new Set());
        return;
      }

      setLoadingAssets(true);
      setAssetsError(null);
      try {
        const res = await fetch(
          `/api/projects/${targetProjectId}/watermark-assets`,
          { cache: "no-store" }
        );
        const data = (await res.json()) as {
          project?: { id: string; name: string };
          assets?: RetroactiveWatermarkAsset[];
          error?: string;
        };
        if (!res.ok || !data.assets) {
          setAssets([]);
          setAssetsError(
            data.error ?? "Gagal memuat daftar foto perumahan dari server."
          );
          return;
        }
        setAssets(data.assets);
        if (data.project?.name) {
          setFetchedProjectName(data.project.name);
        }
        setSelectedIds((prev) => {
          const valid = new Set(data.assets!.map((a) => a.cloudinaryPublicId));
          const next = new Set<string>();
          for (const id of prev) {
            if (valid.has(id)) next.add(id);
          }
          return next;
        });
      } catch {
        setAssetsError("Koneksi terputus saat memuat foto perumahan.");
      } finally {
        setLoadingAssets(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!effectiveProjectId) return;
    let cancelled = false;
    async function run() {
      setLoadingAssets(true);
      setAssetsError(null);
      try {
        const res = await fetch(
          `/api/projects/${effectiveProjectId}/watermark-assets`,
          { cache: "no-store" }
        );
        const data = (await res.json()) as {
          project?: { id: string; name: string };
          assets?: RetroactiveWatermarkAsset[];
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok || !data.assets) {
          setAssets([]);
          setAssetsError(
            data.error ?? "Gagal memuat daftar foto perumahan dari server."
          );
          return;
        }
        setAssets(data.assets);
        if (data.project?.name) {
          setFetchedProjectName(data.project.name);
        }
        setSelectedIds(new Set());
      } catch {
        if (!cancelled) {
          setAssetsError("Koneksi terputus saat memuat foto perumahan.");
        }
      } finally {
        if (!cancelled) setLoadingAssets(false);
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [effectiveProjectId]);

  const groupedAssets = useMemo(() => {
    const map = new Map<WatermarkAssetGroup, RetroactiveWatermarkAsset[]>();
    for (const meta of GROUP_META) {
      map.set(meta.key, []);
    }
    for (const asset of assets) {
      const list = map.get(asset.group);
      if (list) list.push(asset);
    }
    return map;
  }, [assets]);

  const unwatermarkedCount = useMemo(
    () => assets.filter((a) => !a.isWatermarked).length,
    [assets]
  );

  const selectedAssets = useMemo(
    () => assets.filter((a) => selectedIds.has(a.cloudinaryPublicId)),
    [assets, selectedIds]
  );

  const selectedIncludesAlreadyWatermarked = useMemo(
    () => selectedAssets.some((a) => a.isWatermarked),
    [selectedAssets]
  );

  function toggleAsset(publicId: string) {
    if (processing) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(publicId)) {
        next.delete(publicId);
      } else {
        next.add(publicId);
      }
      return next;
    });
  }

  function selectUnwatermarked() {
    if (processing) return;
    setSelectedIds(
      new Set(
        assets.filter((a) => !a.isWatermarked).map((a) => a.cloudinaryPublicId)
      )
    );
  }

  function selectAll() {
    if (processing) return;
    setSelectedIds(new Set(assets.map((a) => a.cloudinaryPublicId)));
  }

  function clearSelection() {
    if (processing) return;
    setSelectedIds(new Set());
  }

  async function runBatchApply() {
    setConfirmOpen(false);
    setResultMsg(null);
    setErrorMsg(null);

    if (!isOnline) {
      setErrorMsg(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    if (!activeConfig.enabled) {
      setErrorMsg(
        "Aktifkan dan simpan Watermark Foto Otomatis terlebih dahulu sebelum memproses foto lama."
      );
      return;
    }

    if (selectedAssets.length === 0 || !effectiveProjectId) {
      return;
    }

    const targets = [...selectedAssets];
    cancelRequestedRef.current = false;
    setProcessing(true);

    let successCount = 0;
    let failedCount = 0;
    let lastError: string | null = null;
    let cancelledEarly = false;

    for (let idx = 0; idx < targets.length; idx += 1) {
      if (cancelRequestedRef.current) {
        cancelledEarly = true;
        break;
      }

      const asset = targets[idx];
      setProgress({
        current: idx + 1,
        total: targets.length,
        label: asset.label,
        step: "Mengambil foto asli...",
      });

      let uploadedPublicId: string | null = null;
      try {
        const sourceRes = await fetch(
          `/api/projects/${effectiveProjectId}/watermark-assets?publicId=${encodeURIComponent(
            asset.cloudinaryPublicId
          )}`,
          { cache: "no-store" }
        );
        if (!sourceRes.ok) {
          const errJson = (await sourceRes.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new Error(
            errJson?.error ?? "Gagal mengambil gambar sumber dari server."
          );
        }

        const contentType = (sourceRes.headers.get("content-type") ?? "")
          .split(";")[0]
          .trim()
          .toLowerCase();
        const extHeader = sourceRes.headers.get("x-asset-extension");
        const blob = await sourceRes.blob();
        const sourceFile = new File(
          [blob],
          filenameFromAsset(asset, contentType, extHeader),
          { type: contentType || blob.type || "image/jpeg" }
        );

        setProgress({
          current: idx + 1,
          total: targets.length,
          label: asset.label,
          step: "Menempelkan watermark (resolusi asli)...",
        });
        const rendered = await applyWatermarkToFile(sourceFile, activeConfig, {
          assetCategory: asset.assetCategory,
        });

        if (cancelRequestedRef.current) {
          cancelledEarly = true;
          break;
        }

        setProgress({
          current: idx + 1,
          total: targets.length,
          label: asset.label,
          step: "Mengunggah hasil ke Cloudinary...",
        });
        const signed = await requestCloudinarySignature(asset.targetFolder);
        const uploaded = await uploadToCloudinaryDirect(rendered.file, signed);
        uploadedPublicId = uploaded.public_id;

        setProgress({
          current: idx + 1,
          total: targets.length,
          label: asset.label,
          step: "Memperbarui database & brosur...",
        });

        const saveRes = await fetch(
          `/api/projects/${effectiveProjectId}/watermark-assets`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              oldPublicId: asset.cloudinaryPublicId,
              newPublicId: uploaded.public_id,
              newUrl: uploaded.secure_url,
              width: uploaded.width ?? rendered.width,
              height: uploaded.height ?? rendered.height,
              skipActivityLog: true,
            }),
          }
        );

        const saveData = (await saveRes.json().catch(() => null)) as {
          error?: string;
        } | null;
        if (!saveRes.ok) {
          throw new Error(
            saveData?.error ?? "Gagal memperbarui referensi foto di database."
          );
        }

        uploadedPublicId = null;
        successCount += 1;
      } catch (err) {
        if (uploadedPublicId) {
          void discardDraftUploads([uploadedPublicId]);
        }
        failedCount += 1;
        lastError =
          err instanceof Error ? err.message : "Terjadi kesalahan saat memproses foto.";
      }
    }

    setProcessing(false);
    setProgress(null);

    if (successCount > 0) {
      try {
        await fetch(`/api/projects/${effectiveProjectId}/watermark-assets`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "log_batch",
            batchCount: successCount,
          }),
        });
      } catch {
        // Kegagalan pencatatan ringkasan tidak membatalkan foto yang sudah berhasil disimpan
      }
      emitRealtimeDataUpdate();
      onCompleted?.(successCount);
      await loadAssets(effectiveProjectId);
      setSelectedIds(new Set());
    }

    if (cancelledEarly) {
      setResultMsg(
        `Proses dibatalkan. ${successCount} foto berhasil diberi watermark${
          failedCount > 0 ? `, ${failedCount} gagal` : ""
        }. Foto sisanya tetap aman tidak berubah.`
      );
    } else if (failedCount > 0) {
      setErrorMsg(
        `${successCount} foto berhasil diperbarui, ${failedCount} foto gagal (${
          lastError ?? "coba ulangi beberapa saat lagi"
        }).`
      );
    } else if (successCount > 0) {
      setResultMsg(
        `Selesai! ${successCount} foto pada ${
          activeProjectName || "perumahan ini"
        } berhasil diberi watermark dan disinkronkan ke seluruh tim.`
      );
    }
  }

  const watermarkReady =
    (providedConfig !== undefined || !loadingConfig) && activeConfig.enabled;
  const positionLabel =
    WATERMARK_POSITION_LABELS[activeConfig.position] ?? "Tengah";

  return (
    <div className="flex flex-col gap-3">
      {showHeader ? (
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="bento-tile-title flex items-center gap-2">
              <Stamp size={18} aria-hidden="true" />
              <span>Watermark Susulan (Foto Lama)</span>
            </h2>
            <p className="bento-muted !text-[13px]">
              Terapkan watermark Anda langsung ke foto sampul, galeri, siteplan,
              foto unit, dan denah yang sudah terlanjur terunggah.
            </p>
          </div>
          <span className="bento-badge">
            <ShieldCheck size={13} aria-hidden="true" />
            <span>
              {activeConfig.mode === "tiling" ? "Mode Tiling" : `Mode Single · ${positionLabel}`}
            </span>
          </span>
        </div>
      ) : null}

      {!loadingConfig && !activeConfig.enabled ? (
        <div className="bento-banner bento-banner--err" role="alert">
          <div className="flex flex-col gap-1.5">
            <span className="font-semibold">
              Watermark Foto Otomatis belum aktif pada akun Anda.
            </span>
            <span className="text-[12.5px]">
              Aktifkan dan simpan pengaturan watermark terlebih dahulu agar logo,
              posisi, ukuran, dan opacity bisa diterapkan ke foto lama.
            </span>
            {lockedProjectId ? (
              <div>
                <Link
                  href="/pengaturan/watermark"
                  className="vk-btn !min-h-[34px] !px-3 !text-[12.5px] inline-flex"
                >
                  Buka Pengaturan Watermark
                </Link>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {hasUnsavedWatermarkChanges ? (
        <div
          className="rounded-xl border px-3 py-2.5 text-[12.5px] flex items-start gap-2"
          style={{
            borderColor: "var(--vk-color-accent)",
            backgroundColor: "var(--vk-color-accent-soft)",
            color: "var(--vk-color-accent-text)",
          }}
          role="status"
        >
          <AlertTriangle size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Anda memiliki perubahan watermark yang belum disimpan. Tekan{" "}
            <strong>Simpan Pengaturan Watermark</strong> di atas agar foto baru
            dan watermark susulan memakai gaya terbaru.
          </span>
        </div>
      ) : null}

      {!lockedProjectId ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="bento-field flex-1" style={{ margin: 0 }}>
            <label className="bento-label" htmlFor="retro-wm-project">
              Pilih Perumahan
            </label>
            <select
              id="retro-wm-project"
              className="bento-select"
              value={selectedProjectId}
              disabled={loadingProjects || processing}
              onChange={(e) => {
                setSelectedProjectId(e.target.value);
                setResultMsg(null);
                setErrorMsg(null);
                setSelectedIds(new Set());
              }}
            >
              {loadingProjects ? (
                <option value="">Memuat daftar perumahan...</option>
              ) : projectsList.length === 0 ? (
                <option value="">Belum ada perumahan</option>
              ) : (
                projectsList.map((proj) => (
                  <option key={proj.id} value={proj.id}>
                    {proj.name} ({proj.area})
                  </option>
                ))
              )}
            </select>
          </div>
          <button
            type="button"
            className="vk-btn !min-h-[44px]"
            disabled={loadingAssets || processing || !effectiveProjectId}
            onClick={() => void loadAssets(effectiveProjectId)}
          >
            <RefreshCw
              size={15}
              className={loadingAssets ? "animate-spin" : ""}
              aria-hidden="true"
            />
            <span>Muat Ulang</span>
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
          <p className="bento-muted" style={{ margin: 0 }}>
            Perumahan: <strong>{activeProjectName || "Memuat..."}</strong>
            {watermarkReady
              ? ` · Gaya aktif: ${
                  activeConfig.mode === "tiling"
                    ? "Tiling"
                    : `Single (${positionLabel})`
                }, opacity ${Math.round(activeConfig.opacity * 100)}%`
              : ""}
          </p>
          <button
            type="button"
            className="vk-btn !min-h-[34px] !px-2.5 !text-[12px]"
            disabled={loadingAssets || processing || !effectiveProjectId}
            onClick={() => void loadAssets(effectiveProjectId)}
          >
            <RefreshCw
              size={13}
              className={loadingAssets ? "animate-spin" : ""}
              aria-hidden="true"
            />
            <span>Muat Ulang</span>
          </button>
        </div>
      )}

      {resultMsg ? (
        <div className="bento-banner bento-banner--ok" role="status">
          <span>{resultMsg}</span>
        </div>
      ) : null}

      {errorMsg ? (
        <div className="bento-banner bento-banner--err" role="alert">
          <span>{errorMsg}</span>
        </div>
      ) : null}

      {assetsError ? (
        <div className="bento-banner bento-banner--err" role="alert">
          <span>{assetsError}</span>
        </div>
      ) : null}

      {progress ? (
        <div
          className="rounded-xl border p-3 flex flex-col gap-2"
          style={{
            borderColor: "var(--vk-color-primary)",
            backgroundColor: "var(--vk-color-primary-soft)",
          }}
          role="status"
          aria-live="polite"
        >
          <div className="flex items-center justify-between gap-2 text-[13px]">
            <span className="font-semibold flex items-center gap-2">
              <Loader2 size={15} className="animate-spin" aria-hidden="true" />
              Memproses {progress.current} dari {progress.total} foto...
            </span>
            <button
              type="button"
              className="vk-btn !min-h-[30px] !px-2.5 !text-[12px]"
              onClick={() => {
                cancelRequestedRef.current = true;
              }}
            >
              <X size={13} aria-hidden="true" />
              <span>Batalkan</span>
            </button>
          </div>
          <div className="text-[12px] bento-muted">
            {progress.label}: {progress.step}
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
            <div
              className="h-full rounded-full transition-[width] duration-200"
              style={{
                width: `${Math.round((progress.current / progress.total) * 100)}%`,
                backgroundColor: "var(--vk-color-primary)",
              }}
            />
          </div>
        </div>
      ) : null}

      {loadingAssets ? (
        <div
          className="rounded-xl border p-4 text-[13px] bento-muted flex items-center gap-2"
          style={{ borderColor: "var(--vk-color-border)" }}
          role="status"
        >
          <Loader2 size={16} className="animate-spin" aria-hidden="true" />
          <span>Memuat daftar foto perumahan...</span>
        </div>
      ) : assets.length === 0 ? (
        <div
          className="rounded-xl border p-4 text-[13px] bento-muted"
          style={{ borderColor: "var(--vk-color-border)" }}
        >
          Belum ada foto sampul, galeri, siteplan, foto unit, maupun denah pada
          perumahan ini.
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap gap-1.5">
              {unwatermarkedCount > 0 ? (
                <button
                  type="button"
                  disabled={processing}
                  onClick={selectUnwatermarked}
                  className="vk-btn !min-h-[36px] !px-3 !text-[12px]"
                >
                  Pilih Belum Ber-watermark ({unwatermarkedCount})
                </button>
              ) : null}
              <button
                type="button"
                disabled={processing}
                onClick={selectAll}
                className="vk-btn !min-h-[36px] !px-3 !text-[12px]"
              >
                Pilih Semua ({assets.length})
              </button>
              {selectedIds.size > 0 ? (
                <button
                  type="button"
                  disabled={processing}
                  onClick={clearSelection}
                  className="vk-btn vk-btn--ghost !min-h-[36px] !px-2.5 !text-[12px]"
                >
                  Batal Pilih
                </button>
              ) : null}
            </div>
            <span className="text-[12.5px] font-semibold">
              {selectedIds.size} foto dipilih
            </span>
          </div>

          <div className="flex flex-col gap-4">
            {GROUP_META.map((group) => {
              const items = groupedAssets.get(group.key) ?? [];
              if (items.length === 0) return null;
              return (
                <div key={group.key} className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-1">
                    <h3 className="text-[13.5px] font-semibold">
                      {group.title} ({items.length})
                    </h3>
                    <span className="text-[11.5px] bento-muted">
                      {group.hint}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                    {items.map((asset) => {
                      const checked = selectedIds.has(asset.cloudinaryPublicId);
                      return (
                        <button
                          key={asset.cloudinaryPublicId}
                          type="button"
                          disabled={processing}
                          onClick={() => toggleAsset(asset.cloudinaryPublicId)}
                          aria-pressed={checked}
                          className="group relative flex flex-col overflow-hidden rounded-xl border text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                          style={{
                            borderColor: checked
                              ? "var(--vk-color-primary)"
                              : "var(--vk-color-border)",
                            backgroundColor: checked
                              ? "var(--vk-color-primary-soft)"
                              : "var(--vk-color-surface)",
                            boxShadow: checked
                              ? "0 0 0 1px var(--vk-color-primary)"
                              : "none",
                          }}
                        >
                          <div className="relative aspect-[4/3] w-full overflow-hidden bg-black/5">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={asset.thumbnailUrl}
                              alt={asset.label}
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                            <span
                              className="absolute left-2 top-2 inline-flex h-6 w-6 items-center justify-center rounded-md border text-[12px] font-bold shadow-sm"
                              style={{
                                borderColor: checked
                                  ? "var(--vk-color-primary)"
                                  : "rgba(255,255,255,0.85)",
                                backgroundColor: checked
                                  ? "var(--vk-color-primary)"
                                  : "rgba(23,20,18,0.58)",
                                color: "#FFFFFF",
                              }}
                              aria-hidden="true"
                            >
                              {checked ? "✓" : ""}
                            </span>
                            {asset.isCover ? (
                              <span className="absolute right-2 top-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                Sampul
                              </span>
                            ) : null}
                          </div>
                          <div className="flex flex-col gap-1 p-2">
                            <span className="truncate text-[12px] font-semibold">
                              {asset.label}
                            </span>
                            {asset.isWatermarked ? (
                              <span
                                className="inline-flex w-fit items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold"
                                style={{
                                  backgroundColor: "var(--vk-color-primary-soft)",
                                  color: "var(--vk-color-primary-text)",
                                }}
                              >
                                <CheckCircle2 size={11} aria-hidden="true" />
                                <span>Sudah di-watermark</span>
                              </span>
                            ) : (
                              <span className="text-[10.5px] bento-muted">
                                Belum tercatat ber-watermark
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3" style={{ borderColor: "var(--vk-color-border)" }}>
            <p className="text-[12px] bento-muted" style={{ margin: 0 }}>
              Centang hanya foto yang masih polos untuk mencegah watermark ganda.
            </p>
            <button
              type="button"
              disabled={
                processing ||
                !watermarkReady ||
                hasUnsavedWatermarkChanges ||
                selectedIds.size === 0
              }
              onClick={() => setConfirmOpen(true)}
              className="vk-btn vk-btn--primary vk-btn--lg w-full sm:w-auto"
            >
              <Stamp size={16} aria-hidden="true" />
              <span>
                Terapkan Watermark ({selectedIds.size} Foto)
              </span>
            </button>
          </div>
        </>
      )}

      <AccessibleModal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Konfirmasi Watermark Susulan"
        closeOnBackdropClick={false}
      >
        <div className="flex flex-col gap-3 text-[13.5px]">
          <p className="bento-muted" style={{ margin: 0 }}>
            Anda akan menempelkan watermark pribadi akun Anda ke{" "}
            <strong>{selectedAssets.length} foto</strong> pada perumahan{" "}
            <strong>{activeProjectName || "ini"}</strong>.
          </p>
          <div className="bento-banner bento-banner--err" role="note">
            <div className="flex flex-col gap-1 text-[12.5px]">
              <strong>Perubahan bersifat permanen:</strong>
              <span>
                File foto lama akan diganti untuk seluruh tim sales, link publik
                katalog/detail, dan brosur yang memakai foto tersebut. File lama
                dihapus dari Cloudinary sehingga tidak dapat di-undo kembali
                polos.
              </span>
            </div>
          </div>
          {selectedIncludesAlreadyWatermarked ? (
            <div
              className="rounded-xl border p-2.5 text-[12.5px] flex items-start gap-2"
              style={{
                borderColor: "var(--vk-color-accent)",
                backgroundColor: "var(--vk-color-accent-soft)",
                color: "var(--vk-color-accent-text)",
              }}
            >
              <AlertTriangle size={15} className="shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Sebagian foto yang Anda pilih sudah memiliki lencana{" "}
                <strong>Sudah di-watermark</strong>. Melanjutkan dapat
                menimbulkan watermark ganda.
              </span>
            </div>
          ) : null}
          <div className="vk-modal-actions">
            <button
              type="button"
              className="vk-btn"
              onClick={() => setConfirmOpen(false)}
            >
              Batal
            </button>
            <button
              type="button"
              className="vk-btn vk-btn--primary"
              onClick={() => void runBatchApply()}
            >
              Ya, Terapkan Permanen
            </button>
          </div>
        </div>
      </AccessibleModal>
    </div>
  );
}
