"use client";

const STANDALONE_DISPLAY_MODES = [
  "(display-mode: standalone)",
  "(display-mode: fullscreen)",
  "(display-mode: minimal-ui)",
  "(display-mode: window-controls-overlay)",
] as const;

export function isStandalonePwa(
  win: Window | undefined = typeof window !== "undefined" ? window : undefined
): boolean {
  if (!win) return false;
  try {
    if (typeof win.matchMedia === "function") {
      if (
        STANDALONE_DISPLAY_MODES.some((query) => win.matchMedia(query).matches)
      ) {
        return true;
      }
    }
    const nav = win.navigator as Navigator & { standalone?: boolean };
    return nav?.standalone === true;
  } catch {
    return false;
  }
}

export function isAndroidUserAgent(ua: string): boolean {
  return /android/i.test(ua);
}

export function buildAndroidExternalBrowserIntentUrl(
  rawUrl: string
): string | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return null;
  }

  const scheme = parsed.protocol.slice(0, -1);
  const pathWithHost = `${parsed.host}${parsed.pathname}${parsed.search}${parsed.hash}`;
  const fallback = encodeURIComponent(parsed.href);

  return `intent://${pathWithHost}#Intent;scheme=${scheme};action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;S.browser_fallback_url=${fallback};end`;
}

export function shouldPreopenBlankWindow(
  win: Window | undefined = typeof window !== "undefined" ? window : undefined
): boolean {
  if (!win) return false;
  const ua = win.navigator?.userAgent ?? "";
  return !(isStandalonePwa(win) && isAndroidUserAgent(ua));
}

function clickTemporaryAnchor(href: string, openInNewTab: boolean): boolean {
  if (typeof document === "undefined" || !document.body) {
    return false;
  }
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.rel = "noopener noreferrer";
  if (openInNewTab) {
    anchor.target = "_blank";
  }
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  return true;
}

export function openInExternalBrowser(
  url: string,
  options?: { preopenedWindow?: Window | null }
): "intent" | "window" | "anchor" | "blocked" {
  const preopened = options?.preopenedWindow ?? null;
  if (typeof window === "undefined") {
    return "blocked";
  }

  let resolvedUrl = url;
  if (!/^https?:\/\//i.test(url)) {
    try {
      resolvedUrl = new URL(url, window.location.origin).href;
    } catch {
      resolvedUrl = url;
    }
  }

  const ua = window.navigator?.userAgent ?? "";
  if (isStandalonePwa(window) && isAndroidUserAgent(ua)) {
    const intentUrl = buildAndroidExternalBrowserIntentUrl(resolvedUrl);
    if (intentUrl) {
      if (preopened) {
        try {
          preopened.close();
        } catch {
          // Abaikan bila jendela sudah tertutup
        }
      }
      if (clickTemporaryAnchor(intentUrl, false)) {
        return "intent";
      }
    }
  }

  if (preopened) {
    preopened.opener = null;
    preopened.location.href = resolvedUrl;
    return "window";
  }

  const opened = window.open(resolvedUrl, "_blank", "noopener,noreferrer");
  if (opened) {
    return "window";
  }

  if (clickTemporaryAnchor(resolvedUrl, true)) {
    return "anchor";
  }

  return "blocked";
}

