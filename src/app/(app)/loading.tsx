"use client";

import { AppShell } from "@/components/layout/AppShell";
import {
  useGlobalLoading,
  usePageLoading,
} from "@/components/loading/GlobalLoadingProvider";
import { resolveNavigationLoadingLabel } from "@/lib/global-loader";

export default function AppSectionLoading() {
  const globalLoading = useGlobalLoading();
  const label = globalLoading?.pendingPathname
    ? resolveNavigationLoadingLabel(globalLoading.pendingPathname)
    : "Memuat halaman...";
  usePageLoading(true, label);

  return <AppShell title="4Dimensi Properti">{null}</AppShell>;
}
