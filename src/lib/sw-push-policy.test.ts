import { describe, expect, it } from "vitest";
import {
  filterInternalAppClients,
  isInternalAppClientUrl,
  shouldSilenceSystemPush,
} from "./sw-push-policy";

describe("shouldSilenceSystemPush", () => {
  it("returns true when any window client is visible", () => {
    expect(
      shouldSilenceSystemPush([
        { visibilityState: "hidden", focused: false },
        { visibilityState: "visible", focused: false },
      ])
    ).toBe(true);
  });

  it("returns true when any window client is focused even if visibilityState is omitted", () => {
    expect(shouldSilenceSystemPush([{ focused: true }])).toBe(true);
  });

  it("returns false when no clients are open", () => {
    expect(shouldSilenceSystemPush([])).toBe(false);
  });

  it("returns false when all clients are hidden and unfocused", () => {
    expect(
      shouldSilenceSystemPush([
        { visibilityState: "hidden", focused: false },
        { visibilityState: "hidden" },
      ])
    ).toBe(false);
  });
});

describe("isolasi tab publik pada Service Worker", () => {
  it("mengenali hanya URL aplikasi internal tim sales", () => {
    expect(isInternalAppClientUrl("https://app.test/")).toBe(true);
    expect(isInternalAppClientUrl("https://app.test/perumahan/123")).toBe(true);
    expect(isInternalAppClientUrl("https://app.test/notifikasi")).toBe(true);

    expect(isInternalAppClientUrl("https://app.test/katalog/abc")).toBe(false);
    expect(isInternalAppClientUrl("https://app.test/publik/abc")).toBe(false);
    expect(isInternalAppClientUrl("https://app.test/brosur/abc")).toBe(false);
    expect(isInternalAppClientUrl("https://app.test/masuk")).toBe(false);
    expect(isInternalAppClientUrl("https://app.test/daftar")).toBe(false);
    expect(isInternalAppClientUrl("https://app.test/offline")).toBe(false);
    expect(isInternalAppClientUrl(undefined)).toBe(false);
  });

  it("menyaring keluar tab publik agar tidak dibajak push/notificationclick", () => {
    const clients = [
      { url: "https://app.test/katalog/111" },
      { url: "https://app.test/publik/222" },
      { url: "https://app.test/brosur/333" },
      { url: "https://app.test/perumahan/444" },
    ];
    expect(filterInternalAppClients(clients)).toEqual([
      { url: "https://app.test/perumahan/444" },
    ]);
  });
});

