"use client";

import { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { createPortal } from "react-dom";
import type { UnitAssetKind, UnitMediaItem } from "@/lib/unit-assets";

export interface UnitMediaLightboxProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  unitPhotos: UnitMediaItem[];
  floorPlans: UnitMediaItem[];
  initialTab?: UnitAssetKind;
  initialIndex?: number;
}

function UnitMediaLightboxInner({
  onClose,
  title,
  subtitle,
  unitPhotos,
  floorPlans,
  initialTab = "unit_photo",
  initialIndex = 0,
}: UnitMediaLightboxProps) {
  const defaultTab: UnitAssetKind =
    initialTab === "floor_plan" && floorPlans.length > 0
      ? "floor_plan"
      : unitPhotos.length > 0
        ? "unit_photo"
        : "floor_plan";

  const [activeTab, setActiveTab] = useState<UnitAssetKind>(defaultTab);
  const [index, setIndex] = useState(initialIndex);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.dispatchEvent(new CustomEvent("vk:modal-lock", { detail: true }));

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.dispatchEvent(
        new CustomEvent("vk:modal-lock", { detail: false })
      );
      window.removeEventListener("keydown", handleKey);
    };
  }, [onClose]);

  const items = activeTab === "floor_plan" ? floorPlans : unitPhotos;
  const safeIndex = items.length > 0 ? index % items.length : 0;
  const current = items[safeIndex] ?? null;

  function switchTab(next: UnitAssetKind) {
    setActiveTab(next);
    setIndex(0);
    setZoom(1);
  }

  function step(delta: number) {
    if (items.length <= 1) return;
    setIndex((prev) => (prev + delta + items.length) % items.length);
    setZoom(1);
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex flex-col bg-[#0F1110]/94 text-[#F5F2EC]"
      role="dialog"
      aria-modal="true"
      aria-label={`Galeri ${title}`}
    >
      <header className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-white/12 bg-black/35">
        <div className="min-w-0">
          <h2 className="font-serif text-[16px] sm:text-[18px] font-bold truncate">
            {title}
          </h2>
          {subtitle ? (
            <p className="text-[12px] text-[#B5AEA3] truncate">{subtitle}</p>
          ) : null}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {unitPhotos.length > 0 && floorPlans.length > 0 ? (
            <div
              className="inline-flex rounded-lg border border-white/15 bg-white/5 p-0.5"
              role="tablist"
              aria-label="Pilih foto atau denah"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "unit_photo"}
                onClick={() => switchTab("unit_photo")}
                className={`px-2.5 py-1 rounded-md text-[12px] font-semibold cursor-pointer transition-colors ${
                  activeTab === "unit_photo"
                    ? "bg-[#134E3A] text-white"
                    : "text-[#D7D2C8] hover:text-white"
                }`}
              >
                Foto ({unitPhotos.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "floor_plan"}
                onClick={() => switchTab("floor_plan")}
                className={`px-2.5 py-1 rounded-md text-[12px] font-semibold cursor-pointer transition-colors ${
                  activeTab === "floor_plan"
                    ? "bg-[#134E3A] text-white"
                    : "text-[#D7D2C8] hover:text-white"
                }`}
              >
                Denah ({floorPlans.length})
              </button>
            </div>
          ) : null}

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
            aria-label="Tutup galeri unit"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="relative flex-1 min-h-0 overflow-auto flex items-center justify-center p-4">
        {current ? (
          <div className="flex flex-col items-center justify-center max-w-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={current.fullUrl}
              alt={
                current.label ??
                `${activeTab === "floor_plan" ? "Denah" : "Foto"} ${title}`
              }
              className="max-h-[68vh] w-auto rounded-lg object-contain transition-transform duration-150 select-none bg-white/5"
              style={{
                transform: `scale(${zoom})`,
                transformOrigin: "center center",
              }}
            />
            <p className="mt-2.5 text-[12.5px] text-[#D7D2C8]">
              {activeTab === "floor_plan" ? "Denah" : "Foto Unit"}{" "}
              {safeIndex + 1} / {items.length}
              {current.label ? ` · ${current.label}` : ""}
            </p>
          </div>
        ) : (
          <p className="text-[13.5px] text-[#B5AEA3]">
            Belum ada gambar pada kategori ini.
          </p>
        )}

        {items.length > 1 ? (
          <>
            <button
              type="button"
              onClick={() => step(-1)}
              className="fixed left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full border border-white/20 bg-black/55 hover:bg-black/80 flex items-center justify-center cursor-pointer"
              aria-label="Gambar sebelumnya"
            >
              <ChevronLeft size={20} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => step(1)}
              className="fixed right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full border border-white/20 bg-black/55 hover:bg-black/80 flex items-center justify-center cursor-pointer"
              aria-label="Gambar berikutnya"
            >
              <ChevronRight size={20} aria-hidden="true" />
            </button>
          </>
        ) : null}
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-t border-white/12 bg-black/35">
        <div className="flex items-center gap-1.5 overflow-x-auto max-w-full">
          {items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setIndex(idx);
                setZoom(1);
              }}
              className={`w-12 h-9 rounded-md overflow-hidden shrink-0 border-2 cursor-pointer p-0 bg-transparent ${
                idx === safeIndex ? "border-[#6EE7B7]" : "border-white/15 opacity-70"
              }`}
              aria-label={`Pilih gambar ${idx + 1}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.thumbnailUrl}
                alt=""
                className="w-full h-full object-cover"
              />
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
            className="w-8 h-8 rounded-md border border-white/20 bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
            aria-label="Perkecil"
          >
            <ZoomOut size={15} aria-hidden="true" />
          </button>
          <span className="bento-num text-[12px] min-w-[44px] text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
            className="w-8 h-8 rounded-md border border-white/20 bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
            aria-label="Perbesar"
          >
            <ZoomIn size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            className="w-8 h-8 rounded-md border border-white/20 bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
            aria-label="Reset zoom"
            title="Reset zoom"
          >
            <RotateCcw size={14} aria-hidden="true" />
          </button>
        </div>
      </footer>
    </div>,
    document.body
  );
}

export function UnitMediaLightbox(props: UnitMediaLightboxProps) {
  if (!props.open || typeof document === "undefined") {
    return null;
  }
  const instanceKey = `${props.title}-${props.initialTab ?? "unit_photo"}-${props.initialIndex ?? 0}-${props.unitPhotos.length}-${props.floorPlans.length}`;
  return <UnitMediaLightboxInner key={instanceKey} {...props} />;
}
