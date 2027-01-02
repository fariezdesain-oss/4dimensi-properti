"use client";

import {
  createContext,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useState,
} from "react";

export interface GlobalLoadingContextValue {
  setTask: (id: string, active: boolean, label?: string) => void;
  isLoading: boolean;
  isOverlayBlocking: boolean;
  pendingPathname: string | null;
}

export const GlobalLoadingContext =
  createContext<GlobalLoadingContextValue | null>(null);

export const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

export function useGlobalLoading() {
  return useContext(GlobalLoadingContext);
}

export function usePageLoading(active: boolean, label = "Memuat halaman...") {
  const ctx = useContext(GlobalLoadingContext);
  const taskId = useId();
  const setTask = ctx?.setTask;

  useIsomorphicLayoutEffect(() => {
    if (!setTask) return;
    setTask(taskId, active, label);
    return () => {
      setTask(taskId, false);
    };
  }, [setTask, taskId, active, label]);
}

export function useEntranceReady(): boolean {
  const ctx = useContext(GlobalLoadingContext);
  const blocking = ctx?.isOverlayBlocking ?? false;
  const [released, setReleased] = useState(() => !blocking);

  useEffect(() => {
    if (!blocking && !released) {
      let active = true;
      queueMicrotask(() => {
        if (active) setReleased(true);
      });
      return () => {
        active = false;
      };
    }
    return undefined;
  }, [blocking, released]);

  return released;
}
