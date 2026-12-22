"use client";

import { useEffect, useState } from "react";

const DISCARD_ENDPOINT = "/api/uploads/discard";
const PUBLIC_ID_PREFIX = "data-properti/";
const VALID_PUBLIC_ID_RE = /^[a-zA-Z0-9/_-]+$/;
const MAX_BATCH_SIZE = 20;

export function isDiscardableDraftPublicId(
  publicId: string | null | undefined
): publicId is string {
  if (typeof publicId !== "string") return false;
  const trimmed = publicId.trim();
  if (
    !trimmed ||
    trimmed.length <= PUBLIC_ID_PREFIX.length ||
    trimmed.length > 300 ||
    !trimmed.startsWith(PUBLIC_ID_PREFIX) ||
    trimmed.includes("..") ||
    !VALID_PUBLIC_ID_RE.test(trimmed)
  ) {
    return false;
  }
  return true;
}

function normalizeIds(publicIds: string[]): string[] {
  const unique = new Set<string>();
  for (const id of publicIds) {
    if (isDiscardableDraftPublicId(id)) {
      unique.add(id.trim());
    }
  }
  return Array.from(unique);
}

function chunkIds(ids: string[]): string[][] {
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += MAX_BATCH_SIZE) {
    chunks.push(ids.slice(i, i + MAX_BATCH_SIZE));
  }
  return chunks;
}

export async function discardDraftUploads(publicIds: string[]): Promise<void> {
  const normalized = normalizeIds(publicIds);
  if (normalized.length === 0) return;

  await Promise.allSettled(
    chunkIds(normalized).map((batch) =>
      fetch(DISCARD_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ publicIds: batch }),
        keepalive: true,
      })
    )
  );
}

export function discardDraftUploadsBeacon(publicIds: string[]): void {
  const normalized = normalizeIds(publicIds);
  if (normalized.length === 0) return;

  for (const batch of chunkIds(normalized)) {
    const payload = JSON.stringify({ publicIds: batch });
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.sendBeacon === "function"
    ) {
      const blob = new Blob([payload], { type: "text/plain;charset=UTF-8" });
      if (navigator.sendBeacon(DISCARD_ENDPOINT, blob)) {
        continue;
      }
    }
    void fetch(DISCARD_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => undefined);
  }
}

export interface DraftUploadTracker {
  track: (publicId: string | null | undefined) => void;
  discard: (publicId: string | null | undefined) => Promise<void>;
  replace: (
    previousPublicId: string | null | undefined,
    nextPublicId: string | null | undefined
  ) => void;
  commit: (publicIds?: string[]) => void;
  discardAll: () => Promise<void>;
  getPending: () => string[];
}

export function createDraftUploadTracker(
  discardFn: (publicIds: string[]) => Promise<void> = discardDraftUploads
): DraftUploadTracker {
  const pending = new Set<string>();

  return {
    track(publicId) {
      if (isDiscardableDraftPublicId(publicId)) {
        pending.add(publicId.trim());
      }
    },
    async discard(publicId) {
      if (!isDiscardableDraftPublicId(publicId)) return;
      const trimmed = publicId.trim();
      pending.delete(trimmed);
      await discardFn([trimmed]);
    },
    replace(previousPublicId, nextPublicId) {
      if (isDiscardableDraftPublicId(previousPublicId)) {
        const prev = previousPublicId.trim();
        if (prev !== nextPublicId?.trim() && pending.has(prev)) {
          pending.delete(prev);
          void discardFn([prev]);
        }
      }
      if (isDiscardableDraftPublicId(nextPublicId)) {
        pending.add(nextPublicId.trim());
      }
    },
    commit(publicIds) {
      if (!publicIds) {
        pending.clear();
        return;
      }
      for (const id of publicIds) {
        if (typeof id === "string") {
          pending.delete(id.trim());
        }
      }
    },
    async discardAll() {
      if (pending.size === 0) return;
      const toDiscard = Array.from(pending);
      pending.clear();
      await discardFn(toDiscard);
    },
    getPending() {
      return Array.from(pending);
    },
  };
}

export function useDraftUploads(): DraftUploadTracker {
  const [tracker] = useState<DraftUploadTracker>(() =>
    createDraftUploadTracker()
  );

  useEffect(() => {
    const handlePageHide = (event: PageTransitionEvent) => {
      if (event.persisted) return;
      const pending = tracker.getPending();
      if (pending.length > 0) {
        discardDraftUploadsBeacon(pending);
      }
    };

    window.addEventListener("pagehide", handlePageHide);
    return () => {
      window.removeEventListener("pagehide", handlePageHide);
      const pending = tracker.getPending();
      if (pending.length > 0) {
        void tracker.discardAll();
      }
    };
  }, [tracker]);

  return tracker;
}

