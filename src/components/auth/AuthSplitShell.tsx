"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import {
  LayoutGroup,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "motion/react";
import { ArrowLeft } from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { LoginForm } from "@/components/auth/LoginForm";
import { RegisterForm } from "@/components/auth/RegisterForm";
import {
  SCROLL_REVEAL_EASE,
  SCROLL_REVEAL_HERO_DURATION,
  SCROLL_REVEAL_SCALE,
  SCROLL_REVEAL_Y,
  SplitWordsHeading,
} from "@/components/motion";
import { ThemeToggle } from "@/components/theme/ThemeToggle";

export type AuthMode = "login" | "register" | "forgot" | "reset";

const AUTH_COPY: Record<
  AuthMode,
  {
    formTitle: string;
    formSubtitle: string;
    heroHeadline: string;
    heroDescription: string;
  }
> = {
  login: {
    formTitle: "Selamat Datang Kembali",
    formSubtitle:
      "Masuk dengan akun sales untuk mengelola data perumahan, stok unit perum, dan jalur MCP pribadi.",
    heroHeadline:
      "Satu sumber data perumahan dan unit perum untuk seluruh tim sales.",
    heroDescription:
      "Catat developer, kelompok unit per blok, harga, foto lapangan, dan bagikan ringkasan ke agent AI melalui jalur MCP read-only.",
  },
  register: {
    formTitle: "Buat Akun Sales Baru",
    formSubtitle:
      "Nama Anda tercatat pada riwayat input, pembaruan stok unit, dan URL MCP pribadi.",
    heroHeadline:
      "Setiap sales memiliki jalur katalog dan API key MCP pribadi.",
    heroDescription:
      "Daftarkan akun tim Anda agar seluruh pembaruan unit perum dan foto lapangan tetap sinkron dalam satu katalog bersama.",
  },
  forgot: {
    formTitle: "Lupa Password Akun",
    formSubtitle:
      "Masukkan email akun Anda untuk menerima tautan reset password sekali pakai.",
    heroHeadline:
      "Pulihkan akses akun tim dengan aman tanpa mengganti data katalog.",
    heroDescription:
      "Tautan reset berlaku selama 1 jam dan hanya dapat dipakai satu kali. Sesi lama akan dicabut otomatis setelah password diperbarui.",
  },
  reset: {
    formTitle: "Buat Password Baru",
    formSubtitle:
      "Masukkan password baru minimal 8 karakter untuk mengamankan kembali akun Anda.",
    heroHeadline:
      "Satu langkah lagi untuk kembali mengelola katalog perumahan.",
    heroDescription:
      "Setelah password diperbarui, semua sesi login sebelumnya akan keluar otomatis agar akun Anda tetap aman.",
  },
};

export function AuthFormStage({
  mode,
  children,
}: {
  mode: AuthMode;
  children: ReactNode;
}) {
  const { formTitle, formSubtitle } = AUTH_COPY[mode];
  const reduced = useReducedMotion();

  return (
    <motion.div
      key={mode}
      className="flex flex-col gap-3.5"
      data-vk-scroll-reveal=""
      style={reduced ? undefined : { willChange: "transform, opacity" }}
      initial={reduced ? false : { opacity: 0, y: -22 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        reduced
          ? { duration: 0 }
          : { duration: 0.72, ease: SCROLL_REVEAL_EASE }
      }
    >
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
  );
}

interface AuthSplitShellProps {
  children: ReactNode;
}

export function AuthSplitShell({ children }: AuthSplitShellProps) {
  const pathname = usePathname();
  const routeMode: AuthMode = pathname?.startsWith("/daftar")
    ? "register"
    : pathname?.startsWith("/lupa-password")
      ? "forgot"
      : pathname?.startsWith("/reset-password")
        ? "reset"
        : "login";

  const [overrideState, setOverrideState] = useState<{
    route: AuthMode;
    mode: "login" | "register";
  } | null>(null);

  const mode: AuthMode =
    routeMode === "login" || routeMode === "register"
      ? overrideState?.route === routeMode
        ? overrideState.mode
        : routeMode
      : routeMode;

  const switchAuthMode = useCallback(
    (nextMode: "login" | "register") => {
      if (mode === nextMode) return;
      setOverrideState({ route: routeMode, mode: nextMode });
      if (typeof window !== "undefined") {
        const nextPath = nextMode === "register" ? "/daftar" : "/masuk";
        if (window.location.pathname !== nextPath) {
          window.history.pushState(null, "", nextPath);
        }
      }
    },
    [mode, routeMode]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handlePopState = () => {
      const path = window.location.pathname;
      if (path.startsWith("/daftar")) {
        setOverrideState({ route: routeMode, mode: "register" });
      } else if (path.startsWith("/masuk")) {
        setOverrideState({ route: routeMode, mode: "login" });
      } else {
        setOverrideState(null);
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [routeMode]);

  const showModeSwitcher = mode === "login" || mode === "register";
  const { heroHeadline, heroDescription } = AUTH_COPY[mode];
  const reduced = useReducedMotion();
  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);
  const rotateX = useSpring(rawRotateX, { stiffness: 180, damping: 22, mass: 0.6 });
  const rotateY = useSpring(rawRotateY, { stiffness: 180, damping: 22, mass: 0.6 });

  function handleHousePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (reduced) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = (event.clientX - rect.left) / rect.width - 0.5;
    const py = (event.clientY - rect.top) / rect.height - 0.5;
    rawRotateY.set(px * 10);
    rawRotateX.set(-py * 10);
  }

  function handleHousePointerLeave() {
    rawRotateX.set(0);
    rawRotateY.set(0);
  }

  return (
    <main className="dp-auth-shell">
      <aside className="dp-auth-hero" aria-label="Ringkasan aplikasi 4Dimensi Properti">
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
          <motion.div
            className="w-full max-w-[460px] select-none"
            data-vk-scroll-reveal=""
            initial={
              reduced
                ? false
                : { opacity: 0, y: SCROLL_REVEAL_Y, scale: SCROLL_REVEAL_SCALE }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={
              reduced
                ? { duration: 0 }
                : {
                    duration: SCROLL_REVEAL_HERO_DURATION,
                    ease: SCROLL_REVEAL_EASE,
                  }
            }
            whileHover={reduced ? undefined : { y: -4 }}
            onPointerMove={handleHousePointerMove}
            onPointerLeave={handleHousePointerLeave}
            style={
              reduced
                ? undefined
                : {
                    rotateX,
                    rotateY,
                    transformPerspective: 900,
                  }
            }
          >
            <Image
              src="/images/auth-hero-house.png"
              alt="Visualisasi 3D rumah modern dua massa untuk katalog 4Dimensi Properti"
              width={997}
              height={539}
              loading="eager"
              fetchPriority="high"
              sizes="(min-width: 1024px) 460px, 100vw"
              className="block w-full h-auto pointer-events-none"
              style={{
                filter: "drop-shadow(0 24px 26px rgba(0, 0, 0, 0.48))",
              }}
            />
          </motion.div>

          <div key={mode} className="flex flex-col gap-2">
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

        <div className="dp-auth-form-wrap">
          {showModeSwitcher ? (
            <LayoutGroup id="auth-mode-switcher">
              <nav
                className="dp-auth-switcher"
                aria-label="Navigasi masuk atau daftar akun"
              >
                <Link
                  href="/masuk"
                  prefetch={true}
                  data-no-loader
                  onClick={(e) => {
                    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                      e.preventDefault();
                      switchAuthMode("login");
                    }
                  }}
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
                  prefetch={true}
                  data-no-loader
                  onClick={(e) => {
                    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                      e.preventDefault();
                      switchAuthMode("register");
                    }
                  }}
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
          ) : (
            <div>
              <Link
                href="/masuk"
                className="inline-flex items-center gap-1.5 text-sm font-semibold underline-offset-4 hover:underline py-2"
                style={{ color: "var(--vk-color-primary-text)" }}
              >
                <ArrowLeft size={16} aria-hidden="true" />
                <span>Kembali ke Masuk</span>
              </Link>
            </div>
          )}

          {mode === "login" ? (
            <AuthFormStage mode="login">
              <LoginForm
                onSwitchToRegister={() => switchAuthMode("register")}
              />
            </AuthFormStage>
          ) : mode === "register" ? (
            <AuthFormStage mode="register">
              <RegisterForm onSwitchToLogin={() => switchAuthMode("login")} />
            </AuthFormStage>
          ) : (
            children
          )}
        </div>
      </section>
    </main>
  );
}
