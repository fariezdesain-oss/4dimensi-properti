"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode } from "react";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import {
  ArrowLeft,
  Bell,
  Building2,
  Clock,
  LayoutGrid,
  Settings,
  Users,
} from "lucide-react";
import { BrandLogo, BrandLogoMark } from "@/components/brand/BrandLogo";
import { useGlobalLoading } from "@/components/loading/GlobalLoadingProvider";
import { ScrollReveal, SplitWordsHeading } from "@/components/motion";
import { useNotificationUnreadCount } from "@/components/pwa/NotificationRealtimeBridge";
import { OfflineBanner } from "@/components/pwa/OfflineBanner";
import { ThemeToggle } from "@/components/theme/ThemeToggle";

interface AppShellProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  backHref?: string;
  backLabel?: string;
  unreadNotifications?: number;
  hideMobileNav?: boolean;
  hideMobileActions?: boolean;
  hasMobileFab?: boolean;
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
  hideMobileActions = false,
  hasMobileFab = false,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const globalLoading = useGlobalLoading();
  const effectivePathname = globalLoading?.pendingPathname ?? pathname;
  const reduced = useReducedMotion();
  const contextUnread = useNotificationUnreadCount();
  const effectiveUnread = unreadNotifications ?? contextUnread;

  const isCatalogActive =
    effectivePathname === "/" || effectivePathname.startsWith("/perumahan");
  const isDeveloperActive = effectivePathname.startsWith("/developer");
  const isHistoryActive = effectivePathname.startsWith("/riwayat");
  const isVisitorsActive = effectivePathname.startsWith("/pengunjung");
  const isSettingsActive =
    effectivePathname.startsWith("/pengaturan") ||
    effectivePathname.startsWith("/notifikasi");

  const navItems = [
    {
      href: "/",
      label: "Properti",
      active: isCatalogActive,
      group: "Katalog",
      icon: <LayoutGrid aria-hidden="true" />,
    },
    {
      href: "/developer",
      label: "Developer",
      active: isDeveloperActive,
      group: null,
      icon: <Building2 aria-hidden="true" />,
    },
    {
      href: "/riwayat",
      label: "Riwayat",
      active: isHistoryActive,
      group: null,
      icon: <Clock aria-hidden="true" />,
    },
    {
      href: "/pengaturan",
      label: "Pengaturan",
      active: isSettingsActive,
      group: "Akun",
      icon: <Settings aria-hidden="true" />,
    },
  ];

  return (
    <div className="bento-shell bento-shell--nav">
      <nav
        className={`bento-nav ${hideMobileNav ? "hidden lg:grid" : ""}`}
        aria-label="Navigasi utama"
      >
        <div className="bento-nav-brand">
          <Link href="/" className="block max-w-full min-w-0 no-underline">
            <BrandLogo size={32} stacked />
          </Link>
        </div>

        <LayoutGroup id="app-nav">
          {navItems.map((item) => (
            <div key={item.href} className="contents">
              {item.group ? (
                <span className="bento-nav-group">{item.group}</span>
              ) : null}
              <Link
                href={item.href}
                className="bento-nav-item"
                aria-current={item.active ? "page" : undefined}
              >
                {item.active ? (
                  <motion.span
                    layoutId="app-nav-active-pill"
                    className="bento-nav-pill"
                    transition={
                      reduced
                        ? { duration: 0 }
                        : { type: "spring", stiffness: 460, damping: 34 }
                    }
                    aria-hidden="true"
                  />
                ) : null}
                <span className="bento-nav-item-content">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
              </Link>
            </div>
          ))}
        </LayoutGroup>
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
            aria-label="Beranda 4Dimensi Properti"
          >
            <BrandLogoMark size={32} />
          </Link>
        )}

        <div className="min-w-0 flex-1 lg:min-w-[140px]">
          <SplitWordsHeading text={title} as="h1" className="bento-topbar-title" />
          {subtitle ? <p className="bento-topbar-sub">{subtitle}</p> : null}
        </div>

        <div className="bento-topbar-actions no-print">
          <ThemeToggle />
          <Link
            href="/pengunjung"
            className={`vk-btn vk-btn--icon relative${isVisitorsActive ? " vk-btn--primary" : ""}`}
            aria-label="Buka data pengunjung link publik"
            aria-current={isVisitorsActive ? "page" : undefined}
            title="Pengunjung Link Publik"
          >
            <Users aria-hidden="true" />
          </Link>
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
          {actions ? (
            <div className="hidden lg:flex lg:flex-wrap lg:items-center lg:justify-end lg:gap-1.5">
              {actions}
            </div>
          ) : null}
        </div>
      </header>

      <OfflineBanner />

      <main className={`bento-main${hasMobileFab ? " bento-main--with-fab" : ""}`}>
        {subtitle || (actions && !hideMobileActions) ? (
          <ScrollReveal className="no-print lg:hidden">
            {subtitle ? <p className="bento-mobile-sub">{subtitle}</p> : null}
            {actions && !hideMobileActions ? (
              <div className="bento-page-actions">{actions}</div>
            ) : null}
          </ScrollReveal>
        ) : null}
        {children}
      </main>
    </div>
  );
}
