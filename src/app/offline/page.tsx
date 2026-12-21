"use client";

import { RefreshCw, WifiOff } from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { RevealCard, SplitWordsHeading } from "@/components/motion";

export default function OfflinePage() {
  return (
    <div className="bento-auth">
      <div className="w-full max-w-lg">
        <RevealCard className="bento-tile">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <BrandLogo size={30} />
            <span className="bento-badge bento-badge--warn">
              <WifiOff size={16} aria-hidden="true" />
              <span>Sedang Offline</span>
            </span>
          </div>

          <SplitWordsHeading
            text="Koneksi Internet Terputus"
            as="h1"
            className="bento-tile-title text-2xl"
          />

          <p className="bento-muted">
            Halaman ini belum tersimpan di cache perangkat. Anda masih bisa membuka katalog
            perumahan atau detail unit yang sebelumnya pernah diakses, atau muat ulang saat
            sinyal sudah kembali stabil.
          </p>

          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="vk-btn vk-btn--primary vk-btn--lg flex-1"
            >
              <RefreshCw size={18} aria-hidden="true" />
              <span>Muat Ulang</span>
            </button>
            <button
              type="button"
              onClick={() => window.history.back()}
              className="vk-btn vk-btn--lg flex-1"
            >
              <span>Kembali</span>
            </button>
          </div>
        </RevealCard>
      </div>
    </div>
  );
}

