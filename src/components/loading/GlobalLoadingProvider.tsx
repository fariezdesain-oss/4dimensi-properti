"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { BrandLogoOverlay } from "@/components/loading/BrandLogoLoader";
import {
  GlobalLoadingContext,
  useEntranceReady,
  useGlobalLoading,
  usePageLoading,
  type GlobalLoadingContextValue,
} from "@/components/loading/loading-context";
import {
  isNavigableInternalUrl,
  isOverlayBlockingEntrance,
  OVERLAY_EXIT_FADE_MS,
  OVERLAY_HIDE_COALESCE_MS,
  resolveFetchLoadingLabel,
  resolveNavigationLoadingLabel,
  resolveOverlayDisplayPhase,
  shouldTrackFetchForGlobalLoader,
  type OverlayHoldPhase,
} from "@/lib/global-loader";

const NAV_SAFETY_TIMEOUT_MS = 10_000;
const FETCH_DELAY_MS = 120;

function SearchParamsResetWatcher({ onChange }: { onChange: () => void }) {
  const searchParams = useSearchParams();
  const searchKey = searchParams?.toString() ?? "";
  const prevSearchRef = useRef(searchKey);

  useEffect(() => {
    if (prevSearchRef.current === searchKey) return;
    prevSearchRef.current = searchKey;
    const timer = window.setTimeout(onChange, 0);
    return () => window.clearTimeout(timer);
  }, [searchKey, onChange]);

  return null;
}

export function GlobalLoadingProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  const prevPathnameRef = useRef(pathname);

  const [navState, setNavState] = useState<{
    active: boolean;
    label: string;
    originPathname: string | null;
    targetPathname: string | null;
  }>({
    active: false,
    label: "Memuat halaman...",
    originPathname: null,
    targetPathname: null,
  });
  const [fetchState, setFetchState] = useState<{
    active: boolean;
    label: string;
  }>({
    active: false,
    label: "Memproses...",
  });
  const [tasks, setTasks] = useState<Array<{ id: string; label: string }>>([]);
  const [holdPhase, setHoldPhase] = useState<OverlayHoldPhase>("idle");
  const [stableLabel, setStableLabel] = useState("Memuat halaman...");

  const navSafetyTimerRef = useRef<number | null>(null);
  const fetchDelayTimerRef = useRef<number | null>(null);
  const activeFetchCountRef = useRef(0);
  const latestFetchLabelRef = useRef("Memproses...");

  const clearNavState = useCallback(() => {
    if (navSafetyTimerRef.current !== null) {
      window.clearTimeout(navSafetyTimerRef.current);
      navSafetyTimerRef.current = null;
    }
    setNavState((prev) => (prev.active ? { ...prev, active: false, originPathname: null, targetPathname: null } : prev));
  }, []);

  // Bersihkan indikator navigasi saat route benar-benar berpindah
  useEffect(() => {
    if (prevPathnameRef.current === pathname) return;
    prevPathnameRef.current = pathname;
    const timer = window.setTimeout(clearNavState, 0);
    return () => window.clearTimeout(timer);
  }, [pathname, clearNavState]);

  // Bersihkan saat user kembali via browser cache (bfcache / popstate)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleClear = () => clearNavState();
    window.addEventListener("popstate", handleClear);
    window.addEventListener("pageshow", handleClear);
    return () => {
      window.removeEventListener("popstate", handleClear);
      window.removeEventListener("pageshow", handleClear);
    };
  }, [clearNavState]);

  // Deteksi klik tautan internal (<Link> / <a>) agar animasi langsung muncul di 0 ms
  useEffect(() => {
    if (typeof document === "undefined" || typeof window === "undefined") return;

    const handleClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.getAttribute("aria-disabled") === "true") return;

      const check = isNavigableInternalUrl(
        anchor.getAttribute("href"),
        window.location.href,
        {
          target: anchor.getAttribute("target"),
          hasDownload: anchor.hasAttribute("download"),
          hasNoLoader: anchor.hasAttribute("data-no-loader"),
          metaKey: event.metaKey,
          ctrlKey: event.ctrlKey,
          shiftKey: event.shiftKey,
          altKey: event.altKey,
          button: event.button,
          defaultPrevented: event.defaultPrevented,
        }
      );

      if (!check.navigable) return;

      if (navSafetyTimerRef.current !== null) {
        window.clearTimeout(navSafetyTimerRef.current);
      }
      setNavState({
        active: true,
        label: resolveNavigationLoadingLabel(check.targetPathname),
        originPathname: window.location.pathname,
        targetPathname: check.targetPathname,
      });
      navSafetyTimerRef.current = window.setTimeout(() => {
        navSafetyTimerRef.current = null;
        setNavState((prev) => (prev.active ? { ...prev, active: false, originPathname: null, targetPathname: null } : prev));
      }, NAV_SAFETY_TIMEOUT_MS);
    };

    document.addEventListener("click", handleClick, true);
    return () => {
      document.removeEventListener("click", handleClick, true);
      if (navSafetyTimerRef.current !== null) {
        window.clearTimeout(navSafetyTimerRef.current);
        navSafetyTimerRef.current = null;
      }
    };
  }, []);

  // Lacak mutasi API non-upload (kecuali sampul, siteplan, denah, foto unit, watermark & Cloudinary)
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.fetch !== "function") {
      return;
    }

    const originalFetch = window.fetch.bind(window);

    const wrappedFetch: typeof window.fetch = async (input, init) => {
      let url = "";
      let method = "GET";
      let headers: HeadersInit | undefined;

      if (typeof input === "string") {
        url = input;
      } else if (input instanceof URL) {
        url = input.toString();
      } else if (typeof Request !== "undefined" && input instanceof Request) {
        url = input.url;
        method = input.method || "GET";
        headers = input.headers;
      }

      if (init?.method) method = init.method;
      if (init?.headers) headers = init.headers;

      const shouldTrack = shouldTrackFetchForGlobalLoader(
        url,
        method,
        headers,
        window.location.origin
      );

      if (!shouldTrack) {
        return originalFetch(input, init);
      }

      let label = "Memproses...";
      try {
        const parsed = new URL(url, window.location.origin);
        label = resolveFetchLoadingLabel(parsed.pathname, method);
      } catch {
        // Pakai label bawaan bila URL tidak valid
      }

      activeFetchCountRef.current += 1;
      latestFetchLabelRef.current = label;

      if (fetchDelayTimerRef.current === null) {
        fetchDelayTimerRef.current = window.setTimeout(() => {
          fetchDelayTimerRef.current = null;
          if (activeFetchCountRef.current > 0) {
            setFetchState({ active: true, label: latestFetchLabelRef.current });
          }
        }, FETCH_DELAY_MS);
      } else {
        setFetchState((prev) =>
          prev.active ? { active: true, label: latestFetchLabelRef.current } : prev
        );
      }

      try {
        return await originalFetch(input, init);
      } finally {
        activeFetchCountRef.current = Math.max(
          0,
          activeFetchCountRef.current - 1
        );
        if (activeFetchCountRef.current === 0) {
          if (fetchDelayTimerRef.current !== null) {
            window.clearTimeout(fetchDelayTimerRef.current);
            fetchDelayTimerRef.current = null;
          }
          setFetchState((prev) =>
            prev.active ? { ...prev, active: false } : prev
          );
        }
      }
    };

    window.fetch = wrappedFetch;
    return () => {
      if (window.fetch === wrappedFetch) {
        window.fetch = originalFetch;
      }
      if (fetchDelayTimerRef.current !== null) {
        window.clearTimeout(fetchDelayTimerRef.current);
        fetchDelayTimerRef.current = null;
      }
    };
  }, []);

  const setTask = useCallback(
    (id: string, active: boolean, label = "Memuat halaman...") => {
      setTasks((prev) => {
        const exists = prev.some((item) => item.id === id);
        if (!active) {
          return exists ? prev.filter((item) => item.id !== id) : prev;
        }
        if (exists) {
          const current = prev.find((item) => item.id === id);
          if (current && current.label === label) return prev;
          return prev.map((item) =>
            item.id === id ? { id, label } : item
          );
        }
        return [...prev, { id, label }];
      });
    },
    []
  );

  const isNavActive =
    navState.active &&
    (navState.originPathname === null || navState.originPathname === pathname);

  const rawLoading = tasks.length > 0 || fetchState.active || isNavActive;
  const rawLabel =
    tasks.length > 0
      ? tasks[tasks.length - 1].label
      : fetchState.active
        ? fetchState.label
        : isNavActive
          ? navState.label
          : "Memuat halaman...";

  const displayPhase = resolveOverlayDisplayPhase(rawLoading, holdPhase);
  const isOverlayBlocking = isOverlayBlockingEntrance(displayPhase);
  const visibleLabel = rawLoading ? rawLabel : stableLabel;

  // Simpan label terakhir agar tidak berkedip ke default selama fase coalescing/closing
  useEffect(() => {
    if (!rawLoading || stableLabel === rawLabel) return;
    let active = true;
    queueMicrotask(() => {
      if (active) setStableLabel(rawLabel);
    });
    return () => {
      active = false;
    };
  }, [rawLoading, rawLabel, stableLabel]);

  // Transisi mulus anti-double-flash: 0ms saat muncul, grace 80ms saat hand-off, fade-out 180ms
  useEffect(() => {
    if (rawLoading) {
      if (holdPhase === "coalescing") return;
      let active = true;
      queueMicrotask(() => {
        if (active) setHoldPhase("coalescing");
      });
      return () => {
        active = false;
      };
    }

    if (holdPhase === "coalescing") {
      const timer = window.setTimeout(() => {
        setHoldPhase("closing");
      }, OVERLAY_HIDE_COALESCE_MS);
      return () => window.clearTimeout(timer);
    }

    if (holdPhase === "closing") {
      const timer = window.setTimeout(() => {
        setHoldPhase("idle");
      }, OVERLAY_EXIT_FADE_MS);
      return () => window.clearTimeout(timer);
    }

    return undefined;
  }, [rawLoading, holdPhase]);

  const pendingPathname = isNavActive ? navState.targetPathname : null;

  const value = useMemo<GlobalLoadingContextValue>(
    () => ({
      setTask,
      isLoading: displayPhase !== "hidden",
      isOverlayBlocking,
      pendingPathname,
    }),
    [setTask, displayPhase, isOverlayBlocking, pendingPathname]
  );

  return (
    <GlobalLoadingContext.Provider value={value}>
      <Suspense fallback={null}>
        <SearchParamsResetWatcher onChange={clearNavState} />
      </Suspense>
      {children}
      <BrandLogoOverlay phase={displayPhase} label={visibleLabel} />
    </GlobalLoadingContext.Provider>
  );
}

export { useEntranceReady, useGlobalLoading, usePageLoading };
