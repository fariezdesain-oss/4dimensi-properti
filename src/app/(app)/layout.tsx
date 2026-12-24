import type { Metadata } from "next";
import type { ReactNode } from "react";
import { NotificationRealtimeProvider } from "@/components/pwa/NotificationRealtimeBridge";
import { DesktopHorizontalScrollBridge } from "@/components/ui/DesktopHorizontalScrollBridge";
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
  const session = await requireSession();
  return (
    <NotificationRealtimeProvider currentUserId={session.user.id}>
      {children}
      <DesktopHorizontalScrollBridge />
    </NotificationRealtimeProvider>
  );
}
