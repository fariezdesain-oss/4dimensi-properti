export const PUBLIC_SHARE_PREFIXES = ["/katalog", "/publik", "/brosur"] as const;

export const NON_INTERNAL_CLIENT_PREFIXES = [
  ...PUBLIC_SHARE_PREFIXES,
  "/masuk",
  "/daftar",
  "/lupa-password",
  "/reset-password",
  "/offline",
  "/menunggu-persetujuan",
] as const;

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function isPublicSharePath(pathname: string): boolean {
  return PUBLIC_SHARE_PREFIXES.some((prefix) =>
    matchesPrefix(pathname, prefix)
  );
}

export function isPublicApiPath(pathname: string): boolean {
  return pathname === "/api/public" || pathname.startsWith("/api/public/");
}

export function isPublicOrAuthPath(pathname: string): boolean {
  return NON_INTERNAL_CLIENT_PREFIXES.some((prefix) =>
    matchesPrefix(pathname, prefix)
  );
}
