import type { Metadata } from "next";
import type { ReactNode } from "react";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "4Dimensi Properti | Katalog Perumahan Tim Sales",
  description:
    "Aplikasi PWA database perumahan untuk tim sales properti dengan jalur MCP read-only untuk agent AI.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "4Dimensi Properti",
  },
};

export default async function ProtectedAppLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireSession();
  return <>{children}</>;
}
