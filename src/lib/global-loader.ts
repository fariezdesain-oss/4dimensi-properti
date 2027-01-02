const PHOTO_UPLOAD_EXCLUSION_PATTERNS: RegExp[] = [
  /^\/api\/upload-sign(?:\/|$)/,
  /^\/api\/uploads\/discard(?:\/|$)/,
  /^\/api\/photos(?:\/|$)/,
  /^\/api\/projects\/[^/]+\/unit-assets(?:\/|$)/,
  /^\/api\/projects\/[^/]+\/watermark-assets(?:\/|$)/,
  /^\/api\/settings\/watermark\/logo(?:\/|$)/,
];

const SILENT_BACKGROUND_EXCLUSION_PATTERNS: RegExp[] = [
  /^\/api\/public\/visit(?:\/|$)/,
  /^\/api\/public\/(?:project|catalog)\/.*maps-request(?:\/|$)/,
  /^\/api\/notifications\/read(?:\/|$)/,
  /^\/api\/push\/subscribe(?:\/|$)/,
  /^\/api\/realtime(?:\/|$)/,
];

const TRACKED_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);

function readHeaderCaseInsensitive(
  headers: HeadersInit | undefined,
  targetName: string
): string | null {
  if (!headers) return null;
  const lowerTarget = targetName.toLowerCase();

  if (typeof Headers !== "undefined" && headers instanceof Headers) {
    return headers.get(lowerTarget);
  }
  if (Array.isArray(headers)) {
    for (const entry of headers) {
      if (entry[0]?.toLowerCase() === lowerTarget) {
        return entry[1] ?? null;
      }
    }
    return null;
  }
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === lowerTarget) {
      return typeof value === "string" ? value : null;
    }
  }
  return null;
}

export function shouldTrackFetchForGlobalLoader(
  inputUrl: string,
  method = "GET",
  headers?: HeadersInit,
  origin = "http://localhost"
): boolean {
  const upperMethod = method.toUpperCase();
  if (!TRACKED_METHODS.has(upperMethod)) {
    return false;
  }

  let parsed: URL;
  let base: URL;
  try {
    base = new URL(origin);
    parsed = new URL(inputUrl, base);
  } catch {
    return false;
  }

  if (parsed.origin !== base.origin) {
    return false;
  }

  if (!parsed.pathname.startsWith("/api/")) {
    return false;
  }

  const skipHeader = readHeaderCaseInsensitive(headers, "x-skip-global-loader");
  if (skipHeader === "1" || skipHeader?.toLowerCase() === "true") {
    return false;
  }

  for (const pattern of PHOTO_UPLOAD_EXCLUSION_PATTERNS) {
    if (pattern.test(parsed.pathname)) {
      return false;
    }
  }

  for (const pattern of SILENT_BACKGROUND_EXCLUSION_PATTERNS) {
    if (pattern.test(parsed.pathname)) {
      return false;
    }
  }

  return true;
}

export function resolveFetchLoadingLabel(
  pathname: string,
  method = "POST"
): string {
  const upperMethod = method.toUpperCase();

  if (pathname.startsWith("/api/export/google-sheet")) {
    return "Mengekspor ke Google Sheet...";
  }
  if (/^\/api\/projects\/[^/]+\/brochure/.test(pathname)) {
    return "Menyimpan brosur...";
  }
  if (
    pathname.startsWith("/api/catalog/public-share") ||
    /^\/api\/projects\/[^/]+\/public-share/.test(pathname)
  ) {
    return "Menyiapkan tautan publik...";
  }
  if (/^\/api\/units\/[^/]+\/(sold|undo-sold)/.test(pathname)) {
    return "Memperbarui status unit...";
  }
  if (
    pathname.startsWith("/api/units") ||
    /^\/api\/projects\/[^/]+\/units/.test(pathname)
  ) {
    return upperMethod === "DELETE"
      ? "Menghapus unit..."
      : "Menyimpan data unit...";
  }
  if (pathname.startsWith("/api/projects")) {
    return upperMethod === "DELETE"
      ? "Menghapus properti..."
      : "Menyimpan data properti...";
  }
  if (pathname.startsWith("/api/developers")) {
    return upperMethod === "DELETE"
      ? "Menghapus developer..."
      : "Menyimpan data developer...";
  }
  if (pathname.startsWith("/api/auth")) {
    return "Memverifikasi akun...";
  }
  if (
    pathname.startsWith("/api/settings") ||
    pathname.startsWith("/api/profile")
  ) {
    return "Menyimpan pengaturan...";
  }
  return "Memproses...";
}

export function resolveNavigationLoadingLabel(targetPathname: string): string {
  const path = targetPathname || "/";

  if (path.startsWith("/brosur/") || /\/brosur\/?$/.test(path)) {
    return "Menyiapkan brosur...";
  }
  if (/^\/perumahan\/baru(?:\/|$)/.test(path)) {
    return "Menyiapkan form properti...";
  }
  if (/\/foto\/?$/.test(path)) {
    return "Membuka galeri foto...";
  }
  if (/\/unit(?:\/|$)/.test(path) || path.startsWith("/unit/")) {
    return "Membuka daftar unit...";
  }
  if (
    /^\/katalog\/[^/]+\/perumahan\/[^/]+/.test(path) ||
    path.startsWith("/publik/") ||
    /^\/perumahan\/[^/]+\/?$/.test(path)
  ) {
    return "Membuka detail properti...";
  }
  if (path === "/" || path.startsWith("/katalog/")) {
    return "Membuka katalog properti...";
  }
  if (path.startsWith("/developer")) {
    return "Membuka daftar developer...";
  }
  if (path.startsWith("/riwayat")) {
    return "Membuka riwayat...";
  }
  if (path.startsWith("/notifikasi")) {
    return "Membuka notifikasi...";
  }
  if (path.startsWith("/pengunjung")) {
    return "Membuka data pengunjung...";
  }
  if (path.startsWith("/pengaturan")) {
    return "Membuka pengaturan...";
  }
  return "Memuat halaman...";
}

export interface AnchorClickCheckOptions {
  target?: string | null;
  hasDownload?: boolean;
  hasNoLoader?: boolean;
  metaKey?: boolean;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  button?: number;
  defaultPrevented?: boolean;
}

export type OverlayHoldPhase = "idle" | "coalescing" | "closing";
export type OverlayDisplayPhase = "hidden" | "open" | "closing";

export const OVERLAY_HIDE_COALESCE_MS = 80;
export const OVERLAY_EXIT_FADE_MS = 180;

export function resolveOverlayDisplayPhase(
  rawLoading: boolean,
  holdPhase: OverlayHoldPhase
): OverlayDisplayPhase {
  if (rawLoading) return "open";
  if (holdPhase === "coalescing") return "open";
  if (holdPhase === "closing") return "closing";
  return "hidden";
}

export function isOverlayBlockingEntrance(
  displayPhase: OverlayDisplayPhase
): boolean {
  return displayPhase === "open";
}

export function isNavigableInternalUrl(
  rawHref: string | null,
  currentHref: string,
  opts: AnchorClickCheckOptions = {}
): { navigable: boolean; targetPathname: string } {
  const none = { navigable: false, targetPathname: "" };
  if (!rawHref) return none;
  if (opts.defaultPrevented) return none;
  if (opts.button !== undefined && opts.button !== 0) return none;
  if (opts.metaKey || opts.ctrlKey || opts.shiftKey || opts.altKey) return none;
  if (opts.hasDownload || opts.hasNoLoader) return none;

  const target = (opts.target ?? "").trim().toLowerCase();
  if (target && target !== "_self") return none;

  const trimmed = rawHref.trim();
  if (
    !trimmed ||
    trimmed.startsWith("#") ||
    /^(mailto:|tel:|javascript:|data:|blob:)/i.test(trimmed)
  ) {
    return none;
  }

  let currentUrl: URL;
  let targetUrl: URL;
  try {
    currentUrl = new URL(currentHref);
    targetUrl = new URL(trimmed, currentUrl);
  } catch {
    return none;
  }

  if (targetUrl.origin !== currentUrl.origin) {
    return none;
  }

  if (
    targetUrl.pathname === currentUrl.pathname &&
    targetUrl.search === currentUrl.search
  ) {
    return none;
  }

  return { navigable: true, targetPathname: targetUrl.pathname };
}
