"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink, Lock } from "lucide-react";
import { isStandalonePwa, openInExternalBrowser } from "@/lib/external-browser";

/**
 * Menampilkan bilah alamat web (seperti Chrome Custom Tab) ketika halaman link publik
 * (`/katalog/*`, `/publik/*`, `/brosur/*`) dibuka di dalam jendela PWA standalone
 * (mis. iOS atau perangkat yang tidak membuka Chrome Custom Tab otomatis),
 * sehingga alamat URL situs selalu terlihat jelas beserta tombol Salin & Buka di Browser.
 */
export function PublicPwaAddressBar() {
  const pathname = usePathname() ?? "";
  const [info, setInfo] = useState<{
    show: boolean;
    displayUrl: string;
    fullUrl: string;
  }>({ show: false, displayUrl: "", fullUrl: "" });
  const [copied, setCopied] = useState(false);
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const standalone = isStandalonePwa(window);
    const fullUrl = window.location.href;
    const displayUrl = `${window.location.host}${pathname}`;
    const timer = window.setTimeout(() => {
      setInfo({ show: standalone, displayUrl, fullUrl });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const el = barRef.current;
    if (!info.show || !el) {
      document.documentElement.style.removeProperty("--dp-pwa-bar-h");
      return;
    }

    const updateHeight = () => {
      const height = Math.ceil(el.getBoundingClientRect().height);
      if (height > 0) {
        document.documentElement.style.setProperty(
          "--dp-pwa-bar-h",
          `${height}px`
        );
      }
    };

    updateHeight();

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(updateHeight);
      observer.observe(el);
    }

    return () => {
      observer?.disconnect();
      document.documentElement.style.removeProperty("--dp-pwa-bar-h");
    };
  }, [info.show]);

  if (!info.show || !info.displayUrl) {
    return null;
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Abaikan bila clipboard ditolak browser
    }
  }

  return (
    <div
      ref={barRef}
      className="no-print sticky top-0 z-40 w-full border-b border-white/10 bg-[#182720] text-[#F5F2EC] [transform:translate3d(0,0,0)] [backface-visibility:hidden]"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
      aria-label="Alamat web tautan publik"
    >
      <div className="mx-auto flex min-h-[42px] w-full max-w-[1180px] items-center gap-2 px-3">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[12px]">
          <Lock
            size={12}
            className="shrink-0 text-[#86E5BE]"
            aria-hidden="true"
          />
          <span className="truncate font-mono tracking-tight">
            {info.displayUrl}
          </span>
        </div>

        <button
          type="button"
          onClick={() => void handleCopy()}
          className="dp-pub-motion-btn inline-flex h-[32px] shrink-0 items-center gap-1 rounded-full bg-white/10 px-2.5 text-[11.5px] font-semibold text-[#F5F2EC] hover:bg-white/20 cursor-pointer"
          aria-label="Salin alamat web"
        >
          {copied ? (
            <Check size={13} aria-hidden="true" />
          ) : (
            <Copy size={13} aria-hidden="true" />
          )}
          <span>{copied ? "Tersalin" : "Salin"}</span>
        </button>

        <button
          type="button"
          onClick={() => openInExternalBrowser(window.location.href)}
          className="dp-pub-motion-btn dp-pub-icon-diag inline-flex h-[32px] shrink-0 items-center gap-1 rounded-full bg-white/10 px-2.5 text-[11.5px] font-semibold text-[#F5F2EC] hover:bg-white/20 cursor-pointer"
          aria-label="Buka di browser perangkat"
        >
          <ExternalLink size={13} aria-hidden="true" />
          <span className="hidden sm:inline">Browser</span>
        </button>
      </div>
    </div>
  );
}
