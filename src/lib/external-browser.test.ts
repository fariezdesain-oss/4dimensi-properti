import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildAndroidExternalBrowserIntentUrl,
  isAndroidUserAgent,
  isStandalonePwa,
  openInExternalBrowser,
  shouldPreopenBlankWindow,
} from "./external-browser";

interface FakeAnchor {
  href: string;
  target: string;
  rel: string;
  style: { display: string };
  click: ReturnType<typeof vi.fn>;
  remove: ReturnType<typeof vi.fn>;
}

function setupFakeDom(options?: {
  standaloneMedia?: boolean;
  navigatorStandalone?: boolean;
  userAgent?: string;
  windowOpenReturn?: unknown;
}) {
  const createdAnchors: FakeAnchor[] = [];
  const appended: FakeAnchor[] = [];

  const body = {
    appendChild: vi.fn((el: FakeAnchor) => {
      appended.push(el);
      return el;
    }),
  };

  const doc = {
    body,
    createElement: vi.fn((tag: string) => {
      if (tag !== "a") {
        throw new Error(`Unexpected tag: ${tag}`);
      }
      const anchor: FakeAnchor = {
        href: "",
        target: "",
        rel: "",
        style: { display: "" },
        click: vi.fn(),
        remove: vi.fn(),
      };
      createdAnchors.push(anchor);
      return anchor;
    }),
  };

  const win = {
    matchMedia: vi.fn((query: string) => ({
      matches:
        Boolean(options?.standaloneMedia) &&
        query === "(display-mode: standalone)",
      media: query,
    })),
    navigator: {
      userAgent:
        options?.userAgent ??
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
      standalone: options?.navigatorStandalone,
    },
    open: vi.fn(() =>
      options && "windowOpenReturn" in options
        ? options.windowOpenReturn
        : { opener: {}, location: { href: "" }, close: vi.fn() }
    ),
    document: doc,
  };

  vi.stubGlobal("window", win);
  vi.stubGlobal("document", doc);

  return { win, doc, body, createdAnchors, appended };
}

describe("external-browser", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe("isStandalonePwa", () => {
    it("returns true when display-mode standalone media query matches", () => {
      const { win } = setupFakeDom({ standaloneMedia: true });
      expect(isStandalonePwa(win as unknown as Window)).toBe(true);
    });

    it("returns true when iOS navigator.standalone is true", () => {
      const { win } = setupFakeDom({
        standaloneMedia: false,
        navigatorStandalone: true,
      });
      expect(isStandalonePwa(win as unknown as Window)).toBe(true);
    });

    it("returns false in normal browser mode", () => {
      const { win } = setupFakeDom({
        standaloneMedia: false,
        navigatorStandalone: false,
      });
      expect(isStandalonePwa(win as unknown as Window)).toBe(false);
    });
  });

  describe("isAndroidUserAgent", () => {
    it("detects Android user agents", () => {
      expect(
        isAndroidUserAgent(
          "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36"
        )
      ).toBe(true);
      expect(
        isAndroidUserAgent(
          "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15"
        )
      ).toBe(false);
    });
  });

  describe("buildAndroidExternalBrowserIntentUrl", () => {
    it("converts https URL into an Android VIEW BROWSABLE intent URL with fallback", () => {
      const raw = "https://example.com/publik/abc?x=1#top";
      expect(buildAndroidExternalBrowserIntentUrl(raw)).toBe(
        "intent://example.com/publik/abc?x=1#top#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;S.browser_fallback_url=https%3A%2F%2Fexample.com%2Fpublik%2Fabc%3Fx%3D1%23top;end"
      );
    });

    it("rejects non-http(s) URLs by returning null", () => {
      expect(buildAndroidExternalBrowserIntentUrl("javascript:alert(1)")).toBeNull();
      expect(buildAndroidExternalBrowserIntentUrl("data:text/html,hi")).toBeNull();
      expect(buildAndroidExternalBrowserIntentUrl("not-a-url")).toBeNull();
    });
  });

  describe("shouldPreopenBlankWindow", () => {
    it("returns false on Android standalone PWA", () => {
      const { win } = setupFakeDom({
        standaloneMedia: true,
        userAgent:
          "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36",
      });
      expect(shouldPreopenBlankWindow(win as unknown as Window)).toBe(false);
    });

    it("returns true on desktop or normal browser", () => {
      const desktop = setupFakeDom({ standaloneMedia: true });
      expect(shouldPreopenBlankWindow(desktop.win as unknown as Window)).toBe(true);

      const androidBrowser = setupFakeDom({
        standaloneMedia: false,
        userAgent:
          "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36",
      });
      expect(
        shouldPreopenBlankWindow(androidBrowser.win as unknown as Window)
      ).toBe(true);
    });
  });

  describe("openInExternalBrowser", () => {
    it("uses Android intent anchor and closes preopenedWindow on Android standalone PWA", () => {
      const { win, createdAnchors } = setupFakeDom({
        standaloneMedia: true,
        userAgent:
          "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36",
      });
      const preopened = {
        opener: {},
        location: { href: "about:blank" },
        close: vi.fn(),
      };

      const url = "https://example.com/publik/abc?x=1#top";
      const result = openInExternalBrowser(url, {
        preopenedWindow: preopened as unknown as Window,
      });

      expect(result).toBe("intent");
      expect(win.open).not.toHaveBeenCalled();
      expect(preopened.close).toHaveBeenCalledTimes(1);
      expect(createdAnchors).toHaveLength(1);
      expect(createdAnchors[0].href).toBe(
        buildAndroidExternalBrowserIntentUrl(url)
      );
      expect(createdAnchors[0].rel).toBe("noopener noreferrer");
      expect(createdAnchors[0].click).toHaveBeenCalledTimes(1);
      expect(createdAnchors[0].remove).toHaveBeenCalledTimes(1);
    });

    it("navigates preopenedWindow and clears opener on desktop / non-Android", () => {
      const { win } = setupFakeDom({ standaloneMedia: true });
      const preopened = {
        opener: { ref: true },
        location: { href: "about:blank" },
        close: vi.fn(),
      };

      const url = "https://example.com/publik/xyz";
      const result = openInExternalBrowser(url, {
        preopenedWindow: preopened as unknown as Window,
      });

      expect(result).toBe("window");
      expect(preopened.opener).toBeNull();
      expect(preopened.location.href).toBe(url);
      expect(win.open).not.toHaveBeenCalled();
    });

    it("calls window.open with noopener,noreferrer when no preopenedWindow is passed", () => {
      const { win } = setupFakeDom({ standaloneMedia: false });

      const url = "https://example.com/publik/xyz";
      const result = openInExternalBrowser(url);

      expect(result).toBe("window");
      expect(win.open).toHaveBeenCalledWith(url, "_blank", "noopener,noreferrer");
    });

    it("falls back to clicking a temporary _blank anchor when window.open is blocked", () => {
      const { win, createdAnchors } = setupFakeDom({
        standaloneMedia: false,
        windowOpenReturn: null,
      });

      const url = "https://example.com/publik/xyz";
      const result = openInExternalBrowser(url);

      expect(win.open).toHaveBeenCalledTimes(1);
      expect(result).toBe("anchor");
      expect(createdAnchors).toHaveLength(1);
      expect(createdAnchors[0].href).toBe(url);
      expect(createdAnchors[0].target).toBe("_blank");
      expect(createdAnchors[0].rel).toBe("noopener noreferrer");
      expect(createdAnchors[0].click).toHaveBeenCalledTimes(1);
      expect(createdAnchors[0].remove).toHaveBeenCalledTimes(1);
    });

    it("resolves relative public paths against window.location.origin for Android intent URLs", () => {
      const { createdAnchors } = setupFakeDom({
        standaloneMedia: true,
        userAgent:
          "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36",
      });
      (globalThis.window as unknown as { location: { origin: string } }).location = {
        origin: "https://4dimensi.id",
      };

      const result = openInExternalBrowser("/katalog/abc-123");

      expect(result).toBe("intent");
      expect(createdAnchors).toHaveLength(1);
      expect(createdAnchors[0].href).toBe(
        buildAndroidExternalBrowserIntentUrl("https://4dimensi.id/katalog/abc-123")
      );
    });
  });
});
