"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { SplitWordsHeading } from "@/components/motion";
import { ThemeToggle } from "@/components/theme/ThemeToggle";

interface AuthSplitShellProps {
  mode: "login" | "register";
  formTitle: string;
  formSubtitle: string;
  heroHeadline: string;
  heroDescription: string;
  children: ReactNode;
}

export function AuthSplitShell({
  mode,
  formTitle,
  formSubtitle,
  heroHeadline,
  heroDescription,
  children,
}: AuthSplitShellProps) {
  const reduced = useReducedMotion();

  return (
    <main className="dp-auth-shell">
      <aside className="dp-auth-hero" aria-label="Ringkasan aplikasi Data Properti">
        <div className="flex items-center justify-between gap-3">
          <BrandLogo size={36} inverted />
          <span
            className="rounded-full px-3 py-1 text-xs font-semibold"
            style={{
              background: "rgba(245, 242, 236, 0.1)",
              border: "1px solid rgba(245, 242, 236, 0.16)",
              color: "#E6BC73",
            }}
          >
            Katalog Tim Sales
          </span>
        </div>

        <div className="my-auto max-w-[480px] py-3 flex flex-col gap-4">
          <svg
            viewBox="0 0 360 165"
            width={360}
            height={165}
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className="w-full max-w-[460px] h-auto"
          >
            <path
              d="M20 148H340"
              stroke="rgba(245, 242, 236, 0.25)"
              strokeWidth="1.8"
            />
            <path
              d="M40 148V72L116 28L192 72V148"
              stroke="#F5F2EC"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <path
              d="M176 148V52H308V148"
              stroke="#C89B54"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <rect
              x="97"
              y="92"
              width="38"
              height="56"
              stroke="#6EE7B7"
              strokeWidth="2"
            />
            <rect
              x="212"
              y="76"
              width="60"
              height="26"
              rx="5"
              fill="rgba(110, 231, 183, 0.16)"
              stroke="#6EE7B7"
              strokeWidth="1.5"
            />
            <line
              x1="212"
              y1="118"
              x2="272"
              y2="118"
              stroke="rgba(245, 242, 236, 0.35)"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </svg>

          <div className="flex flex-col gap-2">
            <SplitWordsHeading
              text={heroHeadline}
              as="h2"
              className="bento-topbar-title !text-[22px] !leading-[1.2] !m-0 !text-[#FAF8F5] !whitespace-normal"
              y={10}
              duration={0.38}
              stagger={0.03}
            />
            <p
              style={{
                margin: 0,
                fontSize: "13px",
                lineHeight: 1.55,
                color: "#C7D4CC",
              }}
            >
              {heroDescription}
            </p>
          </div>
        </div>

        <div
          className="flex flex-wrap items-center justify-between gap-4 pt-3.5 text-xs"
          style={{
            borderTop: "1px solid rgba(245, 242, 236, 0.12)",
            color: "#C7D4CC",
          }}
        >
          <span>Sinkronisasi Stok Tim Real-Time</span>
          <span>Jalur MCP Read-Only per Akun</span>
        </div>
      </aside>

      <section className="dp-auth-panel">
        <header className="dp-auth-topbar">
          <div className="dp-auth-topbar-brand">
            <BrandLogo size={30} />
          </div>
          <ThemeToggle />
        </header>

        <motion.div
          className="dp-auth-form-wrap"
          initial={reduced ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={
            reduced
              ? { duration: 0 }
              : { duration: 0.32, ease: [0.22, 1, 0.36, 1] }
          }
        >
          <LayoutGroup id="auth-mode-switcher">
            <nav
              className="dp-auth-switcher"
              aria-label="Navigasi masuk atau daftar akun"
            >
              <Link
                href="/masuk"
                className="dp-auth-switcher-item"
                aria-current={mode === "login" ? "page" : undefined}
              >
                {mode === "login" ? (
                  <motion.span
                    layoutId="auth-mode-pill"
                    className="dp-auth-switcher-pill"
                    transition={
                      reduced
                        ? { duration: 0 }
                        : { type: "spring", stiffness: 460, damping: 34 }
                    }
                    aria-hidden="true"
                  />
                ) : null}
                <span className="dp-auth-switcher-label">Masuk</span>
              </Link>
              <Link
                href="/daftar"
                className="dp-auth-switcher-item"
                aria-current={mode === "register" ? "page" : undefined}
              >
                {mode === "register" ? (
                  <motion.span
                    layoutId="auth-mode-pill"
                    className="dp-auth-switcher-pill"
                    transition={
                      reduced
                        ? { duration: 0 }
                        : { type: "spring", stiffness: 460, damping: 34 }
                    }
                    aria-hidden="true"
                  />
                ) : null}
                <span className="dp-auth-switcher-label">Daftar Akun</span>
              </Link>
            </nav>
          </LayoutGroup>

          <div className="flex flex-col gap-1">
            <h1 className="bento-tile-title !text-[22px] lg:!text-[21px] !leading-[1.2]">
              {formTitle}
            </h1>
            <p className="bento-muted" style={{ fontSize: "13px" }}>
              {formSubtitle}
            </p>
          </div>

          {children}
        </motion.div>
      </section>
    </main>
  );
}
