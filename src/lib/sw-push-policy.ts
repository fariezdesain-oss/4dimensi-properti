export interface PushClientVisibility {
  visibilityState?: DocumentVisibilityState;
  focused?: boolean;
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

