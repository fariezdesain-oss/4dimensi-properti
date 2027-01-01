"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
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
  projectName?: string;
  photoPrefix?: string;
  unitPhotos: UnitMediaItem[];
  floorPlans: UnitMediaItem[];
  initialTab?: UnitAssetKind;
  initialIndex?: number;
  captionLabel?: string;
}

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.25;
const WHEEL_STEP = 0.25;

function clampZoom(next: number): number {
  const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next));
  return Math.round(clamped * 100) / 100;
}

function clampOffset(
  nextX: number,
  nextY: number,
  nextZoom: number,
  stageEl: HTMLDivElement | null
): { x: number; y: number } {
  if (nextZoom <= 1 || !stageEl) {
    return { x: 0, y: 0 };
  }
  const maxX = ((nextZoom - 1) * stageEl.clientWidth) / 2;
  const maxY = ((nextZoom - 1) * stageEl.clientHeight) / 2;
  return {
    x: Math.min(maxX, Math.max(-maxX, nextX)),
    y: Math.min(maxY, Math.max(-maxY, nextY)),
  };
}

function getDistance(
  a: { x: number; y: number },
  b: { x: number; y: number }
): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function getMidpoint(
  a: { x: number; y: number },
  b: { x: number; y: number }
): { x: number; y: number } {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function UnitMediaLightboxInner({
  onClose,
  title,
  subtitle,
  projectName,
  photoPrefix = "Foto Unit",
  unitPhotos,
  floorPlans,
  initialTab = "unit_photo",
  initialIndex = 0,
  captionLabel,
}: UnitMediaLightboxProps) {
  const displayProjectName = (projectName ?? subtitle)?.trim() || "";
  const defaultTab: UnitAssetKind =
    initialTab === "floor_plan" && floorPlans.length > 0
      ? "floor_plan"
      : unitPhotos.length > 0
        ? "unit_photo"
        : "floor_plan";

  const [activeTab, setActiveTab] = useState<UnitAssetKind>(defaultTab);
  const [index, setIndex] = useState(initialIndex);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isInteracting, setIsInteracting] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const zoomRef = useRef(1);
  const offsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{
    distance: number;
    midpoint: { x: number; y: number };
    zoom: number;
    offset: { x: number; y: number };
  } | null>(null);
  const dragStartRef = useRef<{
    x: number;
    y: number;
    offsetX: number;
    offsetY: number;
    moved: boolean;
  } | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number }>({
    time: 0,
    x: 0,
    y: 0,
  });
  const lastTouchToggleAtRef = useRef(0);

  const items = activeTab === "floor_plan" ? floorPlans : unitPhotos;
  const safeIndex = items.length > 0 ? index % items.length : 0;
  const current = items[safeIndex] ?? null;

  const applyTransform = useCallback(
    (nextZoomRaw: number, nextX: number, nextY: number) => {
      const nextZoom = clampZoom(nextZoomRaw);
      const nextOffset = clampOffset(nextX, nextY, nextZoom, stageRef.current);
      zoomRef.current = nextZoom;
      offsetRef.current = nextOffset;
      setZoom(nextZoom);
      setOffset(nextOffset);
    },
    []
  );

  const handleZoomBy = useCallback(
    (delta: number) => {
      applyTransform(
        zoomRef.current + delta,
        offsetRef.current.x,
        offsetRef.current.y
      );
    },
    [applyTransform]
  );

  const handleReset = useCallback(() => {
    applyTransform(1, 0, 0);
  }, [applyTransform]);

  const handleToggleDoubleZoom = useCallback(() => {
    if (zoomRef.current > 1) {
      applyTransform(1, 0, 0);
    } else {
      applyTransform(2, 0, 0);
    }
  }, [applyTransform]);

  const switchTab = useCallback(
    (next: UnitAssetKind) => {
      setActiveTab(next);
      setIndex(0);
      applyTransform(1, 0, 0);
    },
    [applyTransform]
  );

  const step = useCallback(
    (delta: number) => {
      if (items.length <= 1) return;
      setIndex((prev) => (prev + delta + items.length) % items.length);
      applyTransform(1, 0, 0);
    },
    [items.length, applyTransform]
  );

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.dispatchEvent(
      new CustomEvent("vk:modal-lock", { detail: { delta: 1 } })
    );

    return () => {
      document.body.style.overflow = prevOverflow;
      window.dispatchEvent(
        new CustomEvent("vk:modal-lock", { detail: { delta: -1 } })
      );
    };
  }, []);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const delta = event.deltaY < 0 ? WHEEL_STEP : -WHEEL_STEP;
      handleZoomBy(delta);
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
    };
  }, [handleZoomBy]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowLeft" && items.length > 1) {
        e.preventDefault();
        step(-1);
      } else if (e.key === "ArrowRight" && items.length > 1) {
        e.preventDefault();
        step(1);
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        handleZoomBy(ZOOM_STEP);
      } else if (e.key === "-") {
        e.preventDefault();
        handleZoomBy(-ZOOM_STEP);
      } else if (e.key === "0") {
        e.preventDefault();
        handleReset();
      }
    };

    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("keydown", handleKey);
    };
  }, [onClose, items.length, step, handleZoomBy, handleReset]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!current) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;

    event.currentTarget.setPointerCapture(event.pointerId);
    pointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    setIsInteracting(true);

    const pts = Array.from(pointersRef.current.values());
    if (pts.length === 2) {
      pinchStartRef.current = {
        distance: Math.max(1, getDistance(pts[0], pts[1])),
        midpoint: getMidpoint(pts[0], pts[1]),
        zoom: zoomRef.current,
        offset: { ...offsetRef.current },
      };
      dragStartRef.current = null;
    } else if (pts.length === 1) {
      dragStartRef.current = {
        x: event.clientX,
        y: event.clientY,
        offsetX: offsetRef.current.x,
        offsetY: offsetRef.current.y,
        moved: false,
      };
      pinchStartRef.current = null;
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(event.pointerId)) return;
    pointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });

    const pts = Array.from(pointersRef.current.values());
    if (pts.length >= 2 && pinchStartRef.current) {
      const dist = getDistance(pts[0], pts[1]);
      const mid = getMidpoint(pts[0], pts[1]);
      const start = pinchStartRef.current;
      const nextZoom = start.zoom * (dist / start.distance);
      const nextX = start.offset.x + (mid.x - start.midpoint.x);
      const nextY = start.offset.y + (mid.y - start.midpoint.y);
      applyTransform(nextZoom, nextX, nextY);
      return;
    }

    if (pts.length === 1 && dragStartRef.current) {
      const start = dragStartRef.current;
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      if (Math.hypot(dx, dy) > 8) {
        start.moved = true;
      }
      if (zoomRef.current > 1) {
        applyTransform(zoomRef.current, start.offsetX + dx, start.offsetY + dy);
      }
    }
  };

  const handlePointerEnd = (
    event: ReactPointerEvent<HTMLDivElement>,
    cancelled: boolean
  ) => {
    const start = dragStartRef.current;
    const hadSinglePointer = pointersRef.current.size === 1;

    pointersRef.current.delete(event.pointerId);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    const remainingPts = Array.from(pointersRef.current.values());
    if (remainingPts.length === 1) {
      pinchStartRef.current = null;
      dragStartRef.current = {
        x: remainingPts[0].x,
        y: remainingPts[0].y,
        offsetX: offsetRef.current.x,
        offsetY: offsetRef.current.y,
        moved: true,
      };
      return;
    }

    pinchStartRef.current = null;
    dragStartRef.current = null;
    setIsInteracting(false);

    if (cancelled || !hadSinglePointer || !start || !current) return;

    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;

    if (zoomRef.current <= 1 && items.length > 1) {
      if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        if (dx > 0) step(-1);
        else step(1);
        return;
      }
    }

    if (event.pointerType === "touch" && !start.moved) {
      const now = Date.now();
      const prevTap = lastTapRef.current;
      if (
        now - prevTap.time < 300 &&
        Math.hypot(event.clientX - prevTap.x, event.clientY - prevTap.y) < 36
      ) {
        lastTapRef.current = { time: 0, x: 0, y: 0 };
        lastTouchToggleAtRef.current = now;
        handleToggleDoubleZoom();
      } else {
        lastTapRef.current = { time: now, x: event.clientX, y: event.clientY };
      }
    }
  };

  const handleDoubleClick = () => {
    if (!current) return;
    if (Date.now() - lastTouchToggleAtRef.current < 400) return;
    handleToggleDoubleZoom();
  };

  const stageCursor = current
    ? zoom > 1
      ? isInteracting
        ? "cursor-grabbing"
        : "cursor-grab"
      : "cursor-zoom-in"
    : "";

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex flex-col bg-[#0F1110]/94 text-[#F5F2EC]"
      role="dialog"
      aria-modal="true"
      aria-label={`Galeri ${title}`}
      data-lenis-prevent=""
      data-lenis-prevent-wheel=""
      data-lenis-prevent-touch=""
    >
      <header className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-4 sm:py-3 border-b border-white/12 bg-black/35">
        <div className="min-w-0">
          <h2 className="font-serif text-[16px] sm:text-[18px] font-bold truncate">
            {title}
          </h2>
          {subtitle ? (
            <p className="text-[12px] text-[#B5AEA3] truncate">{subtitle}</p>
          ) : null}
        </div>

        <div className="flex items-center gap-2 shrink-0 ml-auto sm:ml-0">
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
                className={`min-h-[44px] sm:min-h-0 px-3 sm:px-2.5 py-2 sm:py-1 rounded-md text-[12px] font-semibold cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6EE7B7] ${
                  activeTab === "unit_photo"
                    ? "bg-[#134E3A] text-white"
                    : "text-[#D7D2C8] hover:text-white active:bg-white/10"
                }`}
              >
                Foto ({unitPhotos.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "floor_plan"}
                onClick={() => switchTab("floor_plan")}
                className={`min-h-[44px] sm:min-h-0 px-3 sm:px-2.5 py-2 sm:py-1 rounded-md text-[12px] font-semibold cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6EE7B7] ${
                  activeTab === "floor_plan"
                    ? "bg-[#134E3A] text-white"
                    : "text-[#D7D2C8] hover:text-white active:bg-white/10"
                }`}
              >
                Denah ({floorPlans.length})
              </button>
            </div>
          ) : null}

          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 sm:w-9 sm:h-9 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 active:bg-white/25 flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6EE7B7]"
            aria-label={`Tutup ${title}`}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div
        ref={stageRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => handlePointerEnd(e, false)}
        onPointerCancel={(e) => handlePointerEnd(e, true)}
        onDoubleClick={handleDoubleClick}
        className={`relative flex-1 min-h-0 overflow-hidden flex items-center justify-center p-2 sm:p-4 touch-none select-none ${stageCursor}`}
      >
        {current ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={current.fullUrl}
              alt={`${activeTab === "floor_plan" ? "Denah" : "Foto"} ${displayProjectName || title}`}
              draggable={false}
              className="max-h-full max-w-full w-auto rounded-lg object-contain pointer-events-none select-none bg-white/5"
              style={{
                transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${zoom})`,
                transition: isInteracting ? "none" : "transform 160ms ease-out",
              }}
            />
            <p className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10 pointer-events-none rounded-full bg-black/65 px-3 py-1 text-[11.5px] sm:text-[12.5px] text-[#F5F2EC] backdrop-blur-sm max-w-[90%] truncate">
              {captionLabel ? (
                captionLabel
              ) : (
                <>
                  {activeTab === "floor_plan" ? "Denah" : photoPrefix}{" "}
                  {safeIndex + 1} / {items.length}
                  {displayProjectName ? ` · ${displayProjectName}` : ""}
                </>
              )}
            </p>
          </>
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
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
              className="absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 sm:w-10 sm:h-10 rounded-full border border-white/20 bg-black/55 hover:bg-black/80 flex items-center justify-center cursor-pointer"
              aria-label="Gambar sebelumnya"
            >
              <ChevronLeft size={20} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => step(1)}
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
              className="absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 sm:w-10 sm:h-10 rounded-full border border-white/20 bg-black/55 hover:bg-black/80 flex items-center justify-center cursor-pointer"
              aria-label="Gambar berikutnya"
            >
              <ChevronRight size={20} aria-hidden="true" />
            </button>
          </>
        ) : null}
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-4 sm:py-2.5 border-t border-white/12 bg-black/35">
        <div className="flex items-center gap-1.5 overflow-x-auto max-w-full">
          {items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setIndex(idx);
                applyTransform(1, 0, 0);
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

        <div className="ml-auto flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => handleZoomBy(-ZOOM_STEP)}
            disabled={zoom <= MIN_ZOOM}
            className="w-8 h-8 rounded-md border border-white/20 bg-white/10 hover:bg-white/20 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer"
            aria-label="Perkecil"
          >
            <ZoomOut size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleReset}
            disabled={zoom === 1}
            className="bento-num text-[12px] min-w-[46px] h-8 px-1.5 rounded-md border-0 bg-transparent text-[#F5F2EC] hover:bg-white/10 disabled:opacity-80 disabled:cursor-default text-center cursor-pointer"
            aria-label="Reset zoom ke 100%"
            title="Reset zoom (100%)"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => handleZoomBy(ZOOM_STEP)}
            disabled={zoom >= MAX_ZOOM}
            className="w-8 h-8 rounded-md border border-white/20 bg-white/10 hover:bg-white/20 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer"
            aria-label="Perbesar"
          >
            <ZoomIn size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleReset}
            disabled={zoom === 1}
            className="w-8 h-8 rounded-md border border-white/20 bg-white/10 hover:bg-white/20 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer"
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
