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
 * Hanya dibungkam saat ada jendela/tab internal yang benar-benar terlihat DAN fokus di layar;
 * kapan pun aplikasi di latar belakang, tab tidak fokus, atau layar HP terkunci, suara OS tetap aktif.
 */
export function shouldSilenceSystemPush(
  clients: readonly PushClientVisibility[]
): boolean {
  return clients.some(
    (client) =>
      client.visibilityState === "visible" && client.focused === true
  );
}

