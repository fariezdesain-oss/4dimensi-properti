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
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { AccessibleModal } from "@/components/ui/AccessibleModal";

export interface PublicLightboxPhoto {
  id?: string;
  fullUrl: string;
  thumbnailUrl?: string;
}

interface PublicPhotoLightboxModalProps {
  photos: PublicLightboxPhoto[];
  activeIndex: number | null;
  projectName: string;
  onChangeIndex: (nextIndex: number) => void;
  onClose: () => void;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.5;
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
  if (nextZoom <= MIN_ZOOM || !stageEl) {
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

interface LightboxStageProps {
  photo: PublicLightboxPhoto;
  projectName: string;
  currentIndex: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
}

function LightboxStage({
  photo,
  projectName,
  currentIndex,
  total,
  onPrev,
  onNext,
}: LightboxStageProps) {
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isInteracting, setIsInteracting] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const zoomRef = useRef(MIN_ZOOM);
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
      applyTransform(zoomRef.current + delta, offsetRef.current.x, offsetRef.current.y);
    },
    [applyTransform]
  );

  const handleReset = useCallback(() => {
    applyTransform(MIN_ZOOM, 0, 0);
  }, [applyTransform]);

  const handleToggleDoubleZoom = useCallback(() => {
    if (zoomRef.current > MIN_ZOOM) {
      applyTransform(MIN_ZOOM, 0, 0);
    } else {
      applyTransform(2, 0, 0);
    }
  }, [applyTransform]);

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
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft" && total > 1) {
        event.preventDefault();
        onPrev();
      } else if (event.key === "ArrowRight" && total > 1) {
        event.preventDefault();
        onNext();
      } else if (event.key === "+" || event.key === "=") {
        event.preventDefault();
        handleZoomBy(ZOOM_STEP);
      } else if (event.key === "-") {
        event.preventDefault();
        handleZoomBy(-ZOOM_STEP);
      } else if (event.key === "0") {
        event.preventDefault();
        handleReset();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [total, onPrev, onNext, handleZoomBy, handleReset]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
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
      if (zoomRef.current > MIN_ZOOM) {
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

    if (cancelled || !hadSinglePointer || !start) return;

    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;

    if (zoomRef.current <= MIN_ZOOM && total > 1) {
      if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        if (dx > 0) onPrev();
        else onNext();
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
    if (Date.now() - lastTouchToggleAtRef.current < 400) return;
    handleToggleDoubleZoom();
  };

  const stageCursor =
    zoom > MIN_ZOOM
      ? isInteracting
        ? "cursor-grabbing"
        : "cursor-grab"
      : "cursor-zoom-in";

  return (
    <div className="flex flex-col gap-2.5 sm:gap-3">
      <div
        ref={stageRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => handlePointerEnd(e, false)}
        onPointerCancel={(e) => handlePointerEnd(e, true)}
        onDoubleClick={handleDoubleClick}
        className={`relative overflow-hidden rounded-xl bg-black/[0.04] dark:bg-white/[0.04] h-[52dvh] sm:h-[64vh] flex items-center justify-center touch-none select-none ${stageCursor}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photo.fullUrl}
          alt={`Foto ${projectName}`}
          draggable={false}
          className="max-w-full max-h-full object-contain pointer-events-none select-none"
          style={{
            transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${zoom})`,
            transition: isInteracting ? "none" : "transform 160ms ease-out",
          }}
        />
      </div>

      <div
        className={`flex items-center gap-1.5 sm:gap-2 ${
          total > 1 ? "justify-between" : "justify-center"
        }`}
      >
        {total > 1 ? (
          <button
            type="button"
            onClick={onPrev}
            className="vk-btn dp-pub-motion-btn dp-pub-icon-left !min-h-[36px] !px-2.5 sm:!px-3 shrink-0"
            aria-label="Foto sebelumnya"
          >
            <ChevronLeft size={16} aria-hidden="true" />
            <span className="hidden sm:inline">Sebelumnya</span>
          </button>
        ) : null}

        <div className="inline-flex items-center gap-0.5 sm:gap-1 rounded-lg border border-[#E6E3DC] dark:border-white/15 bg-[#FAF9F6] dark:bg-white/[0.04] p-0.5">
          <button
            type="button"
            onClick={() => handleZoomBy(-ZOOM_STEP)}
            disabled={zoom <= MIN_ZOOM}
            className="dp-pub-motion-btn inline-flex items-center justify-center w-8 h-8 rounded-md text-[#171412] dark:text-[#F5F2EC] hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40 cursor-pointer border-0 bg-transparent"
            aria-label="Perkecil foto"
          >
            <ZoomOut size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleReset}
            disabled={zoom <= MIN_ZOOM}
            className="bento-num dp-pub-motion-btn text-[12px] font-semibold px-1.5 min-w-[46px] h-8 rounded-md text-[#171412] dark:text-[#F5F2EC] hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-70 cursor-pointer border-0 bg-transparent"
            aria-label="Reset ukuran foto"
            title="Reset zoom (100%)"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => handleZoomBy(ZOOM_STEP)}
            disabled={zoom >= MAX_ZOOM}
            className="dp-pub-motion-btn inline-flex items-center justify-center w-8 h-8 rounded-md text-[#171412] dark:text-[#F5F2EC] hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40 cursor-pointer border-0 bg-transparent"
            aria-label="Perbesar foto"
          >
            <ZoomIn size={15} aria-hidden="true" />
          </button>
          {zoom > MIN_ZOOM ? (
            <button
              type="button"
              onClick={handleReset}
              className="hidden sm:inline-flex dp-pub-motion-btn items-center justify-center w-8 h-8 rounded-md text-[#171412] dark:text-[#F5F2EC] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer border-0 bg-transparent"
              aria-label="Kembalikan ke 100%"
              title="Kembalikan ke 100%"
            >
              <RotateCcw size={14} aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {total > 1 ? (
          <button
            type="button"
            onClick={onNext}
            className="vk-btn dp-pub-motion-btn dp-pub-icon-right !min-h-[36px] !px-2.5 sm:!px-3 shrink-0"
            aria-label="Foto berikutnya"
          >
            <span className="hidden sm:inline">Berikutnya</span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {total > 1 ? (
        <span className="sr-only">
          Foto {currentIndex + 1} dari {total}
        </span>
      ) : null}
    </div>
  );
}

export function PublicPhotoLightboxModal({
  photos,
  activeIndex,
  projectName,
  onChangeIndex,
  onClose,
}: PublicPhotoLightboxModalProps) {
  const activePhoto =
    activeIndex !== null && photos[activeIndex] ? photos[activeIndex] : null;

  const handlePrev = useCallback(() => {
    if (activeIndex === null || photos.length <= 1) return;
    onChangeIndex((activeIndex - 1 + photos.length) % photos.length);
  }, [activeIndex, photos.length, onChangeIndex]);

  const handleNext = useCallback(() => {
    if (activeIndex === null || photos.length <= 1) return;
    onChangeIndex((activeIndex + 1) % photos.length);
  }, [activeIndex, photos.length, onChangeIndex]);

  return (
    <AccessibleModal
      open={Boolean(activePhoto)}
      onClose={onClose}
      title={
        activePhoto && activeIndex !== null
          ? `Foto ${activeIndex + 1} dari ${photos.length}`
          : "Pratinjau Foto"
      }
      maxWidth="880px"
      compactMobile
    >
      {activePhoto && activeIndex !== null ? (
        <LightboxStage
          key={activePhoto.fullUrl}
          photo={activePhoto}
          projectName={projectName}
          currentIndex={activeIndex}
          total={photos.length}
          onPrev={handlePrev}
          onNext={handleNext}
        />
      ) : null}
    </AccessibleModal>
  );
}
