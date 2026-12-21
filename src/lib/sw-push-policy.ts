import { isPublicOrAuthPath } from "@/lib/public-paths";

export interface PushClientVisibility {
  visibilityState?: DocumentVisibilityState;
  focused?: boolean;
}

/**
 * Menentukan apakah URL client Service Worker termasuk aplikasi internal tim sales
 * (bukan halaman publik `/katalog`, `/publik`, `/brosur`, maupun halaman auth/offline).
 */
export function isInternalAppClientUrl(rawUrl: string | undefined): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl, "http://localhost");
    return !isPublicOrAuthPath(parsed.pathname);
  } catch {
    return false;
  }
}

export function filterInternalAppClients<T extends { url?: string }>(
  clients: readonly T[]
): T[] {
  return clients.filter((client) => isInternalAppClientUrl(client.url));
}

/**
 * Menentukan apakah suara default OS pada notifikasi push harus dibungkam (`silent: true`).
 * Saat ada jendela/tab PWA yang sedang terbuka atau fokus, suara asli program yang diputar
 * di halaman agar tidak bertabrakan dengan suara default perangkat.
 */
export function shouldSilenceSystemPush(
  clients: readonly PushClientVisibility[]
): boolean {
  return clients.some(
    (client) =>
      client.visibilityState === "visible" || client.focused === true
  );
}

