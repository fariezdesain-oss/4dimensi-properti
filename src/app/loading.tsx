"use client";

import {
  useGlobalLoading,
  usePageLoading,
} from "@/components/loading/loading-context";
import { resolveNavigationLoadingLabel } from "@/lib/global-loader";

export default function RootLoading() {
  const globalLoading = useGlobalLoading();
  const label = globalLoading?.pendingPathname
    ? resolveNavigationLoadingLabel(globalLoading.pendingPathname)
    : "Memuat halaman...";
  usePageLoading(true, label);

  return <div className="min-h-[60vh]" aria-hidden="true" />;
}
