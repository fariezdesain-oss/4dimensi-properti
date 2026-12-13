"use client";

import { useSyncExternalStore } from "react";

export const OFFLINE_MUTATION_MESSAGE =
  "Koneksi internet terputus. Perubahan data hanya bisa dilakukan saat online. Input Anda tetap tersimpan di halaman ini.";

function subscribe(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getSnapshot() {
  return navigator.onLine;
}

function getServerSnapshot() {
  return true;
}

export function useOnlineStatus(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

