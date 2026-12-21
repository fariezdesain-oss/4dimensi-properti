import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createDraftUploadTracker,
  discardDraftUploads,
  discardDraftUploadsBeacon,
  isDiscardableDraftPublicId,
} from "./draft-uploads";

describe("draft-uploads helpers", () => {
  const originalFetch = globalThis.fetch;
  const originalNavigator = globalThis.navigator;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    Object.defineProperty(globalThis, "navigator", {
      value: originalNavigator,
      configurable: true,
    });
  });

  it("isDiscardableDraftPublicId hanya menerima public_id valid di bawah data-properti/", () => {
    expect(isDiscardableDraftPublicId("data-properti/covers/abc")).toBe(true);
    expect(isDiscardableDraftPublicId("data-properti/siteplans/sp1")).toBe(true);
    expect(isDiscardableDraftPublicId("")).toBe(false);
    expect(isDiscardableDraftPublicId(null)).toBe(false);
    expect(isDiscardableDraftPublicId(undefined)).toBe(false);
    expect(isDiscardableDraftPublicId("draft-1234")).toBe(false);
    expect(isDiscardableDraftPublicId("existing-siteplan")).toBe(false);
    expect(isDiscardableDraftPublicId("other/file")).toBe(false);
  });

  it("discardDraftUploads memfilter ID invalid, deduplikasi, dan mengirim POST keepalive", async () => {
    const mockFetch = vi.fn().mockResolvedValue({ ok: true });
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    await discardDraftUploads([
      "data-properti/covers/a",
      "data-properti/covers/a",
      "draft-123",
      "existing-siteplan",
      "data-properti/units/b",
    ]);

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledWith("/api/uploads/discard", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        publicIds: ["data-properti/covers/a", "data-properti/units/b"],
      }),
      keepalive: true,
    });
  });

  it("discardDraftUploads tidak memanggil fetch jika tidak ada ID valid", async () => {
    const mockFetch = vi.fn();
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    await discardDraftUploads(["", "draft-1", "existing-siteplan"]);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("discardDraftUploadsBeacon memakai navigator.sendBeacon bila tersedia dan fallback ke fetch", () => {
    const sendBeacon = vi.fn().mockReturnValue(true);
    Object.defineProperty(globalThis, "navigator", {
      value: { sendBeacon },
      configurable: true,
    });

    const mockFetch = vi.fn().mockResolvedValue({ ok: true });
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    discardDraftUploadsBeacon([
      "data-properti/covers/x",
      "data-properti/covers/x",
    ]);
    expect(sendBeacon).toHaveBeenCalledTimes(1);
    expect(sendBeacon.mock.calls[0]?.[0]).toBe("/api/uploads/discard");
    expect(mockFetch).not.toHaveBeenCalled();

    Object.defineProperty(globalThis, "navigator", {
      value: {},
      configurable: true,
    });
    discardDraftUploadsBeacon(["data-properti/covers/y"]);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("createDraftUploadTracker menangani track, discard, replace, commit, dan discardAll", async () => {
    const discardFn = vi.fn().mockResolvedValue(undefined);
    const tracker = createDraftUploadTracker(discardFn);

    tracker.track("data-properti/covers/c1");
    tracker.track("draft-temp");
    expect(tracker.getPending()).toEqual(["data-properti/covers/c1"]);

    tracker.replace("data-properti/covers/c1", "data-properti/covers/c2");
    expect(discardFn).toHaveBeenCalledTimes(1);
    expect(discardFn).toHaveBeenCalledWith(["data-properti/covers/c1"]);
    expect(tracker.getPending()).toEqual(["data-properti/covers/c2"]);

    // replace dengan prevId yang tidak ditrack (mis. existing-siteplan) tidak boleh discard
    tracker.replace("existing-siteplan", "data-properti/siteplans/sp1");
    expect(discardFn).toHaveBeenCalledTimes(1);
    expect(new Set(tracker.getPending())).toEqual(
      new Set(["data-properti/covers/c2", "data-properti/siteplans/sp1"])
    );

    // discard satu item
    await tracker.discard("data-properti/covers/c2");
    expect(discardFn).toHaveBeenCalledTimes(2);
    expect(discardFn).toHaveBeenLastCalledWith(["data-properti/covers/c2"]);
    expect(tracker.getPending()).toEqual(["data-properti/siteplans/sp1"]);

    // commit sebagian tidak memanggil discard
    tracker.commit(["data-properti/siteplans/sp1"]);
    expect(tracker.getPending()).toEqual([]);
    await tracker.discardAll();
    expect(discardFn).toHaveBeenCalledTimes(2);

    // discardAll membuang sisa yang belum di-commit
    tracker.track("data-properti/units/u1");
    tracker.track("data-properti/units/u2");
    await tracker.discardAll();
    expect(discardFn).toHaveBeenCalledTimes(3);
    expect(discardFn).toHaveBeenLastCalledWith([
      "data-properti/units/u1",
      "data-properti/units/u2",
    ]);
    expect(tracker.getPending()).toEqual([]);
  });
});

