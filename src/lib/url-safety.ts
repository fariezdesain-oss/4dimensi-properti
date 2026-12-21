const ALLOWED_EXTERNAL_PROTOCOLS = new Set(["http:", "https:"]);

/**
 * Memastikan URL eksternal hanya menggunakan protokol aman (`http:` / `https:`)
 * untuk mencegah Stored XSS atau navigasi berbahaya seperti `javascript:` / `data:`.
 */
export function sanitizeExternalHttpUrl(
  raw: string | null | undefined
): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (!ALLOWED_EXTERNAL_PROTOCOLS.has(parsed.protocol)) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function sanitizeWebsiteDisplayUrl(
  raw: string | null | undefined
): string | null {
  return sanitizeExternalHttpUrl(raw);
}
