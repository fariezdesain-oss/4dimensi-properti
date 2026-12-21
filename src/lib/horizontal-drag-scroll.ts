export const DRAG_THRESHOLD_PX = 5;

export const HORIZONTAL_SCROLL_SELECTOR =
  ".bento-chips, [data-desktop-drag-scroll]";

export function isDesktopWebEnvironment(win?: Window): boolean {
  const target =
    win ?? (typeof window === "undefined" ? undefined : window);
  if (!target || typeof target.matchMedia !== "function") {
    return false;
  }

  return (
    target.matchMedia("(hover: hover) and (pointer: fine)").matches &&
    !target.matchMedia("(display-mode: standalone)").matches
  );
}

export function normalizeWheelDeltaY(
  deltaY: number,
  deltaMode: number,
  containerWidth: number
): number {
  if (deltaMode === 1) {
    return deltaY * 28;
  }
  if (deltaMode === 2) {
    return deltaY * Math.max(containerWidth * 0.8, 240);
  }
  return deltaY;
}

export function canConsumeHorizontalWheel(
  scrollLeft: number,
  scrollWidth: number,
  clientWidth: number,
  delta: number
): boolean {
  const maxScroll = scrollWidth - clientWidth;
  if (maxScroll <= 1 || delta === 0) {
    return false;
  }
  if (delta > 0) {
    return scrollLeft < maxScroll - 1;
  }
  return scrollLeft > 1;
}
