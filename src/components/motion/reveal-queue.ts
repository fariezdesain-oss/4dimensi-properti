export const REVEAL_ROW_TOLERANCE_PX = 24;

export interface BatchRevealEntry {
  id: number;
  top: number;
  left: number;
  docOrder: number;
}

export function computeSequentialBatchDelays(
  entries: BatchRevealEntry[],
  step = 0.16,
  maxDelay = 0.8
): Map<number, number> {
  const delays = new Map<number, number>();
  if (entries.length === 0) return delays;

  const sorted = [...entries].sort((a, b) => {
    if (Math.abs(a.top - b.top) > REVEAL_ROW_TOLERANCE_PX) {
      return a.top - b.top;
    }
    if (a.left !== b.left) {
      return a.left - b.left;
    }
    return a.docOrder - b.docOrder;
  });

  const safeStep = Math.max(0, step);
  const safeMax = Math.max(0, maxDelay);

  sorted.forEach((entry, index) => {
    delays.set(entry.id, Math.min(index * safeStep, safeMax));
  });

  return delays;
}

interface PendingRevealItem {
  id: number;
  element: HTMLElement;
  onAssign: (delay: number) => void;
  step: number;
  maxDelay: number;
}

let nextRevealId = 1;
let pendingBatch: PendingRevealItem[] = [];
let flushScheduled = false;
let rafHandle: number | null = null;

function flushBatch() {
  flushScheduled = false;
  rafHandle = null;

  const batch = pendingBatch;
  pendingBatch = [];
  if (batch.length === 0) return;

  const step = batch[0]?.step ?? 0.16;
  const maxDelay = batch[0]?.maxDelay ?? 0.8;

  const measured: BatchRevealEntry[] = batch.map((item) => {
    const rect = item.element.getBoundingClientRect();
    return {
      id: item.id,
      top: rect.top,
      left: rect.left,
      docOrder: item.id,
    };
  });

  const delays = computeSequentialBatchDelays(measured, step, maxDelay);
  batch.forEach((item) => {
    item.onAssign(delays.get(item.id) ?? 0);
  });
}

function scheduleFlush() {
  if (flushScheduled) return;
  flushScheduled = true;
  if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
    rafHandle = window.requestAnimationFrame(flushBatch);
  } else {
    queueMicrotask(flushBatch);
  }
}

export function enqueueReveal(
  element: HTMLElement,
  onAssign: (delay: number) => void,
  options?: { step?: number; maxDelay?: number }
): () => void {
  const id = nextRevealId++;
  const item: PendingRevealItem = {
    id,
    element,
    onAssign,
    step: options?.step ?? 0.16,
    maxDelay: options?.maxDelay ?? 0.8,
  };

  pendingBatch.push(item);
  scheduleFlush();

  return () => {
    const idx = pendingBatch.indexOf(item);
    if (idx !== -1) {
      pendingBatch.splice(idx, 1);
    }
    if (pendingBatch.length === 0 && rafHandle !== null && typeof window !== "undefined") {
      window.cancelAnimationFrame(rafHandle);
      rafHandle = null;
      flushScheduled = false;
    }
  };
}
