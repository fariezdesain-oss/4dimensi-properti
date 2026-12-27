"use client";

import { Check, Download, Loader2, Share2 } from "lucide-react";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import type { ProjectImageCategory } from "@/lib/project-image-bundle";

export interface ReadyDownloadImage {
  id: string;
  category: ProjectImageCategory;
  filename: string;
  blob: Blob;
  file: File;
  previewUrl: string;
  sizeBytes: number;
}

interface ProjectImageDownloadModalProps {
  open: boolean;
  onClose: () => void;
  projectName: string;
  files: ReadyDownloadImage[];
  savedFileIds: Set<string>;
  skippedDuplicates: number;
  failedCount: number;
  canShareAll: boolean;
  savingBatch: boolean;
  saveProgress: { current: number; total: number } | null;
  feedback: string | null;
  error: string | null;
  onShareNativeAll: () => void;
  onSaveAllSequential: () => void;
  onSaveSingle: (item: ReadyDownloadImage) => void;
}

const CATEGORY_LABELS: Record<ProjectImageCategory, string> = {
  siteplan: "Siteplan",
  project_photo: "Foto Perumahan",
  unit_photo: "Foto Unit",
  floor_plan: "Denah",
};

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function ProjectImageDownloadModal({
  open,
  onClose,
  projectName,
  files,
  savedFileIds,
  skippedDuplicates,
  failedCount,
  canShareAll,
  savingBatch,
  saveProgress,
  feedback,
  error,
  onShareNativeAll,
  onSaveAllSequential,
  onSaveSingle,
}: ProjectImageDownloadModalProps) {
  return (
    <AccessibleModal
      open={open}
      onClose={() => !savingBatch && onClose()}
      title="Simpan Gambar Perumahan"
      maxWidth="540px"
      compactMobile
      footer={
        <button
          type="button"
          disabled={savingBatch}
          onClick={onClose}
          className="vk-btn !min-h-[38px]"
        >
          Tutup
        </button>
      }
    >
      <div className="flex flex-col gap-3 min-w-0">
        <div className="rounded-xl border border-[var(--vk-color-border)] bg-[var(--vk-color-surface)] p-3 text-[13px]">
          <p className="font-semibold text-[var(--vk-color-text)]">
            {files.length} gambar unik siap disimpan · {projectName}
          </p>
          <p className="mt-1 text-[12px] text-[var(--vk-color-muted)]">
            Termasuk foto perumahan, unit, siteplan & denah (format standar
            JPG/PNG/WebP yang kompatibel dengan galeri HP & Windows).
            {skippedDuplicates > 0
              ? ` ${skippedDuplicates} gambar duplikat otomatis dilewati.`
              : ""}
            {failedCount > 0 ? ` ${failedCount} gambar gagal diambil.` : ""}
          </p>
        </div>

        <div className="flex flex-col gap-2">
          {canShareAll ? (
            <button
              type="button"
              onClick={onShareNativeAll}
              disabled={savingBatch || files.length === 0}
              className="vk-btn vk-btn--primary w-full justify-center"
            >
              <Share2 size={16} aria-hidden="true" />
              <span>Simpan / Bagikan Semua ({files.length} Gambar)</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={onSaveAllSequential}
            disabled={savingBatch || files.length === 0}
            className={`vk-btn w-full justify-center ${
              canShareAll ? "" : "vk-btn--primary"
            }`}
          >
            {savingBatch ? (
              <Loader2 size={16} className="animate-spin" aria-hidden="true" />
            ) : (
              <Download size={16} aria-hidden="true" />
            )}
            <span>
              {savingBatch
                ? saveProgress
                  ? `Menyimpan ${saveProgress.current}/${saveProgress.total}...`
                  : "Menyimpan..."
                : "Unduh Semua ke Folder Unduhan"}
            </span>
          </button>

          {canShareAll ? (
            <p className="text-[11.5px] leading-snug text-[var(--vk-color-muted)]">
              Di HP / PWA, tombol <strong>Simpan / Bagikan Semua</strong> paling
              stabil untuk menyimpan seluruh gambar sekaligus ke Galeri atau
              File tanpa ada yang terlewat.
            </p>
          ) : null}
        </div>

        {feedback ? (
          <div className="bento-banner bento-banner--ok !text-[12.5px]" role="status">
            <span>{feedback}</span>
          </div>
        ) : null}

        {error ? (
          <div className="bento-banner bento-banner--warn !text-[12.5px]" role="alert">
            <span>{error}</span>
          </div>
        ) : null}

        <div className="flex max-h-[45vh] flex-col gap-2 overflow-y-auto pr-0.5">
          {files.map((item) => {
            const isSaved = savedFileIds.has(item.id);
            return (
              <div
                key={item.id}
                className="flex min-w-0 items-center gap-2.5 rounded-xl border border-[var(--vk-color-border)] bg-[var(--vk-color-bg)] p-2"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.previewUrl}
                  alt={item.filename}
                  className="h-11 w-11 shrink-0 rounded-lg border border-[var(--vk-color-border)] object-cover bg-[var(--vk-color-surface)]"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex rounded-md bg-[var(--vk-color-surface-alt)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--vk-color-text)]">
                      {CATEGORY_LABELS[item.category]}
                    </span>
                    <span className="text-[11px] text-[var(--vk-color-muted)]">
                      {formatFileSize(item.sizeBytes)}
                    </span>
                  </div>
                  <p
                    className="mt-0.5 truncate text-[12px] font-medium text-[var(--vk-color-text)]"
                    title={item.filename}
                  >
                    {item.filename}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSaveSingle(item)}
                  className={`vk-btn shrink-0 !min-h-[34px] !px-2.5 !text-[12px] ${
                    isSaved ? "vk-btn--ghost" : ""
                  }`}
                >
                  {isSaved ? (
                    <Check size={14} aria-hidden="true" />
                  ) : (
                    <Download size={14} aria-hidden="true" />
                  )}
                  <span>{isSaved ? "Tersimpan" : "Unduh"}</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </AccessibleModal>
  );
}
