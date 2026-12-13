"use client";

import { WifiOff } from "lucide-react";
import { useOnlineStatus } from "@/lib/use-online-status";

export function OfflineBanner() {
  const isOnline = useOnlineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div
      className="no-print mx-auto w-full max-w-[1240px] px-4 pt-3 lg:px-6"
      role="status"
      aria-live="polite"
    >
      <div className="bento-banner bento-banner--warn">
        <WifiOff size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
        <span>
          Mode offline aktif. Anda hanya dapat membaca data yang sudah pernah dimuat. Aksi
          simpan, ubah, dan terjual memerlukan koneksi internet.
        </span>
      </div>
    </div>
  );
}

