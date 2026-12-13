"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  Bell,
  Building2,
  Clock,
  LayoutGrid,
  Settings,
} from "lucide-react";
import { BrandLogo, BrandLogoMark } from "@/components/brand/BrandLogo";
import { SplitWordsHeading } from "@/components/motion";
import { OfflineBanner } from "@/components/pwa/OfflineBanner";

interface AppShellProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  backHref?: string;
  backLabel?: string;
  unreadNotifications?: number;
  hideMobileNav?: boolean;
  children: ReactNode;
}

export function AppShell({
  title,
  subtitle,
  actions,
  backHref,
  backLabel = "Kembali",
  unreadNotifications,
  hideMobileNav = false,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const [fetchedUnread, setFetchedUnread] = useState(0);

  useEffect(() => {
    if (unreadNotifications !== undefined) return;
    let cancelled = false;

    async function loadUnread() {
      try {
        const res = await fetch("/api/notifications?filter=unread", {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as { unreadCount?: number };
        if (!cancelled && typeof data.unreadCount === "number") {
          setFetchedUnread(data.unreadCount);
        }
      } catch {
        // Biarkan silent saat offline agar badge tetap aman
      }
    }

    void loadUnread();
    window.addEventListener("vk:notifications-updated", loadUnread);
    return () => {
      cancelled = true;
      window.removeEventListener("vk:notifications-updated", loadUnread);
    };
  }, [pathname, unreadNotifications]);

  const effectiveUnread = unreadNotifications ?? fetchedUnread;

  const isCatalogActive =
    pathname === "/" || pathname.startsWith("/perumahan");
  const isDeveloperActive = pathname.startsWith("/developer");
  const isHistoryActive = pathname.startsWith("/riwayat");
  const isSettingsActive =
    pathname.startsWith("/pengaturan") || pathname.startsWith("/notifikasi");

  return (
    <div className="bento-shell bento-shell--nav">
      <nav
        className={`bento-nav ${hideMobileNav ? "hidden lg:grid" : ""}`}
        aria-label="Navigasi utama"
      >
        <div className="bento-nav-brand">
          <Link href="/" className="no-underline">
            <BrandLogo size={30} />
          </Link>
        </div>

        <span className="bento-nav-group">Katalog</span>
        <Link
          href="/"
          className="bento-nav-item"
          aria-current={isCatalogActive ? "page" : undefined}
        >
          <LayoutGrid aria-hidden="true" />
          <span>Perumahan</span>
        </Link>
        <Link
          href="/developer"
          className="bento-nav-item"
          aria-current={isDeveloperActive ? "page" : undefined}
        >
          <Building2 aria-hidden="true" />
          <span>Developer</span>
        </Link>
        <Link
          href="/riwayat"
          className="bento-nav-item"
          aria-current={isHistoryActive ? "page" : undefined}
        >
          <Clock aria-hidden="true" />
          <span>Riwayat</span>
        </Link>

        <span className="bento-nav-group">Akun</span>
        <Link
          href="/pengaturan"
          className="bento-nav-item"
          aria-current={isSettingsActive ? "page" : undefined}
        >
          <Settings aria-hidden="true" />
          <span>Pengaturan</span>
        </Link>
      </nav>

      <header className="bento-topbar">
        {backHref ? (
          <Link
            href={backHref}
            className="vk-btn vk-btn--icon no-print"
            aria-label={backLabel}
          >
            <ArrowLeft aria-hidden="true" />
          </Link>
        ) : (
          <Link
            href="/"
            className="no-print shrink-0 lg:hidden"
            aria-label="Beranda Data Properti"
          >
            <BrandLogoMark size={34} />
          </Link>
        )}

        <div className="min-w-0">
          <SplitWordsHeading text={title} as="h1" className="bento-topbar-title" />
          {subtitle ? <p className="bento-topbar-sub">{subtitle}</p> : null}
        </div>

        <div className="bento-topbar-actions no-print">
          <Link
            href="/notifikasi"
            className="vk-btn vk-btn--icon relative"
            aria-label="Buka notifikasi stok dan terjual"
          >
            <Bell aria-hidden="true" />
            {effectiveUnread > 0 ? (
              <span
                className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: "var(--vk-color-accent)" }}
                aria-label={`${effectiveUnread} notifikasi belum dibaca`}
              />
            ) : null}
          </Link>
          {actions}
        </div>
      </header>

      <OfflineBanner />

      <main className="bento-main">{children}</main>
    </div>
  );
}

