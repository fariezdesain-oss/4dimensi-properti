"use client";

import { useState } from "react";
import { Check, LayoutTemplate } from "lucide-react";
import { PublicLayoutWireframe } from "@/components/public-project/PublicLayoutWireframe";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import {
  PUBLIC_PROJECT_LAYOUTS,
  type PublicProjectLayoutId,
} from "@/lib/public-project-layouts";

interface PublicLayoutPickerModalProps {
  open: boolean;
  onClose: () => void;
  projectName: string;
  projectArea?: string;
  accountName?: string | null;
  hasSavedForProject?: boolean;
  initialLayoutId: PublicProjectLayoutId;
  savedLayoutId?: PublicProjectLayoutId | null;
  loadingDraft?: boolean;
  submitting?: boolean;
  errorMsg?: string | null;
  confirmLabelPrefix?: string;
  onConfirm: (layoutId: PublicProjectLayoutId) => void;
}

export function PublicLayoutPickerModal({
  open,
  onClose,
  projectName,
  projectArea,
  accountName,
  hasSavedForProject = false,
  initialLayoutId,
  savedLayoutId,
  loadingDraft = false,
  submitting = false,
  errorMsg = null,
  confirmLabelPrefix = "Buka Detail",
  onConfirm,
}: PublicLayoutPickerModalProps) {
  const [draftChoice, setDraftChoice] = useState<PublicProjectLayoutId | null>(
    null
  );

  const selectedLayout = draftChoice ?? initialLayoutId;
  const selectedMeta =
    PUBLIC_PROJECT_LAYOUTS.find((item) => item.id === selectedLayout) ??
    PUBLIC_PROJECT_LAYOUTS[0];

  function handleModalClose() {
    if (submitting) return;
    setDraftChoice(null);
    onClose();
  }

  function handleConfirmClick() {
    if (submitting) return;
    const chosen = selectedLayout;
    setDraftChoice(null);
    onConfirm(chosen);
  }

  const confirmText =
    confirmLabelPrefix === "Buka Detail"
      ? `Buka Detail (Gaya ${selectedMeta.code})`
      : `${confirmLabelPrefix} Gaya ${selectedMeta.code}`;

  return (
    <AccessibleModal
      open={open}
      onClose={handleModalClose}
      title={`Pilih Gaya Tampilan: ${projectName}`}
      maxWidth="680px"
      footer={
        <>
          <button
            type="button"
            disabled={submitting}
            onClick={handleModalClose}
            className="vk-btn vk-btn--lg"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={handleConfirmClick}
            className="dp-pub-btn dp-pub-btn--primary dp-pub-btn--sm sm:!min-h-[40px] sm:!px-4 sm:!text-[13.5px]"
          >
            <LayoutTemplate aria-hidden="true" />
            <span>{submitting ? "Menyimpan..." : confirmText}</span>
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="bento-muted !text-[12.5px]" style={{ margin: 0 }}>
            {projectArea ? `${projectArea} · ` : ""}
            {accountName?.trim()
              ? `Khusus akun ${accountName.trim()} · tidak memengaruhi akun lain.`
              : "Khusus akun Anda · tidak memengaruhi akun lain."}
          </p>
          {loadingDraft ? (
            <span className="bento-hint !text-[11.5px]" style={{ margin: 0 }}>
              Memuat gaya akun...
            </span>
          ) : null}
        </div>

        <div
          className="grid grid-cols-2 sm:grid-cols-3 gap-2"
          role="radiogroup"
          aria-label="Pilihan 6 gaya tampilan detail perumahan"
        >
          {PUBLIC_PROJECT_LAYOUTS.map((layout) => {
            const isSelected = selectedLayout === layout.id;
            const isSaved = savedLayoutId === layout.id;

            return (
              <button
                key={layout.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                disabled={submitting}
                onClick={() => setDraftChoice(layout.id)}
                className={`text-left rounded-xl p-2 border transition-all cursor-pointer flex flex-col gap-1.5 ${
                  isSelected
                    ? "border-[#134E3A] bg-[#134E3A]/[0.06] ring-1 ring-[#134E3A] dark:border-[#6EE7B7] dark:bg-emerald-950/40 dark:ring-[#6EE7B7]"
                    : "border-[#E6E3DC] bg-white hover:border-[#C9C0B2] dark:border-white/12 dark:bg-[#1A1815] dark:hover:border-white/30"
                }`}
              >
                <div className="w-full max-h-[64px] overflow-hidden rounded-md [&>svg]:max-h-[64px] [&>svg]:w-full">
                  <PublicLayoutWireframe layoutId={layout.id} />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="bento-badge !min-h-[18px] !px-1.5 !py-0 !text-[10px]">
                    Gaya {layout.code}
                  </span>
                  {isSelected ? (
                    <span className="inline-flex items-center gap-0.5 text-[10.5px] font-semibold text-[#134E3A] dark:text-[#6EE7B7]">
                      <Check size={11} aria-hidden="true" />
                      <span>Dipilih</span>
                    </span>
                  ) : isSaved ? (
                    <span className="text-[10px] font-semibold text-[#575049] dark:text-[#B5AEA3]">
                      {hasSavedForProject ? "Tersimpan" : "Bawaan Akun"}
                    </span>
                  ) : null}
                </div>

                <div>
                  <p className="font-semibold text-[12px] leading-tight truncate text-[#171412] dark:text-[#F5F2EC]">
                    {layout.name}
                  </p>
                  <p
                    className="bento-hint !text-[10.5px] !leading-snug line-clamp-1 mt-0.5"
                    style={{ margin: 0 }}
                  >
                    {layout.tagline}
                  </p>
                </div>
              </button>
            );
          })}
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
