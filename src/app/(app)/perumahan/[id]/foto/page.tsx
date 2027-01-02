"use client";

import { useParams } from "next/navigation";
import { usePageLoading } from "@/components/loading/GlobalLoadingProvider";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import {
  ArrowDown,
  ArrowUp,
  Camera,
  CheckCircle2,
  ImagePlus,
  Stamp,
  Star,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { CameraCaptureModal } from "@/components/media/CameraCaptureModal";
import { RevealCard, RevealSection } from "@/components/motion";
import { ProjectCoverArtwork } from "@/components/perumahan/ProjectCoverArtwork";
import { RetroactiveWatermarkPanel } from "@/components/settings/RetroactiveWatermarkPanel";
import {
  useWatermarkReminder,
  WatermarkReminderModal,
} from "@/components/settings/WatermarkReminderModal";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import { discardDraftUploads } from "@/lib/draft-uploads";
import { compressAndUploadPhoto } from "@/lib/image-upload";
import {
  buildManageableProjectPhotos,
  extractCanonicalPhotoKey,
  type ManageablePhotoItem,
  type UnitMediaItem,
} from "@/lib/unit-assets";
import { OFFLINE_MUTATION_MESSAGE, useOnlineStatus } from "@/lib/use-online-status";
import {
  emitRealtimeDataUpdate,
  useRealtimeSync,
} from "@/lib/use-realtime-sync";

type PhotoItem = ManageablePhotoItem;

interface UnitTargetOption {
  id: string;
  label: string;
}

interface QueueEntry {
  localId: string;
  file: File;
  targetUnitId: string | null;
  targetLabel: string;
  fileName: string;
  originalSizeKb: number;
  status: "compressing" | "uploading" | "done" | "error";
  progressText: string;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function FotoPerumahanPage() {
  const params = useParams<{ id: string }>();
  const projectId = params?.id ?? "";
  const isOnline = useOnlineStatus();
  const watermarkReminder = useWatermarkReminder({
    autoPromptOnOpen: true,
    contextLabel: "Kelola Foto Perumahan",
  });

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const nextOrderRef = useRef(0);
  const localBlobUrlsRef = useRef<Set<string>>(new Set());
  const [cameraOpen, setCameraOpen] = useState(false);

  useEffect(() => {
    const activeUrls = localBlobUrlsRef.current;
    return () => {
      for (const url of activeUrls) {
        URL.revokeObjectURL(url);
      }
      activeUrls.clear();
    };
  }, []);

  const [projectName, setProjectName] = useState("Perumahan");
  const [unitTargets, setUnitTargets] = useState<UnitTargetOption[]>([]);
  const [selectedTarget, setSelectedTarget] = useState("project");
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [queue, setQueue] = useState<QueueEntry[]>([]);

  const [loading, setLoading] = useState(true);
  usePageLoading(loading, "Memuat galeri foto...");
  const [mutating, setMutating] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PhotoItem | null>(null);
  const [retroWatermarkOpen, setRetroWatermarkOpen] = useState(false);
  const [retroWatermarkProcessing, setRetroWatermarkProcessing] =
    useState(false);

  const loadData = useCallback(async (options?: { silent?: boolean }) => {
    const silent = options?.silent ?? false;
    if (!silent) {
      setLoading(true);
      setLoadError(null);
    }

    if (!UUID_RE.test(projectId)) {
      setPhotos([]);
      if (!silent) {
        setLoadError("ID perumahan tidak valid.");
        setLoading(false);
      }
      return;
    }

    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as {
        project?: {
          name?: string;
          units?: Array<{
            id: string;
            blockName: string | null;
            typeName: string;
            photoUrl?: string | null;
            photoFullUrl?: string | null;
            unitPhotos?: UnitMediaItem[];
          }>;
          photos?: Array<{
            id: string;
            url: string;
            thumbnailUrl?: string;
            fullUrl?: string;
            width?: number | null;
            height?: number | null;
            sortOrder?: number;
            isCover?: boolean;
            unitListingId?: string | null;
          }>;
        };
        error?: string;
      };
      if (!res.ok || !data.project) {
        if (!silent) {
          setLoadError(
            data.error ?? "Gagal memuat galeri foto perumahan dari server."
          );
        }
        return;
      }

      const unitList = data.project.units ?? [];
      const mappedTargets = unitList.map((u) => ({
        id: u.id,
        label: u.blockName
          ? `${u.blockName} · Tipe ${u.typeName}`
          : `Tipe ${u.typeName}`,
      }));
      setProjectName(data.project.name ?? "Perumahan");
      setUnitTargets(mappedTargets);

      const unitMap = new Map(mappedTargets.map((u) => [u.id, u.label]));
      const loadedPhotos = buildManageableProjectPhotos(
        data.project.photos ?? [],
        unitList,
        unitMap
      );
      setPhotos(loadedPhotos);
    } catch {
      if (!silent) {
        setLoadError(
          "Koneksi terputus saat memuat galeri foto. Periksa jaringan lalu coba ulang."
        );
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [projectId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadData();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadData]);

  useRealtimeSync(
    () => loadData({ silent: true }),
    { enabled: UUID_RE.test(projectId), intervalMs: 25_000 }
  );

  async function processQueueItem(entry: QueueEntry, nextOrder: number, makeCover: boolean) {
    setQueue((prev) =>
      prev.map((q) =>
        q.localId === entry.localId
          ? {
              ...q,
              status: "compressing",
              progressText: `Menyiapkan kompresi ${entry.fileName} (${entry.originalSizeKb} KB)...`,
            }
          : q
      )
    );

    if (!UUID_RE.test(projectId)) {
      const localUrl = URL.createObjectURL(entry.file);
      localBlobUrlsRef.current.add(localUrl);
      const localItem: PhotoItem = {
        id: `local-photo-${entry.localId}`,
        source: "photo",
        assetId: null,
        url: localUrl,
        thumbnailUrl: localUrl,
        fullUrl: localUrl,
        width: 1200,
        height: 750,
        sortOrder: nextOrder,
        isCover: makeCover,
        unitListingId: entry.targetUnitId,
        targetLabel: entry.targetLabel,
      };
      setPhotos((prev) => [...prev, localItem]);
      setQueue((prev) =>
        prev.map((q) =>
          q.localId === entry.localId
            ? {
                ...q,
                status: "done",
                progressText: `${entry.fileName} selesai dipratinjau.`,
              }
            : q
        )
      );
      return true;
    }

    try {
      const uploaded = await compressAndUploadPhoto({
        file: entry.file,
        folder: `data-properti/${projectId}`,
        assetCategory: "property_photo",
        onProgress: (info) => {
          setQueue((prev) =>
            prev.map((q) =>
              q.localId === entry.localId
                ? {
                    ...q,
                    status:
                      info.stage === "compressing" ||
                      info.stage === "watermarking"
                        ? "compressing"
                        : "uploading",
                    progressText: info.message,
                  }
                : q
            )
          );
        },
      });

      let saved: {
        id: string;
        url: string;
        thumbnailUrl?: string;
        fullUrl?: string;
        width: number | null;
        height: number | null;
        sortOrder: number;
        isCover: boolean;
        unitListingId: string | null;
      };
      try {
        const saveRes = await fetch("/api/photos", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            projectId,
            unitListingId: entry.targetUnitId,
            cloudinaryPublicId: uploaded.cloudinaryPublicId,
            url: uploaded.url,
            width: uploaded.width,
            height: uploaded.height,
            sortOrder: nextOrder,
            isCover: makeCover,
            isWatermarked: Boolean(uploaded.watermarked),
          }),
        });

        const saveJson = (await saveRes.json()) as {
          photo?: {
            id: string;
            url: string;
            thumbnailUrl?: string;
            fullUrl?: string;
            width: number | null;
            height: number | null;
            sortOrder: number;
            isCover: boolean;
            unitListingId: string | null;
          };
          error?: string;
        };

        if (!saveRes.ok || !saveJson.photo) {
          throw new Error(
            saveJson.error ?? "Gagal menyimpan metadata foto ke database."
          );
        }

        saved = saveJson.photo;
        emitRealtimeDataUpdate();
      } catch (saveErr) {
        void discardDraftUploads([uploaded.cloudinaryPublicId]);
        throw saveErr;
      }
      const savedCanonicalKey = extractCanonicalPhotoKey(
        saved.fullUrl ?? saved.url
      );
      setPhotos((prev) => {
        if (
          savedCanonicalKey &&
          prev.some(
            (existing) =>
              extractCanonicalPhotoKey(existing.fullUrl || existing.url) ===
              savedCanonicalKey
          )
        ) {
          return prev;
        }
        return [
          ...prev,
          {
            id: saved.id,
            source: "photo",
            assetId: null,
            url: saved.thumbnailUrl ?? saved.url,
            thumbnailUrl: saved.thumbnailUrl ?? saved.url,
            fullUrl: saved.fullUrl ?? saved.url,
            width: saved.width,
            height: saved.height,
            sortOrder: saved.sortOrder,
            isCover: saved.isCover,
            unitListingId: saved.unitListingId,
            targetLabel: entry.targetLabel,
          },
        ];
      });

      setQueue((prev) =>
        prev.map((q) =>
          q.localId === entry.localId
            ? {
                ...q,
                status: "done",
                progressText: `${entry.fileName} (${uploaded.originalSizeKb} KB -> ${uploaded.compressedSizeKb} KB) tersimpan.`,
              }
            : q
        )
      );
      return true;
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Upload terputus. Periksa koneksi lalu tekan Coba Ulang.";
      setQueue((prev) =>
        prev.map((q) =>
          q.localId === entry.localId
            ? { ...q, status: "error", progressText: msg }
            : q
        )
      );
      setStatusError(msg);
      return false;
    }
  }

  async function runEnqueueFiles(files: File[]) {
    if (files.length === 0) return;

    setStatusError(null);
    setSuccessMsg(null);

    if (!isOnline) {
      setStatusError(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    const invalidFile = files.find((f) => !f.type.startsWith("image/"));
    if (invalidFile) {
      setStatusError(
        `File "${invalidFile.name}" bukan gambar. Pilih foto berformat JPG, PNG, atau WebP.`
      );
      return;
    }

    const seenSignatures = new Set<string>();
    const uniqueFiles: File[] = [];
    let skippedDuplicateCount = 0;
    for (const file of files) {
      const sig = `${file.name}:${file.size}:${file.lastModified}`;
      if (seenSignatures.has(sig)) {
        skippedDuplicateCount += 1;
        continue;
      }
      seenSignatures.add(sig);
      uniqueFiles.push(file);
    }

    const targetUnitId = selectedTarget === "project" ? null : selectedTarget;
    const targetLabel =
      selectedTarget === "project"
        ? "Perumahan (Umum)"
        : (unitTargets.find((t) => t.id === selectedTarget)?.label ??
          "Unit Perumahan");

    const newQueueItems: QueueEntry[] = uniqueFiles.map((file, idx) => ({
      localId: `q-${Date.now()}-${idx}`,
      file,
      targetUnitId,
      targetLabel,
      fileName: file.name,
      originalSizeKb: Math.max(1, Math.round(file.size / 1024)),
      status: "compressing",
      progressText: `Menunggu kompresi ${file.name}...`,
    }));

    setQueue((prev) => [
      ...prev.filter((item) => item.status === "error"),
      ...newQueueItems,
    ]);

    let successCount = 0;
    const baseOrder = Math.max(
      nextOrderRef.current,
      photos.filter((p) => p.source === "photo").length
    );
    nextOrderRef.current = baseOrder + newQueueItems.length;
    for (let i = 0; i < newQueueItems.length; i++) {
      const ok = await processQueueItem(
        newQueueItems[i],
        baseOrder + i,
        baseOrder === 0 && i === 0
      );
      if (ok) successCount += 1;
    }

    if (successCount > 0) {
      setSuccessMsg(
        skippedDuplicateCount > 0
          ? `${successCount} foto terkompres tersimpan (${skippedDuplicateCount} foto duplikat dilewati otomatis).`
          : `${successCount} foto terkompres tersimpan. Thumbnail 600 px siap dipakai katalog dan agent AI.`
      );
    } else if (skippedDuplicateCount > 0) {
      setSuccessMsg(
        `${skippedDuplicateCount} foto duplikat dilewati otomatis.`
      );
    }
  }

  async function enqueueFiles(files: File[]) {
    if (files.length === 0) return;
    await watermarkReminder.guardPhotoUpload(() => runEnqueueFiles(files));
  }

  async function handleSelectFiles(event: ChangeEvent<HTMLInputElement>) {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    event.target.value = "";
    await enqueueFiles(files);
  }

  async function handleRetryQueueItem(entry: QueueEntry) {
    setStatusError(null);
    setSuccessMsg(null);
    const ok = await processQueueItem(
      entry,
      photos.length,
      photos.length === 0
    );
    if (ok) {
      setSuccessMsg(`Foto ${entry.fileName} berhasil diunggah ulang.`);
    }
  }

  async function promoteUnitAssetPhoto(
    item: PhotoItem,
    sortOrder: number,
    isCover?: boolean
  ): Promise<PhotoItem | null> {
    if (!UUID_RE.test(projectId) || !item.assetId || !UUID_RE.test(item.assetId)) {
      return null;
    }
    const res = await fetch(
      `/api/projects/${projectId}/unit-assets/${item.assetId}/promote`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sortOrder,
          ...(isCover !== undefined ? { isCover } : {}),
        }),
      }
    );
    const json = (await res.json()) as {
      photo?: {
        id: string;
        url: string;
        thumbnailUrl?: string;
        fullUrl?: string;
        width: number | null;
        height: number | null;
        sortOrder: number;
        isCover: boolean;
        unitListingId: string | null;
      };
    };
    if (!res.ok || !json.photo) {
      return null;
    }
    const saved = json.photo;
    return {
      ...item,
      id: saved.id,
      source: "photo",
      assetId: item.assetId,
      url: saved.thumbnailUrl ?? saved.url,
      thumbnailUrl: saved.thumbnailUrl ?? saved.url,
      fullUrl: saved.fullUrl ?? saved.url,
      width: saved.width,
      height: saved.height,
      sortOrder: saved.sortOrder,
      isCover: saved.isCover,
      unitListingId: saved.unitListingId,
    };
  }

  async function handleSetCover(photoId: string) {
    if (mutating) return;
    setStatusError(null);
    setSuccessMsg(null);
    if (!isOnline) {
      setStatusError(OFFLINE_MUTATION_MESSAGE);
      return;
    }
    const targetIndex = photos.findIndex((p) => p.id === photoId);
    if (targetIndex < 0) return;
    const target = photos[targetIndex];

    setMutating(true);
    try {
      if (target.source === "unit_asset") {
        const promoted = await promoteUnitAssetPhoto(target, targetIndex, true);
        if (!promoted) {
          setStatusError("Gagal menjadikan foto unit sebagai sampul. Periksa koneksi lalu coba lagi.");
          return;
        }
        setPhotos((prev) =>
          prev.map((p, idx) => {
            if (idx === targetIndex) return promoted;
            if (!p.unitListingId) return { ...p, isCover: false };
            return p;
          })
        );
        setSuccessMsg(`Foto urutan #${targetIndex + 1} dijadikan sampul.`);
        emitRealtimeDataUpdate();
        return;
      }

      if (UUID_RE.test(projectId) && UUID_RE.test(photoId)) {
        const res = await fetch(`/api/photos/${photoId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isCover: true }),
        });
        if (!res.ok) {
          setStatusError("Gagal menjadikan foto sampul. Periksa koneksi lalu coba lagi.");
          return;
        }
      }

      setPhotos((prev) =>
        prev.map((p) => {
          const sameScope = p.unitListingId === target.unitListingId;
          if (!sameScope) return p;
          return { ...p, isCover: p.id === photoId };
        })
      );
      emitRealtimeDataUpdate();
      setSuccessMsg(`Foto urutan #${targetIndex + 1} dijadikan sampul.`);
    } catch {
      setStatusError("Koneksi terputus saat menyimpan perubahan foto. Silakan coba lagi.");
    } finally {
      setMutating(false);
    }
  }

  async function handleMovePhoto(index: number, direction: -1 | 1) {
    if (mutating) return;
    const targetIndex = index + direction;
    if (index < 0 || targetIndex < 0 || targetIndex >= photos.length) {
      return;
    }
    setStatusError(null);
    if (!isOnline) {
      setStatusError(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    const next = [...photos];
    let current = next[index];
    let swapped = next[targetIndex];

    setMutating(true);
    try {
      if (UUID_RE.test(projectId)) {
        const updateItemOrder = async (item: PhotoItem, newOrder: number): Promise<PhotoItem | null> => {
          if (item.source === "unit_asset") {
            return promoteUnitAssetPhoto(item, newOrder);
          }
          if (UUID_RE.test(item.id)) {
            const res = await fetch(`/api/photos/${item.id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ sortOrder: newOrder }),
            });
            if (!res.ok) return null;
          }
          return { ...item, sortOrder: newOrder };
        };

        const [updatedCurrent, updatedSwapped] = await Promise.all([
          updateItemOrder(current, targetIndex),
          updateItemOrder(swapped, index),
        ]);
        if (!updatedCurrent || !updatedSwapped) {
          setStatusError("Gagal menyimpan urutan foto baru ke server.");
          return;
        }
        current = updatedCurrent;
        swapped = updatedSwapped;
      } else {
        current = { ...current, sortOrder: targetIndex };
        swapped = { ...swapped, sortOrder: index };
      }

      next[index] = swapped;
      next[targetIndex] = current;

      setPhotos(next);
      emitRealtimeDataUpdate();
      setSuccessMsg("Urutan foto berhasil diperbarui.");
    } catch {
      setStatusError("Koneksi terputus saat menyimpan perubahan foto. Silakan coba lagi.");
    } finally {
      setMutating(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || mutating) return;
    setStatusError(null);
    if (!isOnline) {
      setStatusError(OFFLINE_MUTATION_MESSAGE);
      setDeleteTarget(null);
      return;
    }

    setMutating(true);
    try {
      if (deleteTarget.source === "unit_asset") {
        if (UUID_RE.test(projectId) && deleteTarget.assetId && UUID_RE.test(deleteTarget.assetId)) {
          const res = await fetch(
            `/api/projects/${projectId}/unit-assets/${deleteTarget.assetId}`,
            { method: "DELETE" }
          );
          if (!res.ok) {
            setStatusError("Gagal menghapus foto unit dari server.");
            setDeleteTarget(null);
            return;
          }
        }
      } else if (UUID_RE.test(projectId) && UUID_RE.test(deleteTarget.id)) {
        const res = await fetch(`/api/photos/${deleteTarget.id}`, {
          method: "DELETE",
        });
        if (!res.ok) {
          setStatusError("Gagal menghapus foto dari server.");
          setDeleteTarget(null);
          return;
        }
      }

      setPhotos((prev) =>
        prev
          .filter((item) => item.id !== deleteTarget.id)
          .map((item, idx) => ({ ...item, sortOrder: idx }))
      );
      emitRealtimeDataUpdate();
      setSuccessMsg("Foto berhasil dihapus dari galeri.");
      setDeleteTarget(null);
    } catch {
      setStatusError("Koneksi terputus saat menghapus foto. Silakan coba lagi.");
    } finally {
      setMutating(false);
    }
  }

  const isUploadingQueue = queue.some(
    (q) => q.status === "compressing" || q.status === "uploading"
  );

  return (
    <AppShell
      title="Foto Properti"
      subtitle={`${projectName} · Kompresi otomatis di browser dan upload aman Cloudinary`}
      backHref={`/perumahan/${projectId}`}
      backLabel="Kembali ke Detail Properti"
      actions={
        <button
          type="button"
          onClick={() => setRetroWatermarkOpen(true)}
          className="vk-btn"
        >
          <Stamp size={15} aria-hidden="true" />
          <span>Watermark Foto Lama</span>
        </button>
      }
    >
      <div className="bento-grid">
        <RevealSection className="bento-span-7">
          <RevealCard className="bento-tile">
            <h2 className="bento-tile-title">Unggah Foto Baru</h2>
            <p className="bento-muted">
              Ambil langsung dari kamera perangkat atau pilih dari galeri.
              Browser mengoptimalkan gambar hingga kualitas HD 2560 px sebelum
              diunggah.
            </p>

            <div className="bento-field">
              <label className="bento-label" htmlFor="f-target">
                Penempatan Foto
              </label>
              <select
                className="bento-select"
                id="f-target"
                name="target"
                value={selectedTarget}
                onChange={(e) => setSelectedTarget(e.target.value)}
              >
                <option value="project">Properti (Umum)</option>
                {unitTargets.map((target) => (
                  <option key={target.id} value={target.id}>
                    {target.label}
                  </option>
                ))}
              </select>
            </div>

            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleSelectFiles}
              style={{ position: "absolute", opacity: 0, width: 1, height: 1 }}
              aria-hidden="true"
              tabIndex={-1}
            />
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleSelectFiles}
              style={{ position: "absolute", opacity: 0, width: 1, height: 1 }}
              aria-hidden="true"
              tabIndex={-1}
            />

            <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
              <button
                type="button"
                className="vk-btn vk-btn--primary vk-btn--lg w-full justify-center sm:w-auto"
                onClick={() => setCameraOpen(true)}
              >
                <Camera aria-hidden="true" />
                <span>Ambil dari Kamera</span>
              </button>
              <button
                type="button"
                className="vk-btn vk-btn--lg w-full justify-center sm:w-auto"
                onClick={() => galleryInputRef.current?.click()}
              >
                <ImagePlus aria-hidden="true" />
                <span>Pilih dari Galeri</span>
              </button>
            </div>

            {queue.length > 0 ? (
              <div
                style={{ display: "flex", flexDirection: "column", gap: 6 }}
                aria-live="polite"
              >
                {queue.map((entry) => (
                  <div
                    key={entry.localId}
                    className={`bento-banner ${
                      entry.status === "error"
                        ? "bento-banner--err"
                        : entry.status === "done"
                          ? "bento-banner--ok"
                          : "bento-banner--info"
                    }`}
                    style={{
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <span>{entry.progressText}</span>
                    {entry.status === "error" ? (
                      <button
                        type="button"
                        onClick={() => void handleRetryQueueItem(entry)}
                        className="vk-btn"
                        style={{ minHeight: 36, padding: "0 12px" }}
                      >
                        Coba Ulang
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}

            {loading || isUploadingQueue ? (
              <div
                className="bento-banner bento-banner--info"
                data-state="loading"
                role="status"
              >
                <span>
                  {isUploadingQueue
                    ? "Mengompres gambar lalu menyiapkan unggahan..."
                    : "Memuat daftar foto perumahan..."}
                </span>
              </div>
            ) : null}

            {successMsg ? (
              <div
                className="bento-banner bento-banner--ok"
                data-state="success"
                role="status"
              >
                <CheckCircle2 aria-hidden="true" style={{ flexShrink: 0 }} />
                <span>{successMsg}</span>
              </div>
            ) : null}

            {loadError || statusError ? (
              <div
                className="bento-banner bento-banner--err"
                data-state="error"
                role="alert"
              >
                <span>{statusError ?? loadError}</span>
              </div>
            ) : null}
          </RevealCard>
        </RevealSection>

        <RevealSection className="bento-span-5">
          <RevealCard className="bento-tile bento-tile--ink">
            <span className="bento-badge bento-badge--ink">
              Optimasi Foto Chat AI
            </span>
            <h2 className="bento-tile-title" style={{ color: "#FFFFFF" }}>
              2 Ukuran Otomatis per Foto
            </h2>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div
                style={{
                  padding: 12,
                  borderRadius: 14,
                  background: "rgba(255,255,255,0.12)",
                }}
              >
                <div style={{ fontSize: 12, color: "var(--vk-ink-muted)" }}>
                  Thumbnail Chat (Default MCP)
                </div>
                <div
                  style={{ fontSize: 14, fontWeight: 700, color: "#FFFFFF" }}
                >
                  Lebar 600 px · q_auto, f_auto (~150 KB)
                </div>
              </div>
              <div
                style={{
                  padding: 12,
                  borderRadius: 14,
                  background: "rgba(255,255,255,0.12)",
                }}
              >
                <div style={{ fontSize: 12, color: "var(--vk-ink-muted)" }}>
                  Ukuran Penuh (Brosur / Detail)
                </div>
                <div
                  style={{ fontSize: 14, fontWeight: 700, color: "#FFFFFF" }}
                >
                  Resolusi HD hingga 2048 px · q_auto:best, f_auto
                </div>
              </div>
            </div>
          </RevealCard>
        </RevealSection>

        {!loading && !loadError && photos.length === 0 ? (
          <div className="bento-span-12">
            <div className="bento-tile bento-tile--soft" data-state="empty">
              <h2 className="bento-tile-title">Belum Ada Foto Properti</h2>
              <p className="bento-muted">
                Unggah foto tampak depan, ruang tamu, atau denah agar agent AI
                bisa mengirim gambar rumah ke calon pembeli di WhatsApp.
              </p>
              <div>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="vk-btn vk-btn--primary"
                >
                  <ImagePlus aria-hidden="true" />
                  <span>Unggah Foto Pertama</span>
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {!loading &&
          !loadError &&
          photos.map((photo, index) => (
            <RevealSection key={photo.id} className="bento-span-4 h-full">
              <RevealCard staggerIndex={index} className="bento-tile bento-tile--flush vk-card h-full flex flex-col">
                <div
                  className="bento-media"
                  style={{ aspectRatio: "16 / 10" }}
                >
                  {photo.url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={photo.url}
                      alt={`Foto urutan ${index + 1} ${photo.targetLabel}`}
                      width={640}
                      height={400}
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                        display: "block",
                      }}
                    />
                  ) : (
                    <ProjectCoverArtwork
                      housingType="subsidi"
                      status="active"
                      name={photo.targetLabel}
                    />
                  )}
                </div>

                <div className="bento-pad flex flex-1 flex-col gap-3">
                  <div className="bento-tile-head">
                    <div className="min-w-0 flex-1">
                      <strong
                        className="block truncate"
                        title={`Urutan #${index + 1} · ${photo.targetLabel}`}
                      >
                        Urutan #{index + 1} · {photo.targetLabel}
                      </strong>
                      <p className="bento-muted truncate">
                        {photo.source === "unit_asset"
                          ? "Sinkron dari galeri unit"
                          : `${photo.width ?? 1200}x${photo.height ?? 750} px`}
                      </p>
                    </div>
                    {photo.isCover ? (
                      <span className="bento-badge bento-badge--subsidi shrink-0">
                        <Star aria-hidden="true" size={12} />
                        <span>Sampul</span>
                      </span>
                    ) : photo.source === "unit_asset" ? (
                      <span className="bento-badge bento-badge--komersil shrink-0">
                        <span>Foto Unit</span>
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-auto grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                    <button
                      type="button"
                      className="vk-btn order-1 w-full justify-center sm:order-none sm:w-auto"
                      disabled={photo.isCover}
                      onClick={() => handleSetCover(photo.id)}
                    >
                      {photo.isCover ? "Sudah Sampul" : "Jadikan Sampul"}
                    </button>
                    <button
                      type="button"
                      className="vk-btn order-2 w-full justify-center sm:order-none sm:w-auto"
                      disabled={index === 0}
                      aria-label={`Naikkan urutan foto ${index + 1}`}
                      onClick={() => handleMovePhoto(index, -1)}
                    >
                      <ArrowUp aria-hidden="true" />
                      <span>Naik</span>
                    </button>
                    <button
                      type="button"
                      className="vk-btn order-4 w-full justify-center sm:order-none sm:w-auto"
                      disabled={index === photos.length - 1}
                      aria-label={`Turunkan urutan foto ${index + 1}`}
                      onClick={() => handleMovePhoto(index, 1)}
                    >
                      <ArrowDown aria-hidden="true" />
                      <span>Turun</span>
                    </button>
                    <button
                      type="button"
                      className="vk-btn vk-btn--ghost order-3 w-full justify-center sm:order-none sm:w-auto"
                      style={{ color: "var(--vk-color-danger-text)" }}
                      onClick={() => setDeleteTarget(photo)}
                    >
                      <Trash2 aria-hidden="true" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>
              </RevealCard>
            </RevealSection>
          ))}
      </div>

      <AccessibleModal
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!mutating) setDeleteTarget(null);
        }}
        title="Hapus Foto Ini?"
      >
        <p className="bento-muted">
          Foto{" "}
          <strong>
            Urutan #{(deleteTarget?.sortOrder ?? 0) + 1} ·{" "}
            {deleteTarget?.targetLabel ?? ""}
          </strong>{" "}
          {deleteTarget?.source === "unit_asset"
            ? "adalah foto unit yang juga terpasang pada unit terkait. Menghapusnya akan melepaskan foto ini dari semua unit yang memakainya."
            : "akan dihapus dari katalog perumahan dan tidak lagi dikirim lewat jalur MCP."}
        </p>
        <div className="vk-modal-actions">
          <button
            type="button"
            className="vk-btn"
            disabled={mutating}
            onClick={() => setDeleteTarget(null)}
          >
            Batal
          </button>
          <button
            type="button"
            className="vk-btn vk-btn--danger"
            disabled={mutating}
            onClick={handleConfirmDelete}
          >
            {mutating ? "Menghapus..." : "Hapus Foto"}
          </button>
        </div>
      </AccessibleModal>

      <CameraCaptureModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(file) => {
          void enqueueFiles([file]);
        }}
        onFallbackFilePicker={() => {
          setCameraOpen(false);
          cameraInputRef.current?.click();
        }}
        title="Ambil Foto Galeri"
      />

      <AccessibleModal
        open={retroWatermarkOpen}
        onClose={() => {
          if (!retroWatermarkProcessing) {
            setRetroWatermarkOpen(false);
          }
        }}
        title="Watermark Foto Lama"
        maxWidth="780px"
        closeOnBackdropClick={false}
      >
        <RetroactiveWatermarkPanel
          projectId={projectId}
          projectName={projectName}
          onProcessingChange={setRetroWatermarkProcessing}
          onCompleted={() => {
            void loadData({ silent: true });
          }}
        />
      </AccessibleModal>

      <WatermarkReminderModal {...watermarkReminder.modalProps} />
    </AppShell>
  );
}
