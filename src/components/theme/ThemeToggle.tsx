"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

type ThemeMode = "light" | "dark";

function subscribeTheme(callback: () => void) {
  window.addEventListener("dp-theme-change", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("dp-theme-change", callback);
    window.removeEventListener("storage", callback);
  };
}

function getThemeSnapshot(): ThemeMode {
  if (typeof document === "undefined") return "light";
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function getThemeServerSnapshot(): ThemeMode {
  return "light";
}

export function ThemeToggle({
  className = "vk-btn vk-btn--icon no-print",
}: {
  className?: string;
} = {}) {
  const theme = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getThemeServerSnapshot
  );

  const isDark = theme === "dark";

  function handleToggle() {
    const next: ThemeMode = isDark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("dp-theme", next);
    } catch {
      // Abaikan bila penyimpanan lokal dibatasi browser
    }
    window.dispatchEvent(new Event("dp-theme-change"));
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      className={className}
      aria-label={isDark ? "Aktifkan mode terang" : "Aktifkan mode gelap"}
      aria-pressed={isDark}
      title={isDark ? "Mode Terang" : "Mode Gelap"}
    >
      {isDark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
    </button>
  );
}
